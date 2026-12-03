/**
 * Task 30 — Physical Validation Workflow for Parametric Garment Generators
 * Enforces strict evidence, measurement-vs-tolerance comparison, mandatory photos,
 * and anti-fake guards before any generator/project can transition to PHYSICALLY_VERIFIED.
 */

import { BadRequestException, NotFoundException } from "@nestjs/common";
import * as crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "../../../lib/prisma";

export type PhysicalValidationStatus =
  | "ALGORITHMIC_VERIFIED"
  | "PHYSICAL_TEST_PENDING"
  | "PHYSICAL_TEST_FAILED"
  | "PHYSICALLY_VERIFIED";

export const SUPPORTED_VALIDATION_GENERATORS = [
  "SKIRT",
  "TROUSERS",
  "BODICE",
  "SLEEVE",
  "DRESS",
  "JACKET",
  "COAT",
] as const;

export type SupportedValidationGenerator = (typeof SUPPORTED_VALIDATION_GENERATORS)[number];

export type EvidencePhotoRole =
  | "SCALE_SQUARE"
  | "FRONT"
  | "SIDE"
  | "BACK"
  | "DETAIL"
  | "OTHER";

export interface MeasurementComparisonRow {
  key: string;
  label: string;
  expectedMm: number;
  actualMm: number;
  toleranceMm: number;
  deviationMm: number;
  passed: boolean;
}

export interface EvidencePhotoItem {
  role: EvidencePhotoRole;
  url: string;
  caption?: string | null;
}

export interface PdfPatternReference {
  fileName: string;
  sha256: string;
  url?: string | null;
}

export interface PhysicalValidationRecord {
  id: string;
  projectId: string;
  generatorType: string;
  size: string;
  patternVersion: string;
  testDate: string;
  tester: string;
  fabric: string;
  measurements: MeasurementComparisonRow[];
  tolerances: {
    scaleSquareMm: number;
    girthMm: number;
    lengthMm: number;
    balanceMm: number;
  };
  result: "PENDING" | "PASS" | "FAIL";
  status: PhysicalValidationStatus;
  comments: string;
  evidencePhotos: EvidencePhotoItem[];
  pdfPatternReference: PdfPatternReference;
  approvedByUserId: string | null;
  createdAt: string;
}

export interface SubmitPhysicalValidationInput {
  generatorType: string;
  size: string;
  patternVersion: string;
  testDate?: string;
  tester: string;
  fabric: string;
  measurements: Array<{
    key: string;
    label: string;
    expectedMm: number;
    actualMm: number;
    toleranceMm: number;
  }>;
  tolerances?: {
    scaleSquareMm?: number;
    girthMm?: number;
    lengthMm?: number;
    balanceMm?: number;
  };
  requestedStatus: PhysicalValidationStatus;
  comments: string;
  evidencePhotos: EvidencePhotoItem[];
  pdfPatternReference: PdfPatternReference;
}

const REQUIRED_PHOTO_ROLES: EvidencePhotoRole[] = ["SCALE_SQUARE", "FRONT", "SIDE", "BACK"];
const FORBIDDEN_TESTER_NAMES = new Set(["auto", "bot", "system", "test", "ai", "agent", "ci", "script"]);

function isSafeEvidenceUrl(url: string): boolean {
  const trimmed = (url || "").trim();
  if (!trimmed || trimmed.length > 1000) return false;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return false;
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://localhost") ||
    trimmed.startsWith("/uploads/") ||
    trimmed.startsWith("/images/") ||
    trimmed.startsWith("/models/")
  );
}

export class PhysicalValidationService {
  private readonly prisma: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.prisma = prismaClient || defaultPrisma;
  }

  /**
   * Compute exact expected vs actual measurement comparison protocol.
   */
  public static evaluateMeasurements(
    rows: Array<{ key: string; label: string; expectedMm: number; actualMm: number; toleranceMm: number }>
  ): { evaluated: MeasurementComparisonRow[]; allPassed: boolean; failedRows: MeasurementComparisonRow[] } {
    const evaluated: MeasurementComparisonRow[] = rows.map((r) => {
      const deviationMm = Math.round((r.actualMm - r.expectedMm) * 100) / 100;
      const passed = Math.abs(deviationMm) <= Math.abs(r.toleranceMm);
      return {
        key: r.key,
        label: r.label,
        expectedMm: r.expectedMm,
        actualMm: r.actualMm,
        toleranceMm: Math.abs(r.toleranceMm),
        deviationMm,
        passed,
      };
    });
    const failedRows = evaluated.filter((r) => !r.passed);
    return { evaluated, allPassed: evaluated.length > 0 && failedRows.length === 0, failedRows };
  }

  /**
   * Strict mandatory-evidence & anti-fake validation required before PHYSICALLY_VERIFIED.
   */
  public static validateEvidenceForPhysicallyVerified(
    input: SubmitPhysicalValidationInput,
    evaluatedMeasurements: MeasurementComparisonRow[]
  ): string[] {
    const errors: string[] = [];

    const testerClean = (input.tester || "").trim();
    if (testerClean.length < 3 || FORBIDDEN_TESTER_NAMES.has(testerClean.toLowerCase())) {
      errors.push("Укажите реальное ФИО ответственного технолога (служебные/автоматические имена запрещены).");
    }

    if (!input.fabric || input.fabric.trim().length < 3) {
      errors.push("Необходимо указать фактическую ткань макета (состав/плотность).");
    }

    if (!input.comments || input.comments.trim().length < 10) {
      errors.push("Необходимо подробное заключение технолога (минимум 10 символов).");
    }

    if (!input.pdfPatternReference?.fileName?.trim()) {
      errors.push("Отсутствует имя распечатанного PDF-файла (pdfPatternReference.fileName).");
    }
    if (!input.pdfPatternReference?.sha256 || !/^[0-9a-f]{64}$/i.test(input.pdfPatternReference.sha256)) {
      errors.push("Отсутствует корректная SHA-256 контрольная сумма PDF-файла (64 hex-символа).");
    }

    // Require at least 4 measurements including 100x100 mm scale square
    if (evaluatedMeasurements.length < 4) {
      errors.push("Необходимо минимум 4 физических промера (включая контрольный квадрат 100×100 мм).");
    }
    const hasScaleSquare = evaluatedMeasurements.some(
      (m) => m.key.toLowerCase().includes("scale") || m.key.toLowerCase().includes("square")
    );
    if (!hasScaleSquare) {
      errors.push("В протоколе отсутствует замер контрольного квадрата 100×100 мм (key: scale_square).");
    }

    const failedMeasurements = evaluatedMeasurements.filter((m) => !m.passed);
    if (failedMeasurements.length > 0) {
      errors.push(
        `Обнаружены отклонения сверх допуска: ${failedMeasurements
          .map((m) => `${m.label} (${m.deviationMm > 0 ? "+" : ""}${m.deviationMm} мм > ±${m.toleranceMm} мм)`)
          .join("; ")}.`
      );
    }

    // Validate mandatory photos & safe URLs
    const photos = input.evidencePhotos || [];
    for (const ph of photos) {
      if (!isSafeEvidenceUrl(ph.url)) {
        errors.push(`Недопустимый URL фотографии доказательства (${ph.role}).`);
      }
    }
    const presentRoles = new Set(photos.filter((p) => isSafeEvidenceUrl(p.url)).map((p) => p.role));
    const missingRoles = REQUIRED_PHOTO_ROLES.filter((role) => !presentRoles.has(role));
    if (missingRoles.length > 0) {
      errors.push(`Отсутствуют обязательные фотографии: ${missingRoles.join(", ")}.`);
    }

    return errors;
  }

  /**
   * Submit a physical validation record (PENDING, FAILED, or PHYSICALLY_VERIFIED).
   */
  public async submitValidation(
    projectId: string,
    input: SubmitPhysicalValidationInput,
    userId?: string
  ): Promise<PhysicalValidationRecord> {
    const project = await this.prisma.garmentProject.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException("Проект конструктора не найден");

    const normalizedGenerator = (input.generatorType || project.category || "").toUpperCase().trim();
    if (!(SUPPORTED_VALIDATION_GENERATORS as readonly string[]).includes(normalizedGenerator)) {
      throw new BadRequestException(
        `Неподдерживаемый тип генератора "${normalizedGenerator}". Разрешены: ${SUPPORTED_VALIDATION_GENERATORS.join(", ")}.`
      );
    }

    const { evaluated, allPassed } = PhysicalValidationService.evaluateMeasurements(input.measurements || []);

    let finalStatus: PhysicalValidationStatus = input.requestedStatus;
    let result: "PENDING" | "PASS" | "FAIL" = "PENDING";

    if (input.requestedStatus === "PHYSICALLY_VERIFIED") {
      const evidenceErrors = PhysicalValidationService.validateEvidenceForPhysicallyVerified(input, evaluated);
      if (evidenceErrors.length > 0) {
        throw new BadRequestException({
          message: "Перевод в PHYSICALLY_VERIFIED отклонён: не выполнены обязательные требования доказательств.",
          errors: evidenceErrors,
        });
      }
      finalStatus = "PHYSICALLY_VERIFIED";
      result = "PASS";
    } else if (input.requestedStatus === "PHYSICAL_TEST_FAILED") {
      finalStatus = "PHYSICAL_TEST_FAILED";
      result = "FAIL";
    } else if (input.requestedStatus === "PHYSICAL_TEST_PENDING") {
      finalStatus = "PHYSICAL_TEST_PENDING";
      result = "PENDING";
    } else {
      finalStatus = "ALGORITHMIC_VERIFIED";
      result = allPassed ? "PENDING" : "FAIL";
    }

    // Sanitize photo URLs even on pending/failed records
    for (const ph of input.evidencePhotos || []) {
      if (!isSafeEvidenceUrl(ph.url)) {
        throw new BadRequestException(`Недопустимый URL фотографии (${ph.role}).`);
      }
    }

    const record: PhysicalValidationRecord = {
      id: crypto.randomUUID(),
      projectId,
      generatorType: (input.generatorType || project.category).toUpperCase(),
      size: input.size || project.baseSize || "44",
      patternVersion: input.patternVersion || `${project.version}.0`,
      testDate: input.testDate || new Date().toISOString(),
      tester: input.tester.trim(),
      fabric: input.fabric.trim(),
      measurements: evaluated,
      tolerances: {
        scaleSquareMm: input.tolerances?.scaleSquareMm ?? 0.5,
        girthMm: input.tolerances?.girthMm ?? 3.0,
        lengthMm: input.tolerances?.lengthMm ?? 4.0,
        balanceMm: input.tolerances?.balanceMm ?? 5.0,
      },
      result,
      status: finalStatus,
      comments: input.comments.trim(),
      evidencePhotos: input.evidencePhotos || [],
      pdfPatternReference: {
        fileName: input.pdfPatternReference.fileName.trim(),
        sha256: input.pdfPatternReference.sha256.trim().toLowerCase(),
        url: input.pdfPatternReference.url || null,
      },
      approvedByUserId: userId || null,
      createdAt: new Date().toISOString(),
    };

    const validUuid =
      userId && /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(userId)
        ? userId
        : null;

    await this.prisma.constructorAuditLog.create({
      data: {
        projectId,
        userId: validUuid,
        action: "PHYSICAL_VALIDATION_WORKFLOW_RECORDED",
        detailsJson: { record } as any,
      },
    });

    // If genuinely PHYSICALLY_VERIFIED, also sync protocol for Stage 24 TechPack / Gatekeeper
    if (finalStatus === "PHYSICALLY_VERIFIED") {
      await this.prisma.constructorAuditLog.create({
        data: {
          projectId,
          userId: validUuid,
          action: "PHYSICAL_VERIFICATION_RECORDED",
          detailsJson: {
            protocol: {
              specialistName: record.tester,
              protocolNumber: `PV-${record.generatorType}-${record.size}-${record.id.slice(0, 6).toUpperCase()}`,
              testNotes: record.comments,
              verifiedAt: record.testDate,
              proofDocumentUrl: record.evidencePhotos[0]?.url || null,
              proofSha256: record.pdfPatternReference.sha256,
              approvedByUserId: validUuid,
            },
          } as any,
        },
      });
    }

    return record;
  }

  /**
   * List all physical validation trials for a project & compute current validation status.
   */
  public async listValidations(projectId: string): Promise<{
    projectId: string;
    currentStatus: PhysicalValidationStatus;
    records: PhysicalValidationRecord[];
  }> {
    const project = await this.prisma.garmentProject.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException("Проект конструктора не найден");

    const logs = await this.prisma.constructorAuditLog.findMany({
      where: { projectId, action: "PHYSICAL_VALIDATION_WORKFLOW_RECORDED" },
      orderBy: { createdAt: "desc" },
    });

    const records: PhysicalValidationRecord[] = logs
      .map((l) => (l.detailsJson as any)?.record as PhysicalValidationRecord)
      .filter(Boolean);

    const currentStatus: PhysicalValidationStatus =
      records.length > 0 ? records[0].status : "ALGORITHMIC_VERIFIED";

    return { projectId, currentStatus, records };
  }
}
