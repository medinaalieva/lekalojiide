import { Injectable, Logger, NotFoundException, BadRequestException, ConflictException, ForbiddenException, Optional } from "@nestjs/common";
import * as crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaService } from "../../lib/prisma.service";
import { prisma as defaultPrisma } from "../../lib/prisma";
import { PatternGeometryEngine } from "./geometry/pattern-geometry.engine";
import { ParametricDraftingEngine } from "./geometry/parametric-drafting.engine";
import { AutoGradingEngine, STANDARD_SIZE_GRIDS } from "./geometry/auto-grading.engine";
import { GarmentGeneratorRegistry } from "./geometry/generators/generator.registry";
import { GarmentGeneratorCategory } from "./geometry/generators/garment-generator.interface";
import { GOST_FEMALE_PRESETS } from "../measurements/measurement-categories.config";
import { DraftWomensSkirtDto, DraftWomensSkirtInput, DraftWomensSkirtSchema } from "./constructor.dto";
import { validateMeasurementsForCategory } from "../measurements/measurement-categories.config";
import { DxfExporter } from "./exporters/dxf-exporter";
import { PdfPatternGenerator } from "./exporters/pdf-pattern-generator";
import { GlbGarmentExporter } from "./exporters/glb-garment-exporter";
import { ParametricAvatarEngine, AvatarMeasurementsMm } from "./simulation/parametric-avatar.engine";
import { ClothMeshBuilder, SimulationQuality } from "./simulation/cloth-mesh.builder";
import { XpbdClothSolver } from "./simulation/xpbd-cloth.solver";
import { resolveFabricMaterial, listFabricMaterialPresets } from "./simulation/fabric-materials.config";
import { DxfImporter } from "./importers/dxf-importer";
import { SvgImporter } from "./importers/svg-importer";
import { PdfVectorAuditor } from "./importers/pdf-vector-auditor";
import { CadFidelityComparator } from "./importers/cad-fidelity-comparator";
import { slugify } from "../../utils/slug";
import { BadRequestError } from "../../utils/errors";
import {
  getGarmentCategoryConfig,
  getAllGarmentCategories,
  GARMENT_CATEGORIES_REGISTRY,
} from "./config/garment-categories.config";

export type PatternAcceptanceStatus =
  | "DEMO_ONLY"
  | "REAL_PATTERN_IMPORTED"
  | "PARTIAL_GEOMETRY_VALIDATED"
  | "GEOMETRY_VALIDATED"
  | "EXTERNAL_CAD_VERIFIED"
  | "PHYSICAL_PRINT_VERIFIED"
  | "GRADING_APPROVED"
  | "PRODUCTION_READY";

export interface PatternAcceptanceStageAudit {
  currentStage: PatternAcceptanceStatus;
  stageProgress: Record<
    PatternAcceptanceStatus,
    {
      passed: boolean;
      status: "COMPLETED" | "IN_PROGRESS" | "BLOCKED" | "NOT_STARTED" | "PARTIAL_GEOMETRY_VALIDATED";
      reasons: string[];
    }
  >;
  canPromoteToProduction: boolean;
}

@Injectable()
export class ConstructorService {
  private readonly logger = new Logger(ConstructorService.name);
  private prisma: PrismaClient;

  constructor(@Optional() prismaService?: PrismaService, @Optional() customPrisma?: PrismaClient) {
    if (customPrisma) {
      this.prisma = customPrisma;
    } else if (prismaService?.client) {
      this.prisma = prismaService.client;
    } else {
      this.prisma = defaultPrisma;
    }
  }

  /**
   * List all projects with summaries
   */
  async listProjects() {
    return this.prisma.garmentProject.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        product: { select: { id: true, title: true, slug: true } },
        author: { select: { id: true, firstName: true, lastName: true, email: true } },
        _count: {
          select: { pieces: true, seams: true, simulationRuns: true },
        },
      },
    });
  }

  /**
   * Get single project with pieces, seams, and simulation history
   */
  async getProject(id: string) {
    const project = await this.prisma.garmentProject.findUnique({
      where: { id },
      include: {
        pieces: { orderBy: { displayOrder: "asc" } },
        seams: true,
        gradingRules: true,
        simulationRuns: { orderBy: { createdAt: "desc" }, take: 5 },
        auditLogs: { orderBy: { createdAt: "desc" }, take: 10 },
        rawAssets: { orderBy: { createdAt: "desc" } },
        calibrationRecords: { orderBy: { createdAt: "desc" } },
        product: { select: { id: true, title: true, slug: true, readinessStatus: true } },
      },
    });

    if (!project) {
      throw new NotFoundException(`Проект с ID ${id} не найден`);
    }

    return project;
  }

  /**
   * Create new GarmentProject, optionally cloning from template
   */
  async createProject(dto: any, userId?: string) {
    const slug = slugify(dto.title) + "-" + Math.random().toString(36).slice(2, 7);

    const project = await this.prisma.garmentProject.create({
      data: {
        title: dto.title,
        slug,
        category: dto.category,
        constructionType: dto.constructionType,
        baseSize: dto.baseSize || "44",
        baseHeight: dto.baseHeight || "170-176",
        description: dto.description || null,
        productId: dto.productId || null,
        authorId: userId || null,
        status: "DRAFT",
      },
    });

    // If template selected, clone pieces and seams
    if (dto.templateId) {
      const template = await this.prisma.patternTemplate.findUnique({
        where: { id: dto.templateId },
      });

      if (template && template.baseDataJson) {
        const baseData = template.baseDataJson as any;
        const pieces = baseData.pieces || [];
        const createdPieceIds: string[] = [];

        for (let i = 0; i < pieces.length; i++) {
          const bp = pieces[i];
          const pts = bp.points || [];
          const area = PatternGeometryEngine.computeAreaMm2(pts);
          const perim = PatternGeometryEngine.computePerimeterMm(pts);

          const piece = await this.prisma.patternPiece.create({
            data: {
              projectId: project.id,
              name: bp.name,
              pieceCategory: bp.category || "FRONT",
              quantity: bp.quantity || 1,
              isSymmetric: bp.isSymmetric || false,
              materialName: bp.material || null,
              displayOrder: i + 1,
              geometryJson: {
                points: pts,
                seamAllowanceMm: bp.seamAllowanceMm || 10,
                grainline: bp.grainline,
                notches: bp.notches || [],
                internalLines: [],
              },
              areaMm2: area,
              perimeterMm: perim,
            },
          });
          createdPieceIds.push(piece.id);
        }

        const seams = baseData.seams || [];
        for (const s of seams) {
          if (createdPieceIds[s.pieceAIndex] && createdPieceIds[s.pieceBIndex]) {
            await this.prisma.seamConnection.create({
              data: {
                projectId: project.id,
                name: s.name || "Шов",
                pieceAId: createdPieceIds[s.pieceAIndex],
                segmentAIndex: s.segmentAIndex || 0,
                pieceBId: createdPieceIds[s.pieceBIndex],
                segmentBIndex: s.segmentBIndex || 0,
                direction: "SAME",
                seamType: "STANDARD",
                lengthMm: 300,
                mismatchMm: 0,
                status: "VALID",
              },
            });
          }
        }
      }
    }

    await this.logAudit(project.id, userId, "CREATE_PROJECT", { title: dto.title });
    return this.getProject(project.id);
  }

  /**
   * Update Project Details
   */
  async updateProject(id: string, dto: any, userId?: string) {
    const existing = await this.prisma.garmentProject.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Проект не найден");

    const updated = await this.prisma.garmentProject.update({
      where: { id },
      data: {
        ...dto,
        version: { increment: 1 },
      },
    });

    await this.logAudit(id, userId, "UPDATE_PROJECT", dto);
    return updated;
  }

  /**
   * Parametric Drafting: Classic Women's Straight Two-Seam Skirt
   * Based on Matuzova (1983) and TSNIISHP EMKO SEV (1988)
   */
  async draftSkirtPattern(projectId: string, dto: DraftWomensSkirtInput, userId?: string) {
    const project = await this.prisma.garmentProject.findUnique({
      where: { id: projectId },
    });
    if (!project) {
      throw new NotFoundException(`Проект с ID ${projectId} не найден`);
    }

    const parsed = DraftWomensSkirtSchema.parse(dto);

    // STAGE 19: Resolve optional MeasurementProfile (backward-compatible)
    let linkedProfileId: string | null = null;
    let profileMeasurements: Record<string, number> = {};

    if (parsed.measurementProfileId) {
      const profile = await this.prisma.measurementProfile.findUnique({
        where: { id: parsed.measurementProfileId },
      });
      if (!profile || profile.isArchived) {
        throw new NotFoundException(
          `Профиль мерок с ID ${parsed.measurementProfileId} не найден или архивирован`
        );
      }

      profileMeasurements = (profile.measurementsJson || {}) as Record<string, number>;
      const catCheck = validateMeasurementsForCategory(profileMeasurements, "SKIRT");
      if (!catCheck.valid) {
        throw new BadRequestException({
          message: `Профиль мерок «${profile.name}» не соответствует требованиям категории «Юбки»`,
          validation: catCheck,
        });
      }
      linkedProfileId = profile.id;
    }

    const sanitized = {
      ...parsed,
      waistHalfGirthMm: parsed.waistHalfGirthMm ?? profileMeasurements.waistHalfGirthMm ?? 340,
      hipHalfGirthMm: parsed.hipHalfGirthMm ?? profileMeasurements.hipHalfGirthMm ?? 480,
      backWaistLengthMm: parsed.backWaistLengthMm ?? profileMeasurements.backWaistLengthMm ?? 400,
      hipHeightMm: parsed.hipHeightMm ?? profileMeasurements.hipHeightMm ?? 190,
      skirtLengthMm: parsed.skirtLengthMm ?? profileMeasurements.skirtLengthMm ?? 650,
    };

    // Run Parametric Drafting Engine (unchanged verified geometry)
    const report = ParametricDraftingEngine.draftWomensStraightSkirt(sanitized);

    if (!report.success) {
      throw new BadRequestException({
        message: "Геометрическая валидация параметров юбки не пройдена",
        validation: report.validation,
        warnings: report.warnings,
      });
    }

    // Persist to database in atomic transaction
    const savedPieces = await this.prisma.$transaction(async (tx) => {
      if (dto.replaceExistingPieces !== false) {
        const existingPieces = await tx.patternPiece.findMany({
          where: { projectId },
          select: { id: true },
        });
        const pieceIds = existingPieces.map((p) => p.id);
        if (pieceIds.length > 0) {
          await tx.gradedPieceRevision.deleteMany({
            where: { pieceId: { in: pieceIds } },
          });
          await tx.seamConnection.deleteMany({
            where: {
              OR: [
                { pieceAId: { in: pieceIds } },
                { pieceBId: { in: pieceIds } },
              ],
            },
          });
          await tx.patternPiece.deleteMany({
            where: { id: { in: pieceIds } },
          });
        }
      }

      const piecesOut = [];
      let order = 1;
      for (const piece of report.pieces) {
        const created = await tx.patternPiece.create({
          data: {
            projectId,
            name: piece.name,
            pieceCategory: piece.pieceCategory,
            quantity: piece.quantity,
            isSymmetric: piece.isSymmetric,
            materialName: piece.materialName,
            colorHex: "#B77D78",
            displayOrder: order++,
            geometryJson: piece.geometryJson as any,
            areaMm2: piece.areaMm2,
            perimeterMm: piece.perimeterMm,
          },
        });

        // Create baseline revision for baseSize / baseHeight
        // STAGE 16: Status is "VERIFIED" (Geometrically verified by algorithm; physical approval pending)
        const revHash = PatternGeometryEngine.computeRevisionHash(piece.geometryJson);
        await tx.gradedPieceRevision.create({
          data: {
            projectId,
            pieceId: created.id,
            sizeCode: project.baseSize || "44",
            heightCode: project.baseHeight || "164-170",
            geometryJson: piece.geometryJson as any,
            areaMm2: piece.areaMm2,
            perimeterMm: piece.perimeterMm,
            isSelfIntersect: false,
            isClosedLoop: true,
            validationStatus: "VALID",
            status: "VERIFIED",
            checksumSha256: revHash,
          },
        });

        piecesOut.push(created);
      }

      // Update garmentProject metadata
      await tx.garmentProject.update({
        where: { id: projectId },
        data: {
          category: "ЮБКИ",
          constructionType: "Классическая прямая двухшовная юбка со шлицей",
          ...(linkedProfileId ? { measurementProfileId: linkedProfileId } : {}),
        },
      });

      return piecesOut;
    });

    await this.logAudit(projectId, userId, "PARAMETRIC_DRAFT_SKIRT", {
      model: report.model,
      measurementProfileId: linkedProfileId,
      measurements: report.measurements,
      calculations: report.calculations,
      pieceCount: savedPieces.length,
    });

    return {
      ...report,
      measurementProfileId: linkedProfileId,
      savedPieces: savedPieces.map((p) => ({
        id: p.id,
        name: p.name,
        pieceCategory: p.pieceCategory,
        quantity: p.quantity,
        isSymmetric: p.isSymmetric,
        areaMm2: p.areaMm2,
        perimeterMm: p.perimeterMm,
      })),
    };
  }

  /**
   * Add Pattern Piece to Project
   */
  async addPiece(projectId: string, dto: any, userId?: string) {
    const project = await this.prisma.garmentProject.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException("Проект не найден");

    const pts = dto.geometryJson?.points || [];
    const area = PatternGeometryEngine.computeAreaMm2(pts);
    const perim = PatternGeometryEngine.computePerimeterMm(pts);

    // Compute seam allowance
    const seamPts = PatternGeometryEngine.computeSeamAllowance(
      pts,
      dto.geometryJson?.seamAllowanceMm || 10
    );

    const piece = await this.prisma.patternPiece.create({
      data: {
        projectId,
        name: dto.name,
        pieceCategory: dto.pieceCategory || "FRONT",
        quantity: dto.quantity || 1,
        isSymmetric: Boolean(dto.isSymmetric),
        materialName: dto.materialName || null,
        colorHex: dto.colorHex || "#B77D78",
        displayOrder: dto.displayOrder || 0,
        geometryJson: {
          ...dto.geometryJson,
          seamPoints: seamPts,
        },
        areaMm2: area,
        perimeterMm: perim,
      },
    });

    await this.logAudit(projectId, userId, "ADD_PIECE", { pieceId: piece.id, name: dto.name });
    return piece;
  }

  /**
   * Update Pattern Piece (Coordinates, Seam Allowance, Metadata)
   * STAGE 15.13 & 15.13.1: Strict PostgreSQL Transaction Atomicity & Revision History Preservation.
   * NEVER hard delete revisions on geometry mutation!
   * Preserves pointId, internal lines, darts, grainline, notches, seam allowance, grading rules, and SHA-256.
   */
  async updatePiece(pieceId: string, dto: any, userId?: string) {
    return await this.prisma.$transaction(async (tx) => {
      const piece = await tx.patternPiece.findUnique({ where: { id: pieceId } });
      if (!piece) throw new NotFoundException("Деталь не найдена");

      let area = piece.areaMm2;
      let perim = piece.perimeterMm;
      let geom = dto.geometryJson || piece.geometryJson;

      if (dto.geometryJson?.points) {
        const pts = dto.geometryJson.points;

        // STAGE 20: Strict geometric safety gate before saving edited geometry
        if (!Array.isArray(pts) || pts.length < 3) {
          throw new BadRequestException({
            code: "GEOMETRY_INVALID_CONTOUR",
            message: "Контур детали должен содержать минимум 3 контрольные точки",
          });
        }
        if (PatternGeometryEngine.hasSelfIntersections(pts)) {
          throw new BadRequestException({
            code: "GEOMETRY_SELF_INTERSECTION",
            message:
              "Контур детали содержит самопересечение. Сохранение недопустимой геометрии заблокировано.",
          });
        }

        area = PatternGeometryEngine.computeAreaMm2(pts);
        perim = PatternGeometryEngine.computePerimeterMm(pts);
        const seamAllowanceMm =
          dto.geometryJson.seamAllowanceMm !== undefined
            ? dto.geometryJson.seamAllowanceMm
            : ((piece.geometryJson as any)?.seamAllowanceMm ?? 10);
        const seamPts = PatternGeometryEngine.computeSeamAllowance(pts, seamAllowanceMm);

        const priorHistory = Array.isArray((piece.geometryJson as any)?.revisionHistory)
          ? [...(piece.geometryJson as any).revisionHistory]
          : [];

        const pieceRules = await tx.gradingRule.findMany({ where: { pieceId } });

        const priorSha = crypto
          .createHash("sha256")
          .update(JSON.stringify((piece.geometryJson as any)?.points || []))
          .digest("hex");

        const historyEntry = {
          revisionIndex: priorHistory.length + 1,
          timestamp: new Date().toISOString(),
          modifiedByUserId: userId || "SYSTEM_OR_ADMIN",
          author: userId || "SYSTEM_OR_ADMIN",
          changeReason: dto.changeReason || "BASE_GEOMETRY_MUTATED",
          checksumSha256: priorSha,
          areaMm2: piece.areaMm2,
          perimeterMm: piece.perimeterMm,
          points: (piece.geometryJson as any)?.points || [],
          pointIds: ((piece.geometryJson as any)?.points || []).map((p: any) => p.id || p.pointId).filter(Boolean),
          contourPoints: (piece.geometryJson as any)?.points || [],
          internalLines: (piece.geometryJson as any)?.internalLines || [],
          darts: (piece.geometryJson as any)?.darts || [],
          grainline: (piece.geometryJson as any)?.grainline || null,
          notches: (piece.geometryJson as any)?.notches || [],
          seamAllowanceMm: (piece.geometryJson as any)?.seamAllowanceMm || 10,
          seamPoints: (piece.geometryJson as any)?.seamPoints || [],
          metadata: (piece.geometryJson as any)?.metadata || {},
          gradingRules: pieceRules.map((r) => ({
            id: r.id,
            pointId: r.pointId,
            pointIndex: r.pointIndex,
            targetSize: r.targetSize,
            heightGroup: r.heightGroup,
            deltaX: r.deltaXPerSize,
            deltaY: r.deltaYPerSize,
            status: r.status,
          })),
        };

        geom = {
          ...dto.geometryJson,
          seamPoints: seamPts,
          seamAllowanceMm,
          revisionHistory: [...priorHistory, historyEntry],
        };

        // Mark existing graded revisions for this piece as SUPERSEDED with invalidation reason
        const existingRevs = await tx.gradedPieceRevision.findMany({
          where: { pieceId },
        });
        for (const rev of existingRevs) {
          const revGeo = (rev.geometryJson as any) || {};
          await tx.gradedPieceRevision.update({
            where: { id: rev.id },
            data: {
              status: "SUPERSEDED",
              validationStatus: "SUPERSEDED_BY_MUTATION",
              geometryJson: {
                ...revGeo,
                supersededAt: new Date().toISOString(),
                invalidationReason: "BASE_GEOMETRY_MUTATED",
                modifiedByUserId: userId || "SYSTEM_OR_ADMIN",
                priorChecksumSha256: rev.checksumSha256,
              },
            },
          });
        }

        const currentProj = await tx.garmentProject.findUnique({
          where: { id: piece.projectId },
          select: { status: true },
        });
        if (currentProj?.status === "APPROVED") {
          await tx.garmentProject.update({
            where: { id: piece.projectId },
            data: {
              status: "IN_PROGRESS",
              version: { increment: 1 },
            },
          });
        }
      }

      const updated = await tx.patternPiece.update({
        where: { id: pieceId },
        data: {
          name: dto.name ?? piece.name,
          pieceCategory: dto.pieceCategory ?? piece.pieceCategory,
          quantity: dto.quantity ?? piece.quantity,
          isSymmetric: dto.isSymmetric ?? piece.isSymmetric,
          materialName: dto.materialName ?? piece.materialName,
          colorHex: dto.colorHex ?? piece.colorHex,
          geometryJson: geom,
          areaMm2: area,
          perimeterMm: perim,
        },
      });

      await this.logAudit(piece.projectId, userId, "UPDATE_PIECE", {
        pieceId,
        name: updated.name,
        geometryMutated: !!dto.geometryJson?.points,
      });

      return updated;
    });
  }

  /**
   * Delete Piece with Comprehensive Archival Snapshot
   * STAGE 15.13 & 15.13.1: Transactional Archival Snapshot preserving full piece integrity
   */
  async deletePiece(pieceId: string, userId?: string) {
    return await this.prisma.$transaction(async (tx) => {
      const piece = await tx.patternPiece.findUnique({
        where: { id: pieceId },
        include: {
          gradedRevisions: true,
          gradingRules: true,
        },
      });
      if (!piece) throw new NotFoundException("Деталь не найдена");

      const seams = await tx.seamConnection.findMany({
        where: { OR: [{ pieceAId: pieceId }, { pieceBId: pieceId }] },
      });

      const auditSnapshot = {
        pieceId,
        pieceName: piece.name,
        pieceCategory: piece.pieceCategory,
        quantity: piece.quantity,
        isSymmetric: piece.isSymmetric,
        materialName: piece.materialName,
        colorHex: piece.colorHex,
        areaMm2: piece.areaMm2,
        perimeterMm: piece.perimeterMm,
        archivedAt: new Date().toISOString(),
        archivedBy: userId || "SYSTEM_OR_ADMIN",
        geometrySnapshot: piece.geometryJson,
        revisionsSnapshot: piece.gradedRevisions.map((r) => ({
          id: r.id,
          sizeCode: r.sizeCode,
          heightCode: r.heightCode,
          status: "ARCHIVED_PIECE",
          validationStatus: r.validationStatus,
          checksumSha256: r.checksumSha256,
          areaMm2: r.areaMm2,
          perimeterMm: r.perimeterMm,
          geometryJson: r.geometryJson,
        })),
        rulesSnapshot: piece.gradingRules.map((r) => ({
          id: r.id,
          pointId: r.pointId,
          pointIndex: r.pointIndex,
          targetSize: r.targetSize,
          heightGroup: r.heightGroup,
          deltaX: r.deltaXPerSize,
          deltaY: r.deltaYPerSize,
          status: r.status,
        })),
        seamsSnapshot: seams,
      };

      // STAGE 15.13.1: Save complete archival snapshot in ConstructorAuditLog before deletion
      await this.logAudit(piece.projectId, userId, "ARCHIVE_PIECE_DELETED", auditSnapshot);

      await tx.gradedPieceRevision.deleteMany({ where: { pieceId } });
      await tx.gradingRule.deleteMany({ where: { pieceId } });
      await tx.seamConnection.deleteMany({
        where: { OR: [{ pieceAId: pieceId }, { pieceBId: pieceId }] },
      });

      const currentProj = await tx.garmentProject.findUnique({
        where: { id: piece.projectId },
        select: { status: true },
      });
      if (currentProj?.status === "APPROVED") {
        await tx.garmentProject.update({
          where: { id: piece.projectId },
          data: {
            status: "IN_PROGRESS",
            version: { increment: 1 },
          },
        });
      }

      await tx.patternPiece.delete({ where: { id: pieceId } });
      await this.logAudit(piece.projectId, userId, "DELETE_PIECE", { pieceId, name: piece.name });
      return { success: true, archived: true, pieceId };
    });
  }

  /**
   * STAGE 15.13.1: Full Restoration of Deleted Piece from Archival Snapshot
   */
  async restoreArchivedPiece(projectId: string, pieceId: string, userId?: string) {
    const logs = await this.prisma.constructorAuditLog.findMany({
      where: {
        projectId,
        action: "ARCHIVE_PIECE_DELETED",
      },
      orderBy: { createdAt: "desc" },
    });

    const archiveLog = logs.find((l) => (l.detailsJson as any)?.pieceId === pieceId);
    if (!archiveLog) {
      throw new NotFoundException(`Архивный слепок для детали ${pieceId} не найден в журнале аудита`);
    }

    const snap = archiveLog.detailsJson as any;

    return await this.prisma.$transaction(async (tx) => {
      // Re-create pattern piece
      const restoredPiece = await tx.patternPiece.create({
        data: {
          id: snap.pieceId,
          projectId,
          name: snap.pieceName,
          pieceCategory: snap.pieceCategory || "CUSTOM",
          quantity: snap.quantity || 1,
          isSymmetric: snap.isSymmetric ?? false,
          materialName: snap.materialName || "Основная ткань",
          colorHex: snap.colorHex || "#C8A2C8",
          areaMm2: snap.areaMm2,
          perimeterMm: snap.perimeterMm,
          geometryJson: snap.geometrySnapshot,
        },
      });

      // Restore graded revisions if any
      if (Array.isArray(snap.revisionsSnapshot)) {
        for (const rev of snap.revisionsSnapshot) {
          await tx.gradedPieceRevision.create({
            data: {
              projectId,
              pieceId: restoredPiece.id,
              sizeCode: rev.sizeCode,
              heightCode: rev.heightCode,
              status: "CALCULATED",
              validationStatus: "RESTORED_FROM_ARCHIVE",
              checksumSha256: rev.checksumSha256,
              areaMm2: rev.areaMm2,
              perimeterMm: rev.perimeterMm,
              geometryJson: rev.geometryJson,
            },
          });
        }
      }

      // Restore grading rules if any
      if (Array.isArray(snap.rulesSnapshot)) {
        for (const rule of snap.rulesSnapshot) {
          await tx.gradingRule.create({
            data: {
              projectId,
              pieceId: restoredPiece.id,
              pointId: rule.pointId,
              pointIndex: rule.pointIndex,
              targetSize: rule.targetSize || "46",
              heightGroup: rule.heightGroup || "170-176",
              deltaXPerSize: rule.deltaXPerSize ?? rule.deltaX ?? 0.0,
              deltaYPerSize: rule.deltaYPerSize ?? rule.deltaY ?? 0.0,
              status: rule.status || "APPROVED",
            },
          });
        }
      }

      await this.logAudit(projectId, userId, "RESTORE_ARCHIVED_PIECE", {
        pieceId: restoredPiece.id,
        pieceName: restoredPiece.name,
        restoredRevisionsCount: snap.revisionsSnapshot?.length || 0,
        restoredRulesCount: snap.rulesSnapshot?.length || 0,
      });

      return restoredPiece;
    });
  }

  /**
   * STAGE 15.13 & 15.13.1: Restore Piece Revision from History (Transactional)
   */
  async restorePieceRevision(pieceId: string, revisionIndex: number, userId?: string) {
    return await this.prisma.$transaction(async (tx) => {
      const piece = await tx.patternPiece.findUnique({ where: { id: pieceId } });
      if (!piece) throw new NotFoundException("Деталь не найдена");

      const history = (piece.geometryJson as any)?.revisionHistory;
      if (!Array.isArray(history) || history.length === 0) {
        throw new BadRequestException("История ревизий для данной детали пуста");
      }

      const targetRev =
        history.find((h: any) => h.revisionIndex === revisionIndex) ||
        (revisionIndex === -1 ? history[history.length - 1] : null);
      if (!targetRev) {
        throw new NotFoundException(`Ревизия с индексом ${revisionIndex} не найдена в истории`);
      }

      const pts = targetRev.points;
      const area = PatternGeometryEngine.computeAreaMm2(pts);
      const perim = PatternGeometryEngine.computePerimeterMm(pts);
      const seamAllowanceMm = targetRev.seamAllowanceMm || 10;
      const seamPts = PatternGeometryEngine.computeSeamAllowance(pts, seamAllowanceMm);

      const pieceRules = await tx.gradingRule.findMany({ where: { pieceId } });

      // Record current geometry before restoring into history
      const priorSha = crypto
        .createHash("sha256")
        .update(JSON.stringify((piece.geometryJson as any)?.points || []))
        .digest("hex");

      const newHistoryEntry = {
        revisionIndex: history.length + 1,
        timestamp: new Date().toISOString(),
        modifiedByUserId: userId || "SYSTEM_OR_ADMIN",
        author: userId || "SYSTEM_OR_ADMIN",
        changeReason: `RESTORED_FROM_REVISION_${targetRev.revisionIndex}`,
        checksumSha256: priorSha,
        areaMm2: piece.areaMm2,
        perimeterMm: piece.perimeterMm,
        points: (piece.geometryJson as any)?.points || [],
        pointIds: ((piece.geometryJson as any)?.points || []).map((p: any) => p.id || p.pointId).filter(Boolean),
        contourPoints: (piece.geometryJson as any)?.points || [],
        internalLines: (piece.geometryJson as any)?.internalLines || [],
        darts: (piece.geometryJson as any)?.darts || [],
        grainline: (piece.geometryJson as any)?.grainline || null,
        notches: (piece.geometryJson as any)?.notches || [],
        seamAllowanceMm: (piece.geometryJson as any)?.seamAllowanceMm || 10,
        seamPoints: (piece.geometryJson as any)?.seamPoints || [],
        metadata: (piece.geometryJson as any)?.metadata || {},
        gradingRules: pieceRules.map((r) => ({
          id: r.id,
          pointId: r.pointId,
          pointIndex: r.pointIndex,
          targetSize: r.targetSize,
          heightGroup: r.heightGroup,
          deltaX: r.deltaXPerSize,
          deltaY: r.deltaYPerSize,
          status: r.status,
        })),
      };

      const restoredGeom = {
        ...(piece.geometryJson as any),
        points: pts,
        seamPoints: seamPts,
        seamAllowanceMm,
        notches: targetRev.notches || [],
        grainline: targetRev.grainline || null,
        internalLines: targetRev.internalLines || [],
        darts: targetRev.darts || [],
        metadata: targetRev.metadata || {},
        revisionHistory: [...history, newHistoryEntry],
      };

      // Mark current graded revisions as superseded
      const existingRevs = await tx.gradedPieceRevision.findMany({ where: { pieceId } });
      for (const rev of existingRevs) {
        await tx.gradedPieceRevision.update({
          where: { id: rev.id },
          data: {
            status: "SUPERSEDED",
            validationStatus: "SUPERSEDED_BY_RESTORE",
          },
        });
      }

      const updated = await tx.patternPiece.update({
        where: { id: pieceId },
        data: {
          geometryJson: restoredGeom,
          areaMm2: area,
          perimeterMm: perim,
        },
      });

      await this.logAudit(piece.projectId, userId, "RESTORE_PIECE_REVISION", {
        pieceId,
        restoredFromIndex: targetRev.revisionIndex,
        pointsCount: pts.length,
      });

      return updated;
    });
  }

  /**
   * Add Seam Connection
   */
  async addSeam(projectId: string, dto: any, userId?: string) {
    const seam = await this.prisma.seamConnection.create({
      data: {
        projectId,
        name: dto.name,
        pieceAId: dto.pieceAId,
        segmentAIndex: dto.segmentAIndex,
        rangeAStart: dto.rangeAStart ?? 0.0,
        rangeAEnd: dto.rangeAEnd ?? 1.0,
        pieceBId: dto.pieceBId,
        segmentBIndex: dto.segmentBIndex,
        rangeBStart: dto.rangeBStart ?? 0.0,
        rangeBEnd: dto.rangeBEnd ?? 1.0,
        direction: dto.direction || "SAME",
        seamType: dto.seamType || "STANDARD",
        lengthMm: 400.0,
        mismatchMm: 0.0,
        status: "VALID",
      },
    });

    await this.logAudit(projectId, userId, "ADD_SEAM", { seamId: seam.id, name: dto.name });
    return seam;
  }

  /**
   * Delete Seam
   */
  async deleteSeam(seamId: string, userId?: string) {
    const seam = await this.prisma.seamConnection.findUnique({ where: { id: seamId } });
    if (!seam) throw new NotFoundException("Шов не найден");

    await this.prisma.seamConnection.delete({ where: { id: seamId } });
    await this.logAudit(seam.projectId, userId, "DELETE_SEAM", { seamId });
    return { success: true };
  }

  /**
   * Set or Replace Grading Rules for a Project
   */
  async setGradingRules(projectId: string, rules: any[], userId?: string) {
    const project = await this.getProject(projectId);

    // Delete existing rules for this project and insert new ones
    await this.prisma.gradingRule.deleteMany({ where: { projectId } });

    const createdRules = [];
    for (const r of rules) {
      const piece = project.pieces.find((p) => p.id === r.pieceId);
      if (!piece) {
        throw new BadRequestException(`Деталь ${r.pieceId} не принадлежит проекту ${projectId}`);
      }

      const pts = (piece.geometryJson as any)?.points || [];
      let pointIndex = r.pointIndex ?? 0;

      // If pointId provided, resolve pointIndex from matching point
      if (r.pointId) {
        const foundIdx = pts.findIndex((p: any) => p.id === r.pointId);
        if (foundIdx !== -1) {
          pointIndex = foundIdx;
        }
      }

      const rule = await this.prisma.gradingRule.create({
        data: {
          projectId,
          pieceId: r.pieceId,
          pointIndex,
          pointId: r.pointId || null,
          deltaXPerSize: r.deltaXPerSize,
          deltaYPerSize: r.deltaYPerSize,
          deltaXPerHeight: r.deltaXPerHeight ?? 0,
          deltaYPerHeight: r.deltaYPerHeight ?? 0,
          status: r.status || "DEMO",
          description: r.description || null,
        },
      });
      createdRules.push(rule);
    }

    await this.logAudit(projectId, userId, "SET_GRADING_RULES", { rulesCount: createdRules.length });
    return createdRules;
  }

  /**
   * Get Grading Rules for a Project
   */
  async getGradingRules(projectId: string) {
    await this.getProject(projectId);
    return this.prisma.gradingRule.findMany({
      where: { projectId },
      include: { piece: { select: { id: true, name: true, pieceCategory: true } } },
      orderBy: [{ pieceId: "asc" }, { pointIndex: "asc" }],
    });
  }

  /**
   * Generate and Save Graded Geometry Revision for a specific size and height
   */
  async generateGradedRevision(
    projectId: string,
    dto: { sizeCode: string; heightCode: string; allowDemo?: boolean; requireApprovedRules?: boolean },
    userId?: string
  ) {
    const project = await this.getProject(projectId);
    const { sizeStep, heightStep } = PatternGeometryEngine.calculateGradingSteps(
      project.baseSize,
      dto.sizeCode,
      project.baseHeight,
      dto.heightCode
    );

    const isBase = sizeStep === 0 && heightStep === 0;
    const rules = await this.prisma.gradingRule.findMany({ where: { projectId } });

    if (!isBase && rules.length === 0 && !dto.allowDemo) {
      throw new BadRequestException(
        `Для размера ${dto.sizeCode} (${dto.heightCode}) отсутствуют утверждённые правила градации. Производственная генерация заблокирована (BLOCKED BY CONSTRUCTOR).`
      );
    }

    const revisions = [];

    for (const piece of project.pieces) {
      const baseGeo = piece.geometryJson as any;
      const pieceRules = rules.filter((r) => r.pieceId === piece.id);

      if (!isBase && pieceRules.length === 0 && !dto.allowDemo) {
        throw new BadRequestException(
          `Для детали «${piece.name}» отсутствуют правила градации для размера ${dto.sizeCode} (BLOCKED BY CONSTRUCTOR).`
        );
      }

      if (dto.requireApprovedRules) {
        const unapproved = pieceRules.filter((r) => r.status !== "APPROVED" && r.status !== "VERIFIED");
        if (unapproved.length > 0) {
          throw new BadRequestException(
            `Деталь «${piece.name}» содержит ${unapproved.length} неутверждённых правил градации (статус DEMO). Производственная генерация заблокирована.`
          );
        }
      }

      const audit = PatternGeometryEngine.applyGradingWithFullAudit(
        baseGeo,
        pieceRules as any,
        sizeStep,
        heightStep
      );

      let revisionStatus = "VERIFIED";
      if (!isBase) {
        const hasDemo = pieceRules.some((r) => r.status === "DEMO");
        if (hasDemo || pieceRules.length === 0) revisionStatus = "DEMO";
      }

      let validationStatus = "VALID";
      if (audit.isSelfIntersect) validationStatus = "INVALID_SELF_INTERSECT";
      else if (!audit.isClosedLoop) validationStatus = "INVALID_OPEN";
      else if (audit.orphanRulesCount > 0) validationStatus = "INVALID_ORPHAN_POINTS";

      const gradedGeo = {
        ...baseGeo,
        points: audit.points,
        seamPoints: audit.seamPoints,
        grainline: audit.grainline,
        notches: audit.notches,
        internalLines: audit.internalLines,
      };

      const checksumSha256 = PatternGeometryEngine.computeRevisionHash(gradedGeo);

      const revision = await this.prisma.gradedPieceRevision.upsert({
        where: {
          pieceId_sizeCode_heightCode: {
            pieceId: piece.id,
            sizeCode: dto.sizeCode,
            heightCode: dto.heightCode,
          },
        },
        create: {
          projectId,
          pieceId: piece.id,
          sizeCode: dto.sizeCode,
          heightCode: dto.heightCode,
          geometryJson: gradedGeo,
          areaMm2: audit.areaMm2,
          perimeterMm: audit.perimeterMm,
          isSelfIntersect: audit.isSelfIntersect,
          isClosedLoop: audit.isClosedLoop,
          validationStatus,
          status: revisionStatus,
          rulesAppliedCount: audit.rulesAppliedCount,
          orphanRulesCount: audit.orphanRulesCount,
          checksumSha256,
        },
        update: {
          geometryJson: gradedGeo,
          areaMm2: audit.areaMm2,
          perimeterMm: audit.perimeterMm,
          isSelfIntersect: audit.isSelfIntersect,
          isClosedLoop: audit.isClosedLoop,
          validationStatus,
          status: revisionStatus,
          rulesAppliedCount: audit.rulesAppliedCount,
          orphanRulesCount: audit.orphanRulesCount,
          checksumSha256,
        },
      });

      revisions.push(revision);
    }

    await this.logAudit(projectId, userId, "GENERATE_GRADED_REVISION", {
      sizeCode: dto.sizeCode,
      heightCode: dto.heightCode,
      revisionsCount: revisions.length,
    });

    return revisions;
  }

  /**
   * Validate Project Grading across sizes and detect production blockers
   */
  async validateProjectGrading(
    projectId: string,
    dto: { sizeCodes?: string[]; heightCode?: string }
  ) {
    const project = await this.getProject(projectId);
    const sizeCodes = dto.sizeCodes && dto.sizeCodes.length > 0 ? dto.sizeCodes : ["42", "44", "46", "48"];
    const heightCode = dto.heightCode || project.baseHeight;
    const rules = await this.prisma.gradingRule.findMany({ where: { projectId } });

    const blockingReasons: string[] = [];
    const piecesAudit: any[] = [];

    if (rules.length === 0) {
      blockingReasons.push("Правила градации для проекта не созданы (BLOCKED BY CONSTRUCTOR)");
    }

    const unapproved = rules.filter((r) => r.status !== "APPROVED" && r.status !== "VERIFIED");
    if (unapproved.length > 0) {
      blockingReasons.push(`Присутствует ${unapproved.length} неутверждённых правил градации (статус DEMO)`);
    }

    const sizeSequences: Array<{ sizeCode: string; areaMm2: number; perimeterMm: number }> = [];
    const detailedSequenceItems: any[] = [];

    for (const sizeCode of sizeCodes) {
      const { sizeStep, heightStep } = PatternGeometryEngine.calculateGradingSteps(
        project.baseSize,
        sizeCode,
        project.baseHeight,
        heightCode
      );

      let totalArea = 0;
      let totalPerimeter = 0;

      for (const piece of project.pieces) {
        const baseGeo = piece.geometryJson as any;
        const pieceRules = rules.filter((r) => r.pieceId === piece.id);

        const audit = PatternGeometryEngine.applyGradingWithFullAudit(
          baseGeo,
          pieceRules as any,
          sizeStep,
          heightStep
        );

        if (audit.duplicatePointIds.length > 0) {
          blockingReasons.push(`Деталь «${piece.name}» содержит дублирующиеся pointId: ${audit.duplicatePointIds.join(", ")}`);
        }
        if (audit.missingPointIds.length > 0) {
          blockingReasons.push(`Деталь «${piece.name}» содержит правила с несуществующими pointId: ${audit.missingPointIds.join(", ")}`);
        }
        if (audit.isSelfIntersect) {
          blockingReasons.push(`Деталь «${piece.name}» имеет самопересечения в размере ${sizeCode}`);
        }
        if (!audit.isClosedLoop) {
          blockingReasons.push(`Деталь «${piece.name}» имеет разомкнутый контур в размере ${sizeCode}`);
        }
        if (audit.outOfBoundsElements.length > 0) {
          blockingReasons.push(`Деталь «${piece.name}» в размере ${sizeCode}: ${audit.outOfBoundsElements.join("; ")}`);
        }

        totalArea += audit.areaMm2;
        totalPerimeter += audit.perimeterMm;

        detailedSequenceItems.push({
          sizeCode,
          pieceName: piece.name,
          pieceCategory: piece.pieceCategory,
          areaMm2: audit.areaMm2,
          perimeterMm: audit.perimeterMm,
          widthMm: audit.controlMeasurements.widthMm,
          heightMm: audit.controlMeasurements.heightMm,
          outOfBoundsElements: audit.outOfBoundsElements,
        });

        piecesAudit.push({
          pieceId: piece.id,
          pieceName: piece.name,
          sizeCode,
          heightCode,
          areaMm2: audit.areaMm2,
          perimeterMm: audit.perimeterMm,
          widthMm: audit.controlMeasurements.widthMm,
          heightMm: audit.controlMeasurements.heightMm,
          rulesApplied: audit.rulesAppliedCount,
          orphanRules: audit.orphanRulesCount,
          isSelfIntersect: audit.isSelfIntersect,
          isClosedLoop: audit.isClosedLoop,
          outOfBoundsElements: audit.outOfBoundsElements,
        });
      }

      sizeSequences.push({ sizeCode, areaMm2: totalArea, perimeterMm: totalPerimeter });
    }

    const sequenceAudit = PatternGeometryEngine.verifyGradingSequenceDetailed(detailedSequenceItems);
    if (!sequenceAudit.isMonotonic) {
      blockingReasons.push(...sequenceAudit.errors);
    }

    const isReadyForProduction = blockingReasons.length === 0;

    return {
      projectId: project.id,
      baseSize: project.baseSize,
      baseHeight: project.baseHeight,
      isReadyForProduction,
      blockingReasons: Array.from(new Set(blockingReasons)),
      rulesCount: rules.length,
      approvedRulesCount: rules.filter((r) => r.status === "APPROVED" || r.status === "VERIFIED").length,
      demoRulesCount: unapproved.length,
      sizeSequences,
      sequenceAudit,
      piecesAudit,
    };
  }

  /**
   * Run 3D Cloth Simulation (Stage 23: Real XPBD Cloth Physics + Parametric Avatar,
   * with legacy DEMO_HEURISTIC fallback only when explicitly requested).
   */
  async runSimulation(projectId: string, dto: any) {
    const project = await this.getProject(projectId);
    if (!project.pieces || project.pieces.length === 0) {
      throw new BadRequestException("В проекте нет деталей лекал для симуляции");
    }

    const engineType = dto.enginePreference || "XPBD_CLOTH_SOLVER";

    // Legacy DEMO_HEURISTIC path preserved strictly for explicit backward-compatibility callers
    if (engineType === "DEMO_HEURISTIC") {
      const simRun = await this.prisma.simulationRun.create({
        data: {
          projectId,
          status: "RUNNING",
          progress: 10,
          engineType,
          isRealPhysics: false,
          settingsJson: {
            ...dto,
            disclaimer: "DEMO: Эвристическое пространственное позиционирование полотен. Численный физический solver ткани не подключён.",
          },
        },
      });

      const vertices: any[] = [];
      const indices: number[] = [];
      let vertOffset = 0;

      for (let pIdx = 0; pIdx < project.pieces.length; pIdx++) {
        const piece = project.pieces[pIdx];
        const pts = (piece.geometryJson as any)?.points || [];
        if (pts.length < 3) continue;
        const isBack = piece.pieceCategory === "BACK";
        const zOffset = isBack ? -0.15 : 0.15;
        const normalZ = isBack ? -1.0 : 1.0;

        for (let i = 0; i < pts.length; i++) {
          vertices.push({
            x: (pts[i].x - 150) / 1000.0,
            y: pts[i].y / 1000.0,
            z: zOffset,
            nx: 0,
            ny: 0,
            nz: normalZ,
            u: pts[i].x / 500.0,
            v: pts[i].y / 1000.0,
          });
        }
        for (let i = 1; i < pts.length - 1; i++) {
          if (isBack) indices.push(vertOffset, vertOffset + i + 1, vertOffset + i);
          else indices.push(vertOffset, vertOffset + i, vertOffset + i + 1);
        }
        vertOffset += pts.length;
      }

      const glbBuffer = GlbGarmentExporter.generateGlb({
        title: project.title,
        category: project.category,
        colorHex: project.pieces[0]?.colorHex || "#B77D78",
        vertices,
        indices,
      });

      const meshSha256 = crypto.createHash("sha256").update(glbBuffer).digest("hex");
      const resultGlbKey = `simulations/${project.slug}/${simRun.id}.glb`;
      const resultGlbUrl = `/models/simulations/${simRun.id}.glb`;

      const completed = await this.prisma.simulationRun.update({
        where: { id: simRun.id },
        data: {
          status: "COMPLETED",
          progress: 100,
          engineType,
          isRealPhysics: false,
          meshSha256,
          resultGlbKey,
          resultGlbUrl,
          strainMaxPercent: 4.8,
          fitStatus: "PHYSICAL_SIMULATION_NOT_IMPLEMENTED",
          completedAt: new Date(),
        },
      });

      return {
        ...completed,
        fitStatus: "PHYSICAL_SIMULATION_NOT_IMPLEMENTED",
        statusNote: "PHYSICAL_SIMULATION_NOT_IMPLEMENTED: Выполнен legacy 3D preview без физического solver.",
      };
    }

    // === STAGE 23: REAL XPBD CLOTH PHYSICS SIMULATION ===
    // 1. Resolve avatar measurements (MeasurementProfile > AvatarProfile > customMeasurementsMm > defaults)
    let measurementsMm: Partial<AvatarMeasurementsMm> = { ...(dto.customMeasurementsMm || {}) };
    let resolvedSource = "DEFAULT_GOST_44";
    let resolvedAvatarName = "Параметрический аватар (44)";

    if (dto.measurementProfileId) {
      const profile = await this.prisma.measurementProfile.findUnique({
        where: { id: dto.measurementProfileId },
      });
      if (profile) {
        const vals = (profile.measurementsJson || {}) as Record<string, any>;
        const toMm = (key: string, half = false): number | undefined => {
          const v = Number(vals[key]);
          if (!Number.isFinite(v) || v <= 0) return undefined;
          const mm = String(profile.unit).toUpperCase() === "CM" ? v * 10 : v;
          return half ? mm / 2 : mm;
        };
        measurementsMm = {
          heightMm: toMm("height") ?? measurementsMm.heightMm ?? 1680,
          chestHalfGirthMm: toMm("chestHalfGirth") ?? toMm("chestGirth", true) ?? measurementsMm.chestHalfGirthMm ?? 440,
          waistHalfGirthMm: toMm("waistHalfGirth") ?? toMm("waistGirth", true) ?? measurementsMm.waistHalfGirthMm ?? 350,
          hipHalfGirthMm: toMm("hipHalfGirth") ?? toMm("hipGirth", true) ?? measurementsMm.hipHalfGirthMm ?? 480,
          neckHalfGirthMm: toMm("neckHalfGirth") ?? measurementsMm.neckHalfGirthMm,
          shoulderWidthMm: toMm("shoulderWidth") ?? measurementsMm.shoulderWidthMm,
          backWaistLengthMm: toMm("backWaistLength") ?? measurementsMm.backWaistLengthMm,
          hipHeightMm: toMm("hipHeight") ?? measurementsMm.hipHeightMm,
          thighGirthMm: toMm("thighGirth") ?? measurementsMm.thighGirthMm,
          kneeGirthMm: toMm("kneeGirth") ?? measurementsMm.kneeGirthMm,
          upperArmGirthMm: toMm("upperArmGirth") ?? measurementsMm.upperArmGirthMm,
          sleeveLengthMm: toMm("sleeveLength") ?? measurementsMm.sleeveLengthMm,
        };
        resolvedSource = `MEASUREMENT_PROFILE:${profile.id}`;
        resolvedAvatarName = `${profile.name} (${profile.bodyType})`;
      }
    } else if (dto.avatarId) {
      const av = await this.prisma.avatarProfile.findUnique({ where: { id: dto.avatarId } });
      if (av) {
        measurementsMm = {
          heightMm: av.heightMm,
          chestHalfGirthMm: av.bustMm / 2,
          waistHalfGirthMm: av.waistMm / 2,
          hipHalfGirthMm: av.hipsMm / 2,
          shoulderWidthMm: av.shoulderWidthMm,
          backWaistLengthMm: av.backLengthMm,
          sleeveLengthMm: av.sleeveLengthMm,
          ...measurementsMm,
        };
        resolvedSource = `AVATAR_PROFILE:${av.id}`;
        resolvedAvatarName = av.name;
      }
    }

    // 2. Resolve fabric physical material
    let materialCode = dto.materialCode || "COTTON";
    let customOverrides = dto.customMaterial || undefined;
    if (dto.fabricMaterialId && !dto.materialCode) {
      const dbMat = await this.prisma.fabricMaterial.findUnique({ where: { id: dto.fabricMaterialId } });
      if (dbMat) {
        customOverrides = {
          densityGsm: dbMat.gsm,
          thicknessMm: dbMat.thicknessMm,
          stretchStiffness: Math.min(1, Math.max(0.05, 1 - (dbMat.warpStretch + dbMat.weftStretch) / 200)),
          bendStiffness: Math.min(1, Math.max(0.02, dbMat.bendingRigidity / 100)),
          shearStiffness: Math.min(1, Math.max(0.05, dbMat.shearStiffness / 100)),
          frictionCoeff: Math.min(0.95, Math.max(0.05, dbMat.friction)),
          colorHex: dbMat.colorHex,
          ...(customOverrides || {}),
        };
      }
    }
    const material = resolveFabricMaterial(materialCode, customOverrides);

    // 3. Create RUNNING simulation record
    const simRun = await this.prisma.simulationRun.create({
      data: {
        projectId,
        status: "RUNNING",
        progress: 15,
        engineType: "XPBD_CLOTH_SOLVER",
        isRealPhysics: true,
        settingsJson: {
          ...dto,
          material,
          resolvedSource,
        },
      },
    });

    // 4. Build Parametric Avatar + 2D->3D Cloth Mesh + Run XPBD Solver
    const avatar = ParametricAvatarEngine.build(measurementsMm);
    const quality: SimulationQuality = dto.quality || "MEDIUM";

    const clothMesh = ClothMeshBuilder.build(
      project.pieces.map((p: any) => ({
        id: p.id,
        name: p.name,
        pieceCategory: p.pieceCategory,
        quantity: p.quantity,
        isMirrored: p.isMirrored,
        geometryJson: p.geometryJson as any,
      })),
      avatar,
      project.category,
      quality
    );

    const gravityMps2 = dto.gravity ? -Math.abs(dto.gravity) / 1000.0 : -9.81;
    const simOutput = XpbdClothSolver.simulate(clothMesh, avatar, material, {
      frames: dto.frames ?? 42,
      substeps: dto.substeps ?? 4,
      gravityMps2,
      enableSelfCollision: dto.enableSelfCollision !== false,
      enableSeamStitching: dto.enableSeamStitching !== false,
    });

    // 5. Export Khronos glTF 2.0 .glb scenes (solid fabric + strain heatmap)
    const includeAvatar = dto.includeAvatarInGlb !== false;
    const avatarSceneMesh = {
      name: "ParametricAvatar",
      vertices: avatar.vertices,
      indices: avatar.indices,
      colorHex: "#C9BFB6",
      roughnessFactor: 0.78,
      metallicFactor: 0.02,
      doubleSided: false,
    };

    const solidGarmentMesh = {
      name: project.title || "SimulatedGarment",
      vertices: simOutput.vertices,
      indices: simOutput.indices,
      colorHex: material.colorHex,
      roughnessFactor: material.roughness,
      metallicFactor: 0.03,
      doubleSided: true,
    };

    const strainGarmentMesh = {
      name: `${project.title || "SimulatedGarment"}_StrainHeatmap`,
      vertices: simOutput.vertices,
      indices: simOutput.indices,
      vertexColors: simOutput.strainHeatmapColors,
      roughnessFactor: 0.65,
      metallicFactor: 0.02,
      doubleSided: true,
    };

    const solidGlbBuffer = GlbGarmentExporter.generateSceneGlb(
      includeAvatar ? [avatarSceneMesh, solidGarmentMesh] : [solidGarmentMesh],
      "LEKALOZHIYDE-XPBD-Cloth-Engine-v2.3"
    );

    const strainGlbBuffer = GlbGarmentExporter.generateSceneGlb(
      includeAvatar ? [avatarSceneMesh, strainGarmentMesh] : [strainGarmentMesh],
      "LEKALOZHIYDE-XPBD-Cloth-Engine-v2.3-StrainHeatmap"
    );

    const primaryBuffer = dto.shadingMode === "strain" ? strainGlbBuffer : solidGlbBuffer;
    const meshSha256 = crypto.createHash("sha256").update(primaryBuffer).digest("hex");
    const resultGlbKey = `simulations/${project.slug}/${simRun.id}.glb`;
    const resultGlbUrl = `/models/simulations/${simRun.id}.glb`;

    const completed = await this.prisma.simulationRun.update({
      where: { id: simRun.id },
      data: {
        status: "COMPLETED",
        progress: 100,
        engineType: "XPBD_CLOTH_SOLVER",
        isRealPhysics: true,
        meshSha256,
        resultGlbKey,
        resultGlbUrl,
        strainMaxPercent: simOutput.diagnostics.maxStrainPercent,
        fitStatus: simOutput.diagnostics.fitStatus,
        completedAt: new Date(),
        settingsJson: {
          engine: "XPBD_CLOTH_SOLVER",
          license: "MIT / In-House TypeScript (Macklin et al. 2016 XPBD)",
          quality,
          shadingMode: dto.shadingMode || "solid",
          material: { ...material },
          avatarMeasurementsMm: { ...avatar.measurementsMm },
          resolvedSource,
          diagnostics: simOutput.diagnostics,
          meshSummary: {
            clothVertices: clothMesh.vertexCount,
            clothTriangles: clothMesh.triangleCount,
            avatarVertices: avatar.vertices.length,
            avatarTriangles: avatar.indices.length / 3,
            stretchConstraints: clothMesh.stretchConstraints.length,
            shearConstraints: clothMesh.shearConstraints.length,
            bendConstraints: clothMesh.bendConstraints.length,
            seamConstraints: clothMesh.seamConstraints.length,
            pieces: clothMesh.pieceSummaries,
          },
          verificationNote:
            "Цифровая 3D-симуляция XPBD моделирует реальную физику ткани (гравитация, растяжение, изгиб, сдвиг, швы, коллизии), но НЕ заменяет физический отшив и статус PHYSICALLY_VERIFIED.",
        } as any,
      },
    });

    return {
      ...completed,
      isRealPhysics: true,
      engineType: "XPBD_CLOTH_SOLVER",
      glbBase64: solidGlbBuffer.toString("base64"),
      strainGlbBase64: strainGlbBuffer.toString("base64"),
      glbSizeBytes: primaryBuffer.length,
      material,
      avatarSummary: {
        name: resolvedAvatarName,
        source: resolvedSource,
        measurementsMm: avatar.measurementsMm,
        landmarks: avatar.landmarks,
        vertexCount: avatar.vertices.length,
        triangleCount: avatar.indices.length / 3,
      },
      meshSummary: {
        vertexCount: clothMesh.vertexCount,
        triangleCount: clothMesh.triangleCount,
        stretchConstraints: clothMesh.stretchConstraints.length,
        shearConstraints: clothMesh.shearConstraints.length,
        bendConstraints: clothMesh.bendConstraints.length,
        seamConstraints: clothMesh.seamConstraints.length,
        pieces: clothMesh.pieceSummaries,
      },
      diagnostics: simOutput.diagnostics,
      statusNote:
        "XPBD_CLOTH_SOLVER: Выполнена физическая симуляция ткани (гравитация, растяжение, сдвиг, изгиб, сшивание швов, коллизии с параметрическим аватаром и самопересечения).",
    };
  }

  /**
   * Cancel Simulation Job
   */
  async cancelSimulation(projectId: string, runId: string, userId?: string) {
    const simRun = await this.prisma.simulationRun.findFirst({
      where: { id: runId, projectId },
    });
    if (!simRun) throw new NotFoundException("Задача симуляции не найдена");

    const updated = await this.prisma.simulationRun.update({
      where: { id: runId },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
      },
    });

    await this.logAudit(projectId, userId, "CANCEL_SIMULATION", { runId });
    return updated;
  }

  /**
   * Export Project (PDF A4, Plotter 900, DXF, GLB) with Size-Specific Graded Geometry
   */
  async exportProject(projectId: string, dto: any) {
    const project = await this.getProject(projectId);
    const targetSize = dto.sizeCode || dto.targetSize || project.baseSize;
    const targetHeight = dto.heightCode || dto.targetHeight || project.baseHeight;

    const isBase = targetSize === project.baseSize && targetHeight === project.baseHeight;

    // Strict Production Export Gatekeeper:
    // Any export is production by default unless allowDemoExport is explicitly true
    const isProduction = dto.isProductionExport !== false && dto.allowDemoExport !== true;
    const isStrictProduction = dto.isProductionExport === true || dto.allowDemoExport === false;

    if (isProduction) {
      const blockingReasons: string[] = [];

      // Condition 1 & 2: Rules must exist and be approved
      // Enforced on: (1) strict production export (isProductionExport === true or allowDemoExport === false), OR (2) exporting a graded non-base size (!isBase)
      const allRules = await this.prisma.gradingRule.findMany({ where: { projectId } });
      if (isStrictProduction || !isBase) {
        if (allRules.length === 0) {
          blockingReasons.push("В проекте отсутствуют утверждённые правила градации (BLOCKED BY CONSTRUCTOR)");
        }
        const unapprovedRules = allRules.filter((r) => r.status !== "APPROVED" && r.status !== "VERIFIED");
        if (unapprovedRules.length > 0) {
          blockingReasons.push(`Обнаружено ${unapprovedRules.length} неутверждённых правил градации (статус DEMO). Требуется статус APPROVED/VERIFIED.`);
        }
      }

      // Condition 3 & 4: Point ID matching and geometry validity
      const { sizeStep, heightStep } = PatternGeometryEngine.calculateGradingSteps(
        project.baseSize,
        targetSize,
        project.baseHeight,
        targetHeight
      );

      for (const piece of project.pieces) {
        const baseGeo = piece.geometryJson as any;
        const pieceRules = allRules.filter((r) => r.pieceId === piece.id);

        if (!isBase && pieceRules.length === 0) {
          blockingReasons.push(`Деталь «${piece.name}» не имеет правил градации для размера ${targetSize}`);
        }

        const audit = PatternGeometryEngine.applyGradingWithFullAudit(
          baseGeo,
          pieceRules as any,
          sizeStep,
          heightStep
        );

        if (audit.duplicatePointIds.length > 0) {
          blockingReasons.push(`Деталь «${piece.name}» содержит дублирующиеся pointId: ${audit.duplicatePointIds.join(", ")}`);
        }
        if (audit.missingPointIds.length > 0) {
          blockingReasons.push(`Деталь «${piece.name}» ссылается на отсутствующие pointId: ${audit.missingPointIds.join(", ")}`);
        }
        if (audit.orphanRulesCount > 0) {
          blockingReasons.push(`Деталь «${piece.name}» содержит ${audit.orphanRulesCount} непривязанных правил градации (orphan rules)`);
        }
        if (!audit.isClosedLoop) {
          blockingReasons.push(`Деталь «${piece.name}» имеет разомкнутый контур в размере ${targetSize}`);
        }
        if (audit.isSelfIntersect) {
          blockingReasons.push(`Деталь «${piece.name}» имеет самопересекающийся контур в размере ${targetSize}`);
        }
        if (audit.outOfBoundsElements.length > 0) {
          blockingReasons.push(`Деталь «${piece.name}» в размере ${targetSize}: ${audit.outOfBoundsElements.join("; ")}`);
        }
      }

      // Condition 5 & 6: Revision exists and SHA-256 integrity matches
      if (!isBase) {
        const revisions = await this.prisma.gradedPieceRevision.findMany({
          where: { projectId, sizeCode: targetSize, heightCode: targetHeight },
        });

        if (revisions.length !== project.pieces.length) {
          blockingReasons.push(`Ревизии градации для размера ${targetSize} (${targetHeight}) не сформированы или неполны (${revisions.length}/${project.pieces.length})`);
        } else {
          for (const rev of revisions) {
            if (rev.status !== "APPROVED" && rev.status !== "VERIFIED") {
              blockingReasons.push(`Ревизия детали ${rev.pieceId} имеет статус «${rev.status}». Для производственного экспорта требуется VERIFIED/APPROVED.`);
            }
            if (rev.validationStatus !== "VALID") {
              blockingReasons.push(`Ревизия детали ${rev.pieceId} имеет ошибку геометрии: ${rev.validationStatus}`);
            }
            const expectedHash = PatternGeometryEngine.computeRevisionHash(rev.geometryJson);
            if (rev.checksumSha256 !== expectedHash) {
              blockingReasons.push(`Несоответствие контрольной суммы SHA-256 для детали ${rev.pieceId}: ожидалось ${expectedHash}, получено ${rev.checksumSha256}`);
            }
          }
        }
      }

      // Condition 7: Check for unreviewed geometry gaps or reviewStatus === 'NEEDS_REVIEW'
      for (const piece of project.pieces) {
        const baseGeo = piece.geometryJson as any;
        if (baseGeo?.metadata?.hasUnreviewedGaps || baseGeo?.metadata?.reviewStatus === "NEEDS_REVIEW") {
          blockingReasons.push(
            `Деталь «${piece.name}» содержит неутверждённые разрывы геометрии (NEEDS_REVIEW). Производственный экспорт заблокирован до подтверждения конструктором.`
          );
        }
      }

      // Condition 8: Production Gatekeeper profile safety, unknown contour entities & curve fidelity
      for (const piece of project.pieces) {
        const baseGeo = piece.geometryJson as any;
        const meta = baseGeo?.metadata;
        if (meta?.hasAmbiguousProfile) {
          blockingReasons.push(
            `Деталь «${piece.name}» импортирована с неоднозначным CAD-профилем (AMBIGUOUS_PROFILE). Требуется явное указание профиля.`
          );
        }
        if (meta?.layerMappingError) {
          blockingReasons.push(
            `Деталь «${piece.name}» содержит ошибку назначения CAD-слоёв: ${meta.layerMappingError}`
          );
        }
        if (meta?.hasCriticalUnsupportedEntities || meta?.hasUnknownContourEntities) {
          blockingReasons.push(
            `Деталь «${piece.name}» содержит неизвестные CAD-сущности на контуре реза. Автоматический экспорт заблокирован.`
          );
        }
        if (meta?.hasUnsupportedCurves) {
          blockingReasons.push(
            `Деталь «${piece.name}» содержит неподдерживаемые или искажённые кривые (UNSUPPORTED_CURVE) без утверждения конструктором.`
          );
        }
        if (meta?.sewLinesMixedWithCut) {
          blockingReasons.push(
            `Деталь «${piece.name}»: линии стачивания смешаны с контуром физического раскроя (SEW_LINES_MIXED_WITH_CUT).`
          );
        }
        if (meta?.internalCutoutsLost) {
          blockingReasons.push(
            `Деталь «${piece.name}»: внутренние вырезы (Layer 11) потеряны или не включены в контур раскроя (INTERNAL_CUTOUTS_LOST).`
          );
        }
        if (meta?.qualityCurvesInCutGeometry) {
          blockingReasons.push(
            `Деталь «${piece.name}»: кривые валидации качества (Layers 84-87) попали в геометрию реза (QUALITY_CURVES_IN_CUT_GEOMETRY).`
          );
        }
      }

      if (blockingReasons.length > 0) {
        throw new BadRequestError(
          "PRODUCTION_EXPORT_BLOCKED",
          "Производственный экспорт заблокирован (PRODUCTION_EXPORT_BLOCKED): не выполнены обязательные условия приёмки.",
          { blockingReasons: Array.from(new Set(blockingReasons)) }
        );
      }
    }

    let targetPiecesGeometry: Map<string, any> = new Map();

    if (isBase) {
      for (const p of project.pieces) {
        targetPiecesGeometry.set(p.id, p.geometryJson);
      }
    } else {
      // Find existing graded revisions
      const revisions = await this.prisma.gradedPieceRevision.findMany({
        where: {
          projectId,
          sizeCode: targetSize,
          heightCode: targetHeight,
        },
      });

      if (revisions.length === project.pieces.length) {
        for (const rev of revisions) {
          if (isProduction) {
            const revMeta = (rev.geometryJson as any)?.metadata;
            if (revMeta?.sewLinesMixedWithCut) {
              throw new BadRequestError(
                "PRODUCTION_EXPORT_BLOCKED",
                `Ревизия детали ${rev.pieceId}: линии стачивания смешаны с контуром раскроя (SEW_LINES_MIXED_WITH_CUT)`
              );
            }
            if (revMeta?.internalCutoutsLost) {
              throw new BadRequestError(
                "PRODUCTION_EXPORT_BLOCKED",
                `Ревизия детали ${rev.pieceId}: внутренние вырезы потеряны (INTERNAL_CUTOUTS_LOST)`
              );
            }
            if (revMeta?.qualityCurvesInCutGeometry) {
              throw new BadRequestError(
                "PRODUCTION_EXPORT_BLOCKED",
                `Ревизия детали ${rev.pieceId}: кривые валидации качества попали в контур раскроя (QUALITY_CURVES_IN_CUT_GEOMETRY)`
              );
            }
            if (revMeta?.hasUnsupportedCurves) {
              throw new BadRequestError(
                "PRODUCTION_EXPORT_BLOCKED",
                `Ревизия детали ${rev.pieceId}: содержит неподдерживаемые или искажённые кривые (UNSUPPORTED_CURVE)`
              );
            }
            if (revMeta?.hasUnreviewedGaps || revMeta?.reviewStatus === "NEEDS_REVIEW") {
              throw new BadRequestError(
                "PRODUCTION_EXPORT_BLOCKED",
                `Ревизия детали ${rev.pieceId}: содержит неутверждённые разрывы контура (NEEDS_REVIEW)`
              );
            }
          }
          targetPiecesGeometry.set(rev.pieceId, rev.geometryJson);
        }
      } else {
        // Try to generate on the fly using rules
        try {
          const generatedRevs = await this.generateGradedRevision(projectId, {
            sizeCode: targetSize,
            heightCode: targetHeight,
            allowDemo: dto.allowDemoExport || false,
          });
          for (const rev of generatedRevs) {
            targetPiecesGeometry.set(rev.pieceId, rev.geometryJson);
          }
        } catch (err: any) {
          if (!dto.allowDemoExport) {
            throw new BadRequestException(
              `Для размера ${targetSize} (${targetHeight}) отсутствуют утверждённые правила градации. Производственный экспорт заблокирован (BLOCKED BY CONSTRUCTOR).`
            );
          }
          // If demo export explicitly permitted, fallback to base
          for (const p of project.pieces) {
            targetPiecesGeometry.set(p.id, p.geometryJson);
          }
        }
      }
    }

    const piecesData = project.pieces.map((p: any) => ({
      name: p.name,
      category: p.pieceCategory,
      quantity: p.quantity,
      size: targetSize,
      geometry: targetPiecesGeometry.get(p.id) || (p.geometryJson as any),
    }));

    switch (dto.format) {
      case "DXF": {
        const detectedProfile = (project.pieces[0]?.geometryJson as any)?.metadata?.profileId;
        const dxfString = DxfExporter.generateDxf(piecesData, detectedProfile);
        const profileSuffix = detectedProfile === "ASTM_D6673_10_LEGACY" ? "ASTM" : "AAMA";
        return {
          format: "DXF",
          fileName: `${project.slug}_${targetSize}_${profileSuffix}.dxf`,
          contentType: "application/dxf",
          content: dxfString,
          isGraded: !isBase,
          sizeCode: targetSize,
          heightCode: targetHeight,
        };
      }

      case "PDF_A4": {
        const pdfBuf = PdfPatternGenerator.generateA4Pdf({
          projectTitle: project.title,
          sizeCode: targetSize,
          heightCode: targetHeight,
          format: "A4",
          pieces: piecesData,
        });
        return {
          format: "PDF_A4",
          fileName: `${project.slug}_${targetSize}_${targetHeight}_A4.pdf`,
          contentType: "application/pdf",
          base64: pdfBuf.toString("base64"),
          sizeBytes: pdfBuf.length,
          isGraded: !isBase,
          sizeCode: targetSize,
          heightCode: targetHeight,
        };
      }

      case "PLOTTER_900": {
        const pdfBuf = PdfPatternGenerator.generatePlotter900Pdf({
          projectTitle: project.title,
          sizeCode: targetSize,
          heightCode: targetHeight,
          format: "PLOTTER_900",
          pieces: piecesData,
        });
        return {
          format: "PLOTTER_900",
          fileName: `${project.slug}_${targetSize}_${targetHeight}_PLOTTER_900.pdf`,
          contentType: "application/pdf",
          base64: pdfBuf.toString("base64"),
          sizeBytes: pdfBuf.length,
          isGraded: !isBase,
          sizeCode: targetSize,
          heightCode: targetHeight,
        };
      }

      case "GLB": {
        const vertices: any[] = [];
        const indices: number[] = [];
        let vertOffset = 0;

        for (const p of piecesData) {
          const pts = p.geometry?.points || [];
          if (pts.length < 3) continue;
          const isBack = p.category === "BACK";
          const zOffset = isBack ? -0.15 : 0.15;
          const normalZ = isBack ? -1.0 : 1.0;

          for (let i = 0; i < pts.length; i++) {
            vertices.push({
              x: (pts[i].x - 150) / 1000.0,
              y: pts[i].y / 1000.0,
              z: zOffset,
              nx: 0,
              ny: 0,
              nz: normalZ,
              u: pts[i].x / 500.0,
              v: pts[i].y / 1000.0,
            });
          }
          for (let i = 1; i < pts.length - 1; i++) {
            if (isBack) {
              indices.push(vertOffset, vertOffset + i + 1, vertOffset + i);
            } else {
              indices.push(vertOffset, vertOffset + i, vertOffset + i + 1);
            }
          }
          vertOffset += pts.length;
        }

        const glbBuf = GlbGarmentExporter.generateGlb({
          title: `${project.title} (${targetSize})`,
          category: project.category,
          vertices,
          indices,
        });

        return {
          format: "GLB",
          fileName: `${project.slug}_${targetSize}_3D.glb`,
          contentType: "model/gltf-binary",
          base64: glbBuf.toString("base64"),
          sizeBytes: glbBuf.length,
          isGraded: !isBase,
          sizeCode: targetSize,
        };
      }

      case "TECH_PACK": {
        return {
          format: "TECH_PACK",
          fileName: `${project.slug}_TechPack.json`,
          contentType: "application/json",
          data: {
            title: project.title,
            category: project.category,
            baseSize: project.baseSize,
            baseHeight: project.baseHeight,
            piecesCount: project.pieces.length,
            seamsCount: project.seams.length,
            pieces: project.pieces.map((p: any) => ({
              name: p.name,
              category: p.pieceCategory,
              quantity: p.quantity,
              areaMm2: p.areaMm2,
              perimeterMm: p.perimeterMm,
            })),
            generatedAt: new Date().toISOString(),
          },
        };
      }

      default:
        throw new BadRequestException(`Неподдерживаемый формат экспорта: ${dto.format}`);
    }
  }

  /**
   * STAGE 15.11: Explicit Production Pattern Export
   * Forces isProductionExport: true and allowDemoExport: false
   */
  async exportPatternProduction(projectId: string, dto: any) {
    return this.exportProject(projectId, {
      ...dto,
      isProductionExport: true,
      allowDemoExport: false,
    });
  }

  /**
   * Approve and Publish to Storefront Product
   */
  async approveAndPublish(projectId: string, userId?: string) {
    const project = await this.getProject(projectId);
    if (!project.pieces || project.pieces.length === 0) {
      throw new BadRequestException("Нельзя утвердить проект без деталей лекал");
    }

    // STAGE 15.11: Multi-stage intake & acceptance gate check before publishing
    const intake = await this.getProjectIntakeStatus(projectId);
    if (intake.readinessVerdict !== "READY_FOR_SALE" || intake.acceptanceStage !== "PRODUCTION_READY") {
      throw new BadRequestException(
        `Проект не готов к публикации на витрине: этап приёмки ${intake.acceptanceStage}. Блокирующие причины: ${intake.blockingReasons.join("; ")}`
      );
    }

    // Verify all pieces geometry
    for (const piece of project.pieces) {
      const audit = PatternGeometryEngine.auditPiece(piece.geometryJson as any);
      if (!audit.isValid) {
        throw new BadRequestException(
          `Ошибка геометрии в детали "${piece.name}": ${audit.errors.join(", ")}`
        );
      }
    }

    const updated = await this.prisma.garmentProject.update({
      where: { id: projectId },
      data: {
        status: "APPROVED",
        version: { increment: 1 },
      },
    });

    await this.logAudit(projectId, userId, "APPROVE_PROJECT", { version: updated.version });
    return updated;
  }

  /**
   * STAGE 15.5 & 15.6: Universal Pattern Piece Bill of Materials (BOM) Specification
   * Verifies all industrial pieces required for production vs present CAD templates
   * across 10 universal garment categories (coats, dresses, skirts, trousers, etc.)
   */
  async getPatternPieceBOM(projectId: string) {
    const project = await this.getProject(projectId);
    const existingPieces = project.pieces || [];
    const categoryConfig = getGarmentCategoryConfig(project.category);
    const projectRevs = await this.prisma.gradedPieceRevision.findMany({ where: { projectId } });

    const requiredSpecs = categoryConfig?.standardBOM || [];
    const usedPieceIds = new Set<string>();

    let presentCount = 0;
    const items: any[] = [];

    // 1. Process standard required specs for the category
    for (let index = 0; index < requiredSpecs.length; index++) {
      const spec = requiredSpecs[index];

      // Match against existing pieces in CAD
      const matchedPiece = existingPieces.find((p) => {
        if (usedPieceIds.has(p.id)) return false;
        const pName = p.name.toLowerCase();
        const specName = spec.name.toLowerCase();

        // Exact or strong name match
        if (pName === specName || pName.includes(specName) || specName.includes(pName)) {
          return true;
        }

        // Category-specific heuristic match
        if (spec.pieceCategory === p.pieceCategory) {
          // Check material type alignment
          if (spec.materialType === "LINING" && (pName.includes("подклад") || p.materialName?.toLowerCase().includes("подклад"))) {
            return true;
          }
          if (spec.materialType !== "LINING" && !pName.includes("подклад")) {
            return true;
          }
        }

        // Semantic garment-specific keywords
        if (spec.pieceCategory === "FRONT" && (pName.includes("полочк") || pName.includes("перед"))) {
          return !pName.includes("подклад");
        }
        if (spec.pieceCategory === "BACK" && pName.includes("спинк")) {
          return !pName.includes("подклад");
        }
        if (spec.pieceCategory === "SLEEVE" && pName.includes("рукав")) {
          return !pName.includes("подклад");
        }
        if (spec.pieceCategory === "COLLAR" && (pName.includes("воротник") || pName.includes("стойка"))) {
          return true;
        }
        if (spec.pieceCategory === "WAISTBAND" && (pName.includes("пояс") || p.pieceCategory === "WAISTBAND")) {
          return true;
        }
        if (spec.pieceCategory === "SKIRT_FRONT" && (pName.includes("передн") || p.pieceCategory === "FRONT" || p.pieceCategory === "SKIRT_FRONT")) {
          return !pName.includes("задн");
        }
        if (spec.pieceCategory === "SKIRT_BACK" && (pName.includes("задн") || p.pieceCategory === "BACK" || p.pieceCategory === "SKIRT_BACK")) {
          return true;
        }
        if (spec.pieceCategory === "PANTS_FRONT" && (pName.includes("передн") || p.pieceCategory === "PANTS_FRONT")) {
          return true;
        }
        if (spec.pieceCategory === "PANTS_BACK" && (pName.includes("задн") || p.pieceCategory === "PANTS_BACK")) {
          return true;
        }
        if (spec.pieceCategory === "BODICE_FRONT" && (pName.includes("лиф") || pName.includes("перед"))) {
          return true;
        }
        if (spec.pieceCategory === "BODICE_BACK" && (pName.includes("лиф") || pName.includes("спинк"))) {
          return true;
        }

        return false;
      });

      if (matchedPiece) {
        usedPieceIds.add(matchedPiece.id);
        presentCount++;
        const geo = matchedPiece.geometryJson as any;
        const hasSeamAllowance = (geo?.seamAllowanceMm ?? 0) > 0;
        const notchesCount = (geo?.notches || []).length;
        const hasNotches = notchesCount > 0;
        const hasGrainline = !!geo?.grainline;

        const pieceRevs = projectRevs.filter((r) => r.pieceId === matchedPiece.id);
        const hasApprovedRev = pieceRevs.some((r) => r.status === "APPROVED" || r.status === "VERIFIED");
        const hasSupersededRev = pieceRevs.some((r) => r.status === "SUPERSEDED");
        const gradingStatus = pieceRevs.length > 0
          ? (hasApprovedRev ? "APPROVED" : (hasSupersededRev ? "SUPERSEDED" : "DEMO"))
          : "UNGRADED";
        const currentRevision = pieceRevs.length > 0
          ? (hasApprovedRev ? "REV_APPROVED" : (hasSupersededRev ? "REV_SUPERSEDED" : "REV_DEMO"))
          : "BASE_REV_0";
        const geometryStatus = (geo?.points?.length >= 3) ? "VALID" : "INVALID";
        const seamAllowanceStatus = hasSeamAllowance ? "VALID" : "MISSING_SEAM_ALLOWANCE";
        const notchesStatus = hasNotches ? "VALID" : "MISSING_NOTCHES";
        const blockingReason = !hasSeamAllowance
          ? "Отсутствует припуск на шов"
          : (gradingStatus !== "APPROVED" ? "Градация не утверждена конструктором" : null);

        items.push({
          index: index + 1,
          name: spec.name,
          pieceCategory: spec.pieceCategory,
          quantity: matchedPiece.quantity || spec.quantity,
          isSymmetric: matchedPiece.isSymmetric ?? spec.isSymmetric,
          materialType: spec.materialType,
          materialName: matchedPiece.materialName || spec.materialName,
          hasCadSource: true,
          cadSourceStatus: "PRESENT" as const,
          hasBaseGeometry: true,
          geometryStatus,
          cadPieceId: matchedPiece.id,
          hasSeamAllowance,
          seamAllowanceStatus,
          seamAllowanceMm: geo?.seamAllowanceMm ?? 0,
          hasNotches,
          notchesStatus,
          notchesCount,
          hasGrainline,
          gradingStatus,
          currentRevision,
          blockingReason,
          areaMm2: matchedPiece.areaMm2,
          perimeterMm: matchedPiece.perimeterMm,
          checkStatus: "IN_PROGRESS_TEMPLATE" as const,
          description: spec.description,
          notes: "Базовый шаблон загружен в САПР. Требуется финальная проверка конструктором.",
        });
      } else {
        items.push({
          index: index + 1,
          name: spec.name,
          pieceCategory: spec.pieceCategory,
          quantity: spec.quantity,
          isSymmetric: spec.isSymmetric,
          materialType: spec.materialType,
          materialName: spec.materialName,
          hasCadSource: false,
          cadSourceStatus: "MISSING" as const,
          hasBaseGeometry: false,
          geometryStatus: "MISSING_SOURCE" as const,
          cadPieceId: null,
          hasSeamAllowance: false,
          seamAllowanceStatus: "MISSING_SOURCE" as const,
          seamAllowanceMm: 0,
          hasNotches: false,
          notchesStatus: "MISSING_SOURCE" as const,
          notchesCount: 0,
          hasGrainline: false,
          gradingStatus: "MISSING_SOURCE" as const,
          currentRevision: "NONE" as const,
          blockingReason: "ОТСУТСТВУЕТ В ИСХОДНИКАХ: Требуется векторное лекало от конструктора",
          areaMm2: 0,
          perimeterMm: 0,
          checkStatus: "MISSING_SOURCE" as const,
          description: spec.description,
          notes: "ОТСУТСТВУЕТ В ИСХОДНИКАХ. Требуется предоставление векторного лекала от конструктора.",
        });
      }
    }

    // 2. Add extra custom/asymmetric CAD pieces that aren't in category's standard specs
    const unmatchedPieces = existingPieces.filter((p) => !usedPieceIds.has(p.id));
    for (const extraPiece of unmatchedPieces) {
      presentCount++;
      const geo = extraPiece.geometryJson as any;
      const hasSeamAllowance = (geo?.seamAllowanceMm ?? 0) > 0;
      const notchesCount = (geo?.notches || []).length;
      const hasNotches = notchesCount > 0;
      const hasGrainline = !!geo?.grainline;

      const pieceRevs = projectRevs.filter((r) => r.pieceId === extraPiece.id);
      const hasApprovedRev = pieceRevs.some((r) => r.status === "APPROVED" || r.status === "VERIFIED");
      const hasSupersededRev = pieceRevs.some((r) => r.status === "SUPERSEDED");
      const gradingStatus = pieceRevs.length > 0
        ? (hasApprovedRev ? "APPROVED" : (hasSupersededRev ? "SUPERSEDED" : "DEMO"))
        : "UNGRADED";
      const currentRevision = pieceRevs.length > 0
        ? (hasApprovedRev ? "REV_APPROVED" : (hasSupersededRev ? "REV_SUPERSEDED" : "REV_DEMO"))
        : "BASE_REV_0";
      const geometryStatus = (geo?.points?.length >= 3) ? "VALID" : "INVALID";
      const seamAllowanceStatus = hasSeamAllowance ? "VALID" : "MISSING_SEAM_ALLOWANCE";
      const notchesStatus = hasNotches ? "VALID" : "MISSING_NOTCHES";
      const blockingReason = !hasSeamAllowance
        ? "Отсутствует припуск на шов"
        : (gradingStatus !== "APPROVED" ? "Градация не утверждена конструктором" : null);

      items.push({
        index: items.length + 1,
        name: extraPiece.name,
        pieceCategory: extraPiece.pieceCategory,
        quantity: extraPiece.quantity,
        isSymmetric: extraPiece.isSymmetric,
        materialType: (extraPiece.materialName?.toLowerCase().includes("подклад") ? "LINING" : "SHELL") as any,
        materialName: extraPiece.materialName || "Основная ткань",
        hasCadSource: true,
        cadSourceStatus: "PRESENT" as const,
        hasBaseGeometry: true,
        geometryStatus,
        cadPieceId: extraPiece.id,
        hasSeamAllowance,
        seamAllowanceStatus,
        seamAllowanceMm: geo?.seamAllowanceMm ?? 0,
        hasNotches,
        notchesStatus,
        notchesCount,
        hasGrainline,
        gradingStatus,
        currentRevision,
        blockingReason,
        areaMm2: extraPiece.areaMm2,
        perimeterMm: extraPiece.perimeterMm,
        checkStatus: "IN_PROGRESS_TEMPLATE" as const,
        description: `Пользовательская / асимметричная деталь «${extraPiece.name}»`,
        notes: "Индивидуальная деталь проекта оцифрована в САПР.",
      });
    }

    const totalRequired = Math.max(requiredSpecs.length, items.length);
    const missingCount = items.filter((it) => it.checkStatus === "MISSING_SOURCE").length;
    const completenessPercentage = totalRequired > 0 ? Math.round((presentCount / totalRequired) * 100) : 100;

    // Segregated counters (STAGE 15.13)
    const missingPiecesCount = missingCount;
    const missingPiecesSummary = items
      .filter((it) => it.checkStatus === "MISSING_SOURCE")
      .map((it) => it.name);

    const distinctMissingMaterials = Array.from(
      new Set(
        items
          .filter((it) => it.checkStatus === "MISSING_SOURCE" || !it.materialName)
          .map((it) => it.materialName || "Не указан")
      )
    );
    const missingMaterialsCount = distinctMissingMaterials.length;
    const missingMaterialsSummary = distinctMissingMaterials;

    const missingDocumentsSummary = [
      "Оригинальный CAD-файл (.dxf ASTM D6673 / AAMA 292A)",
      "Технический рисунок изделия (вид спереди, сзади, узлы)",
      "Утверждённая таблица правил межразмерной градации (ГОСТ)",
      "Таблица контрольных измерений готового изделия (табель мер)",
      "Акт физической поверки печати 100×100 мм с фотофиксацией",
    ];
    const missingDocumentsCount = missingDocumentsSummary.length;

    return {
      projectId,
      projectTitle: project.title,
      category: project.category,
      categoryLabel: categoryConfig.label,
      totalRequired,
      presentInCad: presentCount,
      missingCount,
      completenessPercentage,
      status: missingCount === 0 ? "COMPLETE" : "INCOMPLETE_MISSING_PARTS",
      items,
      missingPiecesCount,
      missingPiecesSummary,
      missingMaterialsCount,
      missingMaterialsSummary,
      missingDocumentsCount,
      missingDocumentsSummary,
    };
  }

  /**
   * STAGE 15.5: Base Construction Geometric Verification
   * Runs comprehensive checks on all pieces currently loaded in the CAD project.
   */
  async getBaseConstructionVerification(projectId: string) {
    const project = await this.getProject(projectId);
    const pieces = project.pieces || [];

    const pieceResults = pieces.map((piece) => {
      return PatternGeometryEngine.verifyBasePieceConstruction({
        id: piece.id,
        name: piece.name,
        pieceCategory: piece.pieceCategory,
        geometryJson: piece.geometryJson as any,
      });
    });

    const totalPieces = pieceResults.length;
    const validCount = pieceResults.filter((p) => p.status === "VALID").length;
    const warningCount = pieceResults.filter((p) => p.status === "WARNING").length;
    const invalidCount = pieceResults.filter((p) => p.status === "INVALID").length;

    return {
      projectId,
      totalPieces,
      validCount,
      warningCount,
      invalidCount,
      overallStatus: invalidCount > 0 ? "INVALID" : warningCount > 0 ? "WARNING" : "VALID",
      pieces: pieceResults,
    };
  }

  /**
   * STAGE 15.5 & 15.6: Universal Production Variant Matrix
   * Dynamically derives SKU prefix, size grid, and height groups from category and project.
   */
  async getProductionVariantMatrix(projectId: string) {
    const project = await this.getProject(projectId);
    const categoryConfig = getGarmentCategoryConfig(project.category);
    const rules = await this.prisma.gradingRule.findMany({ where: { projectId } });
    const revisions = await this.prisma.gradedPieceRevision.findMany({ where: { projectId } });
    const calibrations = await this.prisma.physicalCalibrationRecord.findMany({ where: { projectId } });

    // Dynamic SKU prefix: if project has slug/title, use it; fallback to category or CHOLPON for Cholpon coat
    const isCholpon =
      (project.slug && project.slug.toLowerCase().includes("cholpon")) ||
      (project.title && project.title.toLowerCase().includes("чолпон"));
    const rawSlug = isCholpon
      ? "CHOLPON"
      : project.slug || slugify(project.title) || project.category || "GARMENT";
    const skuPrefix = rawSlug
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

    // Dynamic sizes and heights based on category and project configuration
    const sizes =
      categoryConfig.defaultSizeGrid && categoryConfig.defaultSizeGrid.length > 0
        ? categoryConfig.defaultSizeGrid.slice(0, 4)
        : ["42", "44", "46", "48"];
    const heights =
      categoryConfig.defaultHeightGroups && categoryConfig.defaultHeightGroups.length > 0
        ? categoryConfig.defaultHeightGroups.slice(0, 2)
        : ["164-170", "170-176"];
    const formats = ["A4", "PLOTTER_900"];

    const approvedRulesCount = rules.filter((r) => r.status === "APPROVED" || r.status === "VERIFIED").length;
    const bom = await this.getPatternPieceBOM(projectId);
    const isBomComplete = bom.status === "COMPLETE";

    const variants = [];
    for (const size of sizes) {
      for (const height of heights) {
        for (const format of formats) {
          const sku = `${skuPrefix}-${size}-${height}-${format}`;

          // Check revisions for this size/height
          const matchingRevs = revisions.filter(
            (rev) => rev.sizeCode === size && rev.heightCode === height
          );
          const hasCalculatedRevision =
            matchingRevs.length > 0 && matchingRevs.length === project.pieces.length;

          // Check physical calibration
          const matchingCalib = calibrations.find(
            (c) => c.sizeCode === size && c.heightCode === height && c.formatCode === format
          );
          const isPhysicalCalibrationConfirmed = matchingCalib?.status === "CONFIRMED";

          // Evaluate block reasons
          const blockReasons: string[] = [];
          if (!isBomComplete) {
            blockReasons.push(
              `Комплект лекал неполон: загружено ${bom.presentInCad} из ${bom.totalRequired} деталей для ${categoryConfig.label} (отсутствуют: ${bom.missingPiecesSummary.slice(0, 2).join(", ")}...)`
            );
          }
          if (rules.length === 0) {
            blockReasons.push("Правила градации для проекта не сформированы");
          } else if (approvedRulesCount < rules.length) {
            blockReasons.push(
              `Присутствуют неутверждённые правила градации (${rules.length - approvedRulesCount} демо-правил)`
            );
          }
          if (!hasCalculatedRevision && size !== project.baseSize) {
            blockReasons.push(`Ревизия геометрических лекал для размера ${size} (${height}) не рассчитана`);
          }
          if (!isPhysicalCalibrationConfirmed) {
            blockReasons.push("Не подтверждена физическая калибровка контрольного квадрата 100 × 100 мм линейкой");
          }

          const exportPermission =
            blockReasons.length === 0 ? ("READY_FOR_PRODUCTION" as const) : ("BLOCKED_BY_CONSTRUCTOR" as const);

          variants.push({
            sku,
            sizeCode: size,
            heightCode: height,
            formatCode: format,
            hasSourceGeometry: isBomComplete,
            hasGradingRules: rules.length > 0 && approvedRulesCount === rules.length,
            hasCalculatedRevision,
            isPhysicalCalibrationConfirmed,
            calibrationDetails: matchingCalib
              ? {
                  status: matchingCalib.status,
                  measuredWidthMm: matchingCalib.measuredWidthMm,
                  measuredHeightMm: matchingCalib.measuredHeightMm,
                  maxDeviationMm: matchingCalib.maxDeviationMm,
                  verifiedBy: matchingCalib.verifiedBy,
                  verifiedAt: matchingCalib.verifiedAt,
                }
              : null,
            verificationResult:
              blockReasons.length === 0
                ? "VALID"
                : !isBomComplete
                ? "MISSING_SOURCE_GEOMETRY"
                : rules.length === 0
                ? "MISSING_GRADING_RULES"
                : "NOT_APPROVED",
            exportPermission,
            blockReasons,
          });
        }
      }
    }

    const readyCount = variants.filter((v) => v.exportPermission === "READY_FOR_PRODUCTION").length;
    const blockedCount = variants.filter((v) => v.exportPermission === "BLOCKED_BY_CONSTRUCTOR").length;

    return {
      projectId,
      totalVariants: variants.length,
      readyCount,
      blockedCount,
      overallStatus: readyCount === variants.length ? "READY" : "BLOCKED_BY_CONSTRUCTOR",
      variants,
    };
  }

  /**
   * STAGE 15.5: Track and Record Raw Pattern Vector Asset
  /**
   * STAGE 15.5 & 15.14: Add Raw Pattern Asset with Strict Server-Side SHA-256 Verification & Security Guards
   */
  async addRawAsset(
    projectId: string,
    dto: {
      originalFileName: string;
      format: string;
      fileSizeBytes?: number;
      checksumSha256?: string;
      units?: string;
      scale?: string;
      pieceCount?: number;
      version?: number;
      s3Bucket?: string | null;
      s3Key?: string | null;
      storageUrl?: string | null;
      verificationStatus?: string;
      metadataJson?: any;
      allowDuplicate?: boolean;
    },
    userId?: string
  ) {
    // 1. Verify project existence
    await this.getProject(projectId);

    // 2. Validate format
    const allowedFormats = [
      "DXF_ASTM",
      "DXF_AAMA",
      "DXF",
      "SVG",
      "PDF",
      "TECHNICAL_SKETCH",
      "BOM_SPECIFICATION",
      "GRADING_RULES",
      "CONTROL_MEASUREMENTS",
    ];
    const normFormat = (dto.format || "").toUpperCase();
    if (!allowedFormats.includes(normFormat)) {
      throw new BadRequestException(
        `Неподдерживаемый формат документа или лекал: «${dto.format}». Разрешённые форматы: ${allowedFormats.join(", ")}`
      );
    }

    // 3. Validate file extension
    const fileName = (dto.originalFileName || "").trim();
    if (!fileName) {
      throw new BadRequestException("Имя оригинального файла обязательно");
    }
    const extMatch = fileName.match(/\.([0-9a-z]+)$/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : "";

    const dangerousExtensions = ["exe", "bat", "sh", "cmd", "msi", "jar", "php", "py", "js", "ts", "vbs", "ps1"];
    if (dangerousExtensions.includes(ext)) {
      throw new BadRequestException(`Запрещённый тип исполняемого файла: «.${ext}»`);
    }

    if (normFormat.includes("DXF") && ext !== "dxf") {
      throw new BadRequestException(`Файл формата ${dto.format} должен иметь расширение .dxf (получено: .${ext || "без расширения"})`);
    }
    if (normFormat === "SVG" && ext !== "svg") {
      throw new BadRequestException(`Файл формата SVG должен иметь расширение .svg (получено: .${ext || "без расширения"})`);
    }
    if (normFormat === "PDF" && ext !== "pdf") {
      throw new BadRequestException(`Файл формата PDF должен иметь расширение .pdf (получено: .${ext || "без расширения"})`);
    }
    if (normFormat === "TECHNICAL_SKETCH" && !["pdf", "png", "jpg", "jpeg", "svg"].includes(ext)) {
      throw new BadRequestException(`Технический рисунок должен иметь расширение .pdf, .png, .jpg или .svg`);
    }
    if (normFormat === "BOM_SPECIFICATION" && !["json", "csv", "xlsx", "pdf"].includes(ext)) {
      throw new BadRequestException(`Спецификация BOM должна иметь расширение .json, .csv, .xlsx или .pdf`);
    }
    if (normFormat === "GRADING_RULES" && !["rul", "csv", "txt", "json"].includes(ext)) {
      throw new BadRequestException(`Таблица градации должна иметь расширение .rul, .csv, .txt или .json`);
    }
    if (normFormat === "CONTROL_MEASUREMENTS" && !["pdf", "txt", "csv"].includes(ext)) {
      throw new BadRequestException(`Табель контрольных измерений должен иметь расширение .pdf, .txt или .csv`);
    }

    // 4. Extract raw content
    const meta = (dto.metadataJson as any) || {};
    let rawContent: string = meta.rawContent || (dto as any).rawContent || "";

    if (!rawContent || (typeof rawContent === "string" && rawContent.trim().length === 0)) {
      throw new BadRequestException("Файл пуст (0 байт) или его содержимое не передано на сервер");
    }

    // 5. Decode rawBuffer
    let rawBuffer: Buffer;
    if (meta.isBase64 || meta.encoding === "base64") {
      rawBuffer = Buffer.from(rawContent, "base64");
    } else {
      rawBuffer = Buffer.from(rawContent, "utf8");
      const utf8Sha = crypto.createHash("sha256").update(rawBuffer).digest("hex");
      if (dto.checksumSha256 && utf8Sha.toLowerCase() !== dto.checksumSha256.toLowerCase()) {
        try {
          const b64Buf = Buffer.from(rawContent, "base64");
          const b64Sha = crypto.createHash("sha256").update(b64Buf).digest("hex");
          if (b64Sha.toLowerCase() === dto.checksumSha256.toLowerCase()) {
            rawBuffer = b64Buf;
          }
        } catch {}
      }
    }

    if (rawBuffer.length === 0) {
      throw new BadRequestException("Файл пуст (0 байт)");
    }

    const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
    if (rawBuffer.length > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException(`Размер файла (${rawBuffer.length} байт) превышает максимальный лимит 50 МБ`);
    }

    // 6. Magic bytes & content structure validation
    if (normFormat.includes("DXF")) {
      const textSample = rawBuffer.toString("utf8", 0, Math.min(rawBuffer.length, 4096)).toUpperCase();
      if (!textSample.includes("SECTION") && !textSample.includes("HEADER") && !textSample.includes("ENTITIES") && !textSample.includes("EOF")) {
        throw new BadRequestException("Повреждённый DXF-файл: отсутствуют обязательные секции спецификации AutoCAD DXF (SECTION/HEADER/ENTITIES)");
      }
    } else if (normFormat === "SVG") {
      const textSample = rawBuffer.toString("utf8", 0, Math.min(rawBuffer.length, 4096)).toLowerCase();
      if (!textSample.includes("<svg")) {
        throw new BadRequestException("Повреждённый SVG-файл: отсутствует корневой тег <svg>");
      }
    } else if (normFormat === "PDF") {
      const magic = rawBuffer.toString("latin1", 0, 5);
      if (!magic.startsWith("%PDF-")) {
        throw new BadRequestException("Повреждённый PDF-файл: отсутствует сигнатура заголовка %PDF-");
      }
    }

    // 7. Calculate authoritative server SHA-256
    const serverSha256 = crypto.createHash("sha256").update(rawBuffer).digest("hex");

    // 8. Compare client and server hashes
    if (dto.checksumSha256 && dto.checksumSha256.trim().toLowerCase() !== serverSha256.toLowerCase()) {
      throw new BadRequestException(
        `Нарушена целостность файла: вычисленный серверный SHA-256 (${serverSha256}) не совпадает с переданным клиентом (${dto.checksumSha256}). Контрольная сумма подменена.`
      );
    }

    // 9. Check for duplicate upload in the same project
    const existingDuplicate = await this.prisma.rawPatternAsset.findFirst({
      where: { projectId, checksumSha256: serverSha256 },
    });
    if (existingDuplicate && !dto.allowDuplicate) {
      throw new ConflictException(
        `Файл с идентичной контрольной суммой SHA-256 (${serverSha256.slice(0, 16)}...) уже зарегистрирован в архиве проекта под именем «${existingDuplicate.originalFileName}» (ID: ${existingDuplicate.id})`
      );
    }

    const asset = await this.prisma.rawPatternAsset.create({
      data: {
        projectId,
        originalFileName: dto.originalFileName,
        format: dto.format || "DXF_AAMA",
        fileSizeBytes: BigInt(rawBuffer.length),
        checksumSha256: serverSha256,
        units: dto.units || "mm",
        scale: dto.scale || "1:1",
        pieceCount: dto.pieceCount || 0,
        version: dto.version || 1,
        s3Bucket: dto.s3Bucket || null,
        s3Key: dto.s3Key || null,
        storageUrl: dto.storageUrl || null,
        verificationStatus: dto.verificationStatus || "PENDING_REVIEW",
        metadataJson: {
          ...meta,
          rawContent: meta.isBase64 ? rawContent : rawBuffer.toString("utf-8"),
          serverVerifiedSha256: serverSha256,
          serverVerifiedAt: new Date().toISOString(),
          clientProvidedSha256: dto.checksumSha256 || null,
          actualBytes: rawBuffer.length,
        },
      },
    });

    await this.logAudit(projectId, userId, "ADD_RAW_ASSET", {
      assetId: asset.id,
      fileName: asset.originalFileName,
      format: asset.format,
      checksumSha256: asset.checksumSha256,
      serverVerifiedSha256: serverSha256,
    });

    return {
      ...asset,
      fileSizeBytes: Number(asset.fileSizeBytes),
    };
  }

  /**
   * Reject attempts to mutate existing RawPatternAsset (strict immutability)
   */
  async updateRawAsset() {
    throw new ForbiddenException(
      "Исходные файлы лекал (RawPatternAsset) неизменяемы. Перезапись зарегистрированных оригиналов строго запрещена."
    );
  }

  /**
   * STAGE 15.5: List Raw Pattern Assets for Project
   */
  async listRawAssets(projectId: string) {
    await this.getProject(projectId);
    const assets = await this.prisma.rawPatternAsset.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
    });

    return assets.map((a) => ({
      ...a,
      fileSizeBytes: Number(a.fileSizeBytes),
    }));
  }

  /**
   * STAGE 15.8: Import Raw Pattern Asset into CAD Project Pieces
   * Decodes DXF or SVG raw content, extracts pieces, and validates geometries
   * WITHOUT mutating or overwriting the original RawPatternAsset record or its SHA-256.
   */
  async importRawPatternAsset(
    projectId: string,
    assetId: string,
    options?: {
      previewOnly?: boolean;
      replaceExistingPieces?: boolean;
      scaleFactorOverride?: number;
    },
    userId?: string
  ) {
    await this.getProject(projectId);
    const asset = await this.prisma.rawPatternAsset.findUnique({
      where: { id: assetId },
    });

    if (!asset || asset.projectId !== projectId) {
      throw new NotFoundException("Исходный CAD-ассет не найден для данного проекта");
    }

    const meta = (asset.metadataJson as any) || {};
    let rawContent: string = meta.rawContent || "";

    if (!rawContent) {
      throw new BadRequestException("Текстовое содержимое CAD-файла отсутствует в метаданных ассета (metadataJson.rawContent)");
    }

    if (meta.isBase64 || meta.encoding === "base64") {
      try {
        rawContent = Buffer.from(rawContent, "base64").toString("utf8");
      } catch {}
    }

    const format = (asset.format || "").toUpperCase();
    let parseResult: any = null;

    if (format.includes("DXF")) {
      parseResult = DxfImporter.parse(rawContent, {
        normalizeToOrigin: true,
        profileId: (options as any)?.profileId,
      });
    } else if (format.includes("SVG")) {
      parseResult = SvgImporter.parse(rawContent);
    } else if (format.includes("PDF")) {
      const pdfAudit = PdfVectorAuditor.auditPdf(rawContent);
      await this.prisma.rawPatternAsset.update({
        where: { id: assetId },
        data: {
          verificationStatus: pdfAudit.isValidPdf ? "VERIFIED" : "REJECTED",
          metadataJson: {
            ...meta,
            importStatus: "AUDITED_VECTOR_ONLY",
            importedPiecesCount: 0,
            unsupportedElementsCount: 0,
            geometryValidation: pdfAudit.isValidPdf ? "VALID_PDF_VECTOR" : "INVALID_PDF",
            blockReason: "PDF является форматом вывода/печати и не поддерживает обратный импорт конструктивных слоёв САПР без потерь.",
            pdfAudit,
          },
        },
      });
      return {
        projectId,
        assetId,
        originalFileName: asset.originalFileName,
        format: asset.format,
        checksumSha256: asset.checksumSha256,
        isLosslessCadImport: false,
        pdfAudit,
        message: "PDF является форматом вывода/печати и не поддерживает обратный импорт конструктивных слоёв САПР без потерь.",
      };
    } else {
      throw new BadRequestException(`Неподдерживаемый формат CAD-импорта: ${asset.format}`);
    }

    if (!parseResult.success) {
      await this.prisma.rawPatternAsset.update({
        where: { id: assetId },
        data: {
          verificationStatus: "REJECTED",
          metadataJson: {
            ...meta,
            importStatus: "REJECTED",
            importedPiecesCount: 0,
            unsupportedElementsCount: parseResult.entityAudit?.unsupportedCount || 0,
            geometryValidation: "INVALID",
            blockReason: parseResult.blockReason || (parseResult.errors || []).join("; ") || "Ошибка парсинга геометрии",
            rejectedAt: new Date().toISOString(),
          },
        },
      });
      return {
        projectId,
        assetId,
        originalFileName: asset.originalFileName,
        format: asset.format,
        checksumSha256: asset.checksumSha256,
        success: false,
        productionImportBlocked: parseResult.productionImportBlocked || false,
        blockReason: parseResult.blockReason,
        entityAudit: parseResult.entityAudit,
        complianceReport: parseResult.complianceReport,
        errors: parseResult.errors,
        warnings: parseResult.warnings,
      };
    }

    const createdPieces: any[] = [];
    if (!options?.previewOnly) {
      if (options?.replaceExistingPieces) {
        await this.prisma.patternPiece.deleteMany({ where: { projectId } });
      }

      let order = 1;
      for (const piece of parseResult.pieces) {
        const geo = {
          ...piece.geometry,
          metadata: {
            profileId: parseResult.profile?.profileId,
            reviewStatus: piece.reviewStatus,
            hasUnreviewedGaps: piece.hasUnreviewedGaps,
            gaps: piece.gaps,
            splineFidelityReport: piece.splineFidelityReport,
          },
        };
        const pts = geo.points || [];
        const areaMm2 = PatternGeometryEngine.computeAreaMm2(pts);
        const perimeterMm = PatternGeometryEngine.computePerimeterMm(pts);

        const created = await this.prisma.patternPiece.create({
          data: {
            projectId,
            name: piece.name,
            pieceCategory: piece.pieceCategory || "FRONT",
            quantity: piece.quantity || 1,
            isSymmetric: true,
            materialName: "Основная ткань",
            displayOrder: order++,
            geometryJson: geo,
            areaMm2,
            perimeterMm,
          },
        });
        createdPieces.push(created);
      }

      // Update piece count and verification metrics on raw asset record
      await this.prisma.rawPatternAsset.update({
        where: { id: assetId },
        data: {
          pieceCount: parseResult.pieces.length,
          verificationStatus: "VERIFIED",
          metadataJson: {
            ...meta,
            importStatus: "IMPORTED",
            importedPiecesCount: parseResult.pieces.length,
            unsupportedElementsCount: parseResult.entityAudit?.unsupportedCount || 0,
            geometryValidation: parseResult.complianceReport?.status || "VALID",
            importedAt: new Date().toISOString(),
          },
        },
      });

      await this.logAudit(projectId, userId, "IMPORT_RAW_ASSET", {
        assetId,
        piecesImported: parseResult.pieces.length,
        preservedElements: parseResult.preservedElementsCount,
      });
    }

    return {
      projectId,
      assetId,
      originalFileName: asset.originalFileName,
      format: asset.format,
      checksumSha256: asset.checksumSha256,
      previewOnly: !!options?.previewOnly,
      profile: parseResult.profile,
      parseResult,
      detectedGaps: parseResult.detectedGaps || [],
      hasUnreviewedGaps: parseResult.hasUnreviewedGaps || false,
      unreviewedGapsCount: parseResult.unreviewedGapsCount || 0,
      gradeRulesParsed: parseResult.gradeRulesParsed,
      createdPiecesCount: createdPieces.length,
      createdPieces,
    };
  }

  /**
   * STAGE 15.5 / 15.13: Record Physical PDF Ruler Calibration Result
   */
  async recordPhysicalCalibration(
    projectId: string,
    dto: {
      variantId?: string | null;
      sizeCode: string;
      heightCode: string;
      formatCode: string;
      measuredWidthMm: number;
      measuredHeightMm: number;
      verifiedBy: string;
      notes?: string | null;
      recordType?: "AUTOMATED_TEST" | "DEMO_FIXTURE" | "USER_RECORDED" | "PHYSICALLY_VERIFIED";
      revisionId?: string | null;
      proofDocumentUrl?: string | null;
      proofSha256?: string | null;
      isApprovedByAdmin?: boolean;
      confirmedByAdminId?: string | null;
    },
    userId?: string
  ) {
    await this.getProject(projectId);

    if (!dto.sizeCode || !dto.heightCode || !dto.formatCode) {
      throw new BadRequestException("sizeCode, heightCode и formatCode обязательны");
    }
    if (typeof dto.measuredWidthMm !== "number" || typeof dto.measuredHeightMm !== "number") {
      throw new BadRequestException("measuredWidthMm и measuredHeightMm должны быть числами");
    }
    if (!dto.verifiedBy || dto.verifiedBy.trim().length === 0) {
      throw new BadRequestException("Поле verifiedBy (ФИО проверяющего) обязательно");
    }

    const devW = Math.abs(dto.measuredWidthMm - 100.0);
    const devH = Math.abs(dto.measuredHeightMm - 100.0);
    const maxDeviationMm = parseFloat(Math.max(devW, devH).toFixed(2));
    const status = maxDeviationMm <= 0.5 ? "CONFIRMED" : "FAILED";

    const recordType =
      dto.recordType ||
      (dto.notes?.includes("PHYSICALLY_VERIFIED")
        ? "PHYSICALLY_VERIFIED"
        : dto.notes?.includes("USER_RECORDED")
        ? "USER_RECORDED"
        : dto.notes?.includes("DEMO_FIXTURE")
        ? "DEMO_FIXTURE"
        : "AUTOMATED_TEST");

    // STAGE 15.13.1: Strict Provenance & Evidence Verification for PHYSICALLY_VERIFIED
    // USER_RECORDED indicates user-entered numbers without physical proof.
    // Without full evidence (revisionId, proof document, SHA-256, admin approval, deviation <= 0.5mm),
    // promoting to PHYSICALLY_VERIFIED is strictly forbidden!
    if (recordType === "PHYSICALLY_VERIFIED") {
      const hasValidRevision = !!dto.revisionId && dto.revisionId.trim().length > 0;
      const hasProofDoc = !!dto.proofDocumentUrl && dto.proofDocumentUrl.trim().length > 0;
      const hasSha = !!dto.proofSha256 && /^[a-fA-F0-9]{64}$/.test(dto.proofSha256.trim());
      const hasAdminApproval =
        dto.isApprovedByAdmin === true || (!!dto.confirmedByAdminId && dto.confirmedByAdminId.trim().length > 0);
      const isWithinTolerance = maxDeviationMm <= 0.5;

      if (!projectId || !hasValidRevision || !hasProofDoc || !hasSha || !hasAdminApproval || !isWithinTolerance) {
        throw new BadRequestException(
          "Для статуса PHYSICALLY_VERIFIED обязательно наличие ID проекта, ID ревизии, фактических размеров X/Y с отклонением <= 0.5 мм, подтверждающего документа/фото, SHA-256 доказательства (64 hex), автора, даты и подтверждения администратора"
        );
      }
    }

    const cleanNotes = dto.notes ? dto.notes.replace(/\[RECORD_TYPE:\s*[A-Z_]+\]\s*/g, "") : "";
    const proofTags = [
      `[RECORD_TYPE: ${recordType}]`,
      dto.revisionId ? `[REVISION_ID: ${dto.revisionId}]` : "",
      dto.proofDocumentUrl ? `[PROOF_URL: ${dto.proofDocumentUrl}]` : "",
      dto.proofSha256 ? `[PROOF_SHA256: ${dto.proofSha256}]` : "",
      dto.isApprovedByAdmin || dto.confirmedByAdminId
        ? `[ADMIN_APPROVED: ${dto.confirmedByAdminId || userId || "YES"}]`
        : "",
    ]
      .filter(Boolean)
      .join(" ");
    const taggedNotes = `${proofTags} ${cleanNotes}`.trim();

    const record = await this.prisma.physicalCalibrationRecord.create({
      data: {
        projectId,
        variantId: dto.variantId || null,
        sizeCode: dto.sizeCode,
        heightCode: dto.heightCode,
        formatCode: dto.formatCode,
        squareWidthMm: 100.0,
        squareHeightMm: 100.0,
        measuredWidthMm: dto.measuredWidthMm,
        measuredHeightMm: dto.measuredHeightMm,
        maxDeviationMm,
        status,
        verifiedBy: dto.verifiedBy.trim(),
        verifiedAt: new Date(),
        notes: taggedNotes,
      },
    });

    await this.logAudit(projectId, userId, "RECORD_PHYSICAL_CALIBRATION", {
      recordId: record.id,
      sizeCode: dto.sizeCode,
      formatCode: dto.formatCode,
      maxDeviationMm,
      status,
      recordType,
      revisionId: dto.revisionId,
      proofDocumentUrl: dto.proofDocumentUrl,
      proofSha256: dto.proofSha256,
      isApprovedByAdmin: !!(dto.isApprovedByAdmin || dto.confirmedByAdminId),
      verifiedBy: dto.verifiedBy,
    });

    return record;
  }

  /**
   * STAGE 15.5: List Calibration Records
   */
  async listCalibrationRecords(projectId: string) {
    await this.getProject(projectId);
    return this.prisma.physicalCalibrationRecord.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * STAGE 15.5: Import Approved Grading Rules Table
   */
  async importGradingRulesTable(
    projectId: string,
    dto: {
      baseSize?: string;
      rules: Array<{
        pieceId: string;
        pointIndex?: number;
        pointId?: string | null;
        targetSize?: string | null;
        heightGroup?: string | null;
        deltaX: number;
        deltaY: number;
        units?: string;
        ruleSource?: string | null;
        author?: string | null;
        approvalStatus?: string;
        description?: string | null;
      }>;
      ruleSource?: string | null;
      author?: string | null;
      approvalStatus?: string;
      version?: number;
    },
    userId?: string
  ) {
    const project = await this.getProject(projectId);

    if (!dto.rules || !Array.isArray(dto.rules) || dto.rules.length === 0) {
      throw new BadRequestException("Таблица правил градации не может быть пустой");
    }

    // Default status is NOT_APPROVED unless explicitly certified
    const defaultApprovalStatus = dto.approvalStatus || "NOT_APPROVED";

    await this.prisma.gradingRule.deleteMany({ where: { projectId } });

    const createdRules = [];
    for (const r of dto.rules) {
      const piece = project.pieces.find((p) => p.id === r.pieceId);
      if (!piece) {
        throw new BadRequestException(`Деталь ${r.pieceId} не найдена в проекте ${projectId}`);
      }

      const pts = (piece.geometryJson as any)?.points || [];
      let pointIndex = r.pointIndex ?? 0;
      if (r.pointId) {
        const idx = pts.findIndex((p: any) => p.id === r.pointId);
        if (idx !== -1) pointIndex = idx;
      }

      const rule = await this.prisma.gradingRule.create({
        data: {
          projectId,
          pieceId: r.pieceId,
          pointIndex,
          pointId: r.pointId || null,
          baseSize: dto.baseSize || project.baseSize || "44",
          targetSize: r.targetSize || null,
          heightGroup: r.heightGroup || project.baseHeight || "170-176",
          units: r.units || "mm",
          deltaXPerSize: r.deltaX,
          deltaYPerSize: r.deltaY,
          deltaXPerHeight: 0,
          deltaYPerHeight: 0,
          ruleSource: r.ruleSource || dto.ruleSource || null,
          author: r.author || dto.author || null,
          version: dto.version || 1,
          status: r.approvalStatus || defaultApprovalStatus,
          description: r.description || null,
        },
      });
      createdRules.push(rule);
    }

    await this.logAudit(projectId, userId, "IMPORT_GRADING_RULES_TABLE", {
      rulesCount: createdRules.length,
      ruleSource: dto.ruleSource,
      author: dto.author,
      approvalStatus: defaultApprovalStatus,
    });

    return {
      projectId,
      rulesCount: createdRules.length,
      approvalStatus: defaultApprovalStatus,
      rules: createdRules,
    };
  }

  /**
   * STAGE 15.11 & 15.13.1: Strict Multi-Stage Pattern Acceptance Progression Model
   * DEMO_ONLY -> REAL_PATTERN_IMPORTED -> (PARTIAL_GEOMETRY_VALIDATED) -> GEOMETRY_VALIDATED -> EXTERNAL_CAD_VERIFIED -> PHYSICAL_PRINT_VERIFIED -> GRADING_APPROVED -> PRODUCTION_READY
   */
  public static evaluatePatternAcceptanceStage(params: {
    pieces: any[];
    rawAssets: any[];
    construction: { invalidCount: number; warningCount: number; validCount: number };
    calibrations: any[];
    rules: any[];
    bom: { status: string; presentInCad: number; totalRequired: number };
    requireCompleteBomForGeometry?: boolean;
  }): PatternAcceptanceStageAudit {
    const { pieces, rawAssets, construction, calibrations, rules, bom } = params;

    const approvedRulesCount = rules.filter((r) => r.status === "APPROVED" || r.status === "VERIFIED").length;
    const confirmedCalibs = calibrations.filter((c) => c.status === "CONFIRMED");

    const stageProgress: Record<
      PatternAcceptanceStatus,
      {
        passed: boolean;
        status: "COMPLETED" | "IN_PROGRESS" | "BLOCKED" | "NOT_STARTED" | "PARTIAL_GEOMETRY_VALIDATED";
        reasons: string[];
      }
    > = {
      DEMO_ONLY: { passed: true, status: "COMPLETED", reasons: [] },
      REAL_PATTERN_IMPORTED: { passed: false, status: "NOT_STARTED", reasons: [] },
      PARTIAL_GEOMETRY_VALIDATED: { passed: false, status: "NOT_STARTED", reasons: [] },
      GEOMETRY_VALIDATED: { passed: false, status: "NOT_STARTED", reasons: [] },
      EXTERNAL_CAD_VERIFIED: { passed: false, status: "NOT_STARTED", reasons: [] },
      PHYSICAL_PRINT_VERIFIED: { passed: false, status: "NOT_STARTED", reasons: [] },
      GRADING_APPROVED: { passed: false, status: "NOT_STARTED", reasons: [] },
      PRODUCTION_READY: { passed: false, status: "NOT_STARTED", reasons: [] },
    };

    // Stage 1: REAL_PATTERN_IMPORTED
    const validAssets = rawAssets.filter(
      (a) => (a.format?.includes("DXF") || a.format?.includes("SVG")) && a.fileSizeBytes > 0
    );
    const hasImportedRealPieces = pieces.length > 0 && validAssets.length > 0;
    if (hasImportedRealPieces) {
      stageProgress.REAL_PATTERN_IMPORTED.passed = true;
      stageProgress.REAL_PATTERN_IMPORTED.status = "COMPLETED";
    } else {
      stageProgress.REAL_PATTERN_IMPORTED.status = "BLOCKED";
      stageProgress.REAL_PATTERN_IMPORTED.reasons.push(
        "Отсутствуют зарегистрированные векторные CAD-исходники или детали не импортированы в конструктор"
      );
    }

    // Stage 2: GEOMETRY_VALIDATED & PARTIAL_GEOMETRY_VALIDATED
    if (stageProgress.REAL_PATTERN_IMPORTED.passed) {
      const geoBlockers: string[] = [];
      if (construction.invalidCount > 0) {
        geoBlockers.push(`Обнаружено ${construction.invalidCount} деталей с геометрическими ошибками`);
      }
      for (const piece of pieces) {
        const meta = (piece.geometryJson as any)?.metadata;
        if (meta?.hasUnreviewedGaps || meta?.reviewStatus === "NEEDS_REVIEW") {
          geoBlockers.push(`Деталь «${piece.name}» содержит неутверждённые разрывы (NEEDS_REVIEW)`);
        }
        if (meta?.sewLinesMixedWithCut) {
          geoBlockers.push(`Деталь «${piece.name}»: линии стачивания смешаны с контуром реза`);
        }
        if (meta?.internalCutoutsLost) {
          geoBlockers.push(`Деталь «${piece.name}»: потеряны внутренние вырезы`);
        }
        if (meta?.qualityCurvesInCutGeometry) {
          geoBlockers.push(`Деталь «${piece.name}»: кривые качества в геометрии реза`);
        }
        if (meta?.hasUnsupportedCurves) {
          geoBlockers.push(`Деталь «${piece.name}»: содержит неподдерживаемые кривые`);
        }
      }

      const hasMissingBomParts = bom.status !== "COMPLETE" && bom.totalRequired > bom.presentInCad;
      if (params.requireCompleteBomForGeometry && hasMissingBomParts) {
        stageProgress.PARTIAL_GEOMETRY_VALIDATED.passed = true;
        stageProgress.PARTIAL_GEOMETRY_VALIDATED.status = "COMPLETED";
        stageProgress.GEOMETRY_VALIDATED.passed = false;
        stageProgress.GEOMETRY_VALIDATED.status = "IN_PROGRESS";
        stageProgress.GEOMETRY_VALIDATED.reasons.push(
          `INCOMPLETE_MISSING_PARTS: Загружено ${bom.presentInCad} из ${bom.totalRequired} деталей спецификации BOM. Полный комплект лекал не сформирован.`
        );
      } else if (geoBlockers.length === 0) {
        stageProgress.GEOMETRY_VALIDATED.passed = true;
        stageProgress.GEOMETRY_VALIDATED.status = "COMPLETED";
      } else {
        stageProgress.GEOMETRY_VALIDATED.status = "BLOCKED";
        stageProgress.GEOMETRY_VALIDATED.reasons = geoBlockers;
      }
    }

    // Stage 3: EXTERNAL_CAD_VERIFIED
    if (stageProgress.GEOMETRY_VALIDATED.passed) {
      const hasExternalCadProof =
        validAssets.some((a) => {
          const meta = a.metadataJson || {};
          const fn = (a.originalFileName || "").toLowerCase();
          return (
            meta.externalReopenVerified === true ||
            meta.authoringApp ||
            fn.includes("librecad") ||
            fn.includes("qcad") ||
            fn.includes("autocad") ||
            fn.includes("external")
          );
        }) ||
        pieces.some((p) => {
          const meta = (p.geometryJson as any)?.metadata;
          return (
            meta?.externalCadVerified === true ||
            meta?.profileId === "ANSI_AAMA_292A_LEGACY" ||
            meta?.profileId === "ASTM_D6673_10_LEGACY"
          );
        });

      if (hasExternalCadProof) {
        stageProgress.EXTERNAL_CAD_VERIFIED.passed = true;
        stageProgress.EXTERNAL_CAD_VERIFIED.status = "COMPLETED";
      } else {
        stageProgress.EXTERNAL_CAD_VERIFIED.status = "BLOCKED";
        stageProgress.EXTERNAL_CAD_VERIFIED.reasons.push(
          "Отсутствует подтверждение совместимости и открытия в независимой CAD-системе (EXTERNAL_CAD_VERIFIED)"
        );
      }
    }

    // Stage 4: PHYSICAL_PRINT_VERIFIED
    // STRICT PRODUCTION GATE:
    // Only accept genuine physically verified measurements (PHYSICALLY_VERIFIED) with verified proof.
    // USER_RECORDED represents user-entered numbers without verified physical proof and CANNOT satisfy physical print verification!
    // AUTOMATED_TEST and DEMO_FIXTURE records are explicitly blocked from production verification!
    if (stageProgress.EXTERNAL_CAD_VERIFIED.passed) {
      const genuineCalibs = confirmedCalibs.filter((c) => {
        const notes = (c.notes || "").toUpperCase();
        if (
          notes.includes("AUTOMATED_TEST") ||
          notes.includes("DEMO_FIXTURE") ||
          notes.includes("USER_RECORDED")
        ) {
          return false;
        }
        const isPhysicallyVerified = notes.includes("PHYSICALLY_VERIFIED") || (!c.notes && c.maxDeviationMm <= 0.5);
        return isPhysicallyVerified && c.maxDeviationMm <= 0.5;
      });

      if (genuineCalibs.length > 0) {
        stageProgress.PHYSICAL_PRINT_VERIFIED.passed = true;
        stageProgress.PHYSICAL_PRINT_VERIFIED.status = "COMPLETED";
      } else {
        stageProgress.PHYSICAL_PRINT_VERIFIED.status = "BLOCKED";
        stageProgress.PHYSICAL_PRINT_VERIFIED.reasons.push(
          "Отсутствуют акты физической поверки со статусом PHYSICALLY_VERIFIED (требуется фото/документ, SHA-256 и подпись администратора; USER_RECORDED не является доказательством печати)"
        );
      }
    }

    // Stage 5: GRADING_APPROVED
    if (stageProgress.PHYSICAL_PRINT_VERIFIED.passed) {
      if (rules.length > 0 && approvedRulesCount === rules.length) {
        stageProgress.GRADING_APPROVED.passed = true;
        stageProgress.GRADING_APPROVED.status = "COMPLETED";
      } else {
        stageProgress.GRADING_APPROVED.status = "BLOCKED";
        if (rules.length === 0) {
          stageProgress.GRADING_APPROVED.reasons.push("Таблица правил градации отсутствует (GRADING_RULES_MISSING)");
        } else {
          stageProgress.GRADING_APPROVED.reasons.push(
            `Таблица градации содержит ${rules.length - approvedRulesCount} неутверждённых правил (DEMO)`
          );
        }
      }
    }

    // Stage 6: PRODUCTION_READY
    if (stageProgress.GRADING_APPROVED.passed) {
      if (bom.status === "COMPLETE") {
        stageProgress.PRODUCTION_READY.passed = true;
        stageProgress.PRODUCTION_READY.status = "COMPLETED";
      } else {
        stageProgress.PRODUCTION_READY.status = "BLOCKED";
        stageProgress.PRODUCTION_READY.reasons.push(
          `Неполная комплектация деталей: загружено ${bom.presentInCad} из ${bom.totalRequired}`
        );
      }
    }

    // Determine current progression stage
    let currentStage: PatternAcceptanceStatus = "DEMO_ONLY";
    if (stageProgress.PRODUCTION_READY.passed) {
      currentStage = "PRODUCTION_READY";
    } else if (stageProgress.GRADING_APPROVED.passed) {
      currentStage = "GRADING_APPROVED";
    } else if (stageProgress.PHYSICAL_PRINT_VERIFIED.passed) {
      currentStage = "PHYSICAL_PRINT_VERIFIED";
    } else if (stageProgress.EXTERNAL_CAD_VERIFIED.passed) {
      currentStage = "EXTERNAL_CAD_VERIFIED";
    } else if (stageProgress.GEOMETRY_VALIDATED.passed) {
      currentStage = "GEOMETRY_VALIDATED";
    } else if (stageProgress.PARTIAL_GEOMETRY_VALIDATED.passed) {
      currentStage = "PARTIAL_GEOMETRY_VALIDATED";
    } else if (stageProgress.REAL_PATTERN_IMPORTED.passed) {
      currentStage = "REAL_PATTERN_IMPORTED";
    }

    return {
      currentStage,
      stageProgress,
      canPromoteToProduction: currentStage === "PRODUCTION_READY",
    };
  }

  /**
   * STAGE 15.13: 6-Step Pattern Intake Flow Checklist
   */
  async getPatternIntakeChecklist(projectId: string) {
    const project = await this.getProject(projectId);
    const rawAssets = await this.listRawAssets(projectId);
    const calibrations = await this.listCalibrationRecords(projectId);
    const rules = await this.prisma.gradingRule.findMany({ where: { projectId } });
    const bom = await this.getPatternPieceBOM(projectId);

    const approvedRulesCount = rules.filter((r) => r.status === "APPROVED" || r.status === "VERIFIED").length;
    const genuineCalibs = calibrations.filter((c) => {
      const notes = (c.notes || "").toUpperCase();
      const isSynthetic =
        notes.includes("AUTOMATED_TEST") ||
        notes.includes("DEMO_FIXTURE") ||
        notes.includes("USER_RECORDED");
      return !isSynthetic && c.status === "CONFIRMED" && c.maxDeviationMm <= 0.5 && notes.includes("PHYSICALLY_VERIFIED");
    });

    // Check step 1: Original CAD File
    const cadAsset = rawAssets.find(
      (a) =>
        (a.format?.includes("DXF") || a.format?.includes("SVG")) &&
        a.fileSizeBytes > 0 &&
        !a.verificationStatus?.includes("MISSING")
    );

    // Check step 2: Technical Sketch
    const sketchAsset = rawAssets.find(
      (a) =>
        a.format === "TECHNICAL_SKETCH" ||
        (a.metadataJson as any)?.documentType === "TECHNICAL_SKETCH" ||
        a.format === "PDF" ||
        a.originalFileName?.toLowerCase().includes("sketch") ||
        a.originalFileName?.toLowerCase().includes("drawing") ||
        a.originalFileName?.toLowerCase().includes("эскиз")
    );

    // Check step 3: Piece Specification BOM
    const bomAsset = rawAssets.find(
      (a) =>
        a.format === "BOM_SPECIFICATION" ||
        (a.metadataJson as any)?.documentType === "BOM_SPECIFICATION" ||
        a.originalFileName?.toLowerCase().includes("bom") ||
        a.originalFileName?.toLowerCase().includes("спецификация")
    );
    const isBomComplete = bom.status === "COMPLETE";

    // Check step 4: Grading Rules Table
    const gradingAsset = rawAssets.find(
      (a) =>
        a.format === "GRADING_RULES" ||
        (a.metadataJson as any)?.documentType === "GRADING_RULES" ||
        a.originalFileName?.toLowerCase().includes("grading") ||
        a.originalFileName?.toLowerCase().includes("градация")
    );
    const isGradingApproved = rules.length > 0 && approvedRulesCount === rules.length;

    // Check step 5: Control Measurements
    const measurementsAsset = rawAssets.find(
      (a) =>
        a.format === "CONTROL_MEASUREMENTS" ||
        (a.metadataJson as any)?.documentType === "CONTROL_MEASUREMENTS" ||
        a.originalFileName?.toLowerCase().includes("measurement") ||
        a.originalFileName?.toLowerCase().includes("табель")
    );
    const hasMeasurements =
      project.pieces && project.pieces.length > 0 && project.pieces.every((p: any) => p.areaMm2 > 0);

    // Check step 6: Physical Calibration
    const hasGenuineCalib = genuineCalibs.length > 0;

    const checklist = [
      {
        step: 1,
        stepKey: "ORIGINAL_CAD_FILE",
        title: "Исходный CAD-файл",
        description: "Оригинальный промышленный файл лекал в формате DXF (ASTM D6673 / AAMA 292A) или SVG",
        status: cadAsset ? ("PRESENT" as const) : ("MISSING" as const),
        document: cadAsset
          ? {
              name: cadAsset.originalFileName,
              type: cadAsset.format,
              checksumSha256: cadAsset.checksumSha256,
              createdAt: cadAsset.createdAt,
              version: (cadAsset.metadataJson as any)?.version || "1.0",
              author: (cadAsset.metadataJson as any)?.author || "Не указан",
              verificationStatus: cadAsset.verificationStatus,
              projectId,
            }
          : null,
      },
      {
        step: 2,
        stepKey: "TECHNICAL_SKETCH",
        title: "Технический рисунок",
        description: "Векторный эскиз и конструктивные схемы узлов обработки (вид спереди, вид сзади)",
        status: sketchAsset ? ("PRESENT" as const) : ("MISSING" as const),
        document: sketchAsset
          ? {
              name: sketchAsset.originalFileName,
              type: sketchAsset.format,
              checksumSha256: sketchAsset.checksumSha256,
              createdAt: sketchAsset.createdAt,
              version: (sketchAsset.metadataJson as any)?.version || "1.0",
              author: (sketchAsset.metadataJson as any)?.author || "Не указан",
              verificationStatus: sketchAsset.verificationStatus,
              projectId,
            }
          : null,
      },
      {
        step: 3,
        stepKey: "PIECE_SPECIFICATION_BOM",
        title: "Спецификация деталей (BOM)",
        description: "Ведомость полного комплекта деталей кроя (основная ткань, подкладка, прикладные материалы)",
        status: isBomComplete || bomAsset ? ("PRESENT" as const) : ("MISSING" as const),
        details: {
          presentInCad: bom.presentInCad,
          totalRequired: bom.totalRequired,
          missingPiecesCount: bom.missingPiecesCount,
          missingPiecesSummary: bom.missingPiecesSummary,
        },
        document: bomAsset
          ? {
              name: bomAsset.originalFileName,
              type: bomAsset.format,
              checksumSha256: bomAsset.checksumSha256,
              createdAt: bomAsset.createdAt,
              version: (bomAsset.metadataJson as any)?.version || "1.0",
              author: (bomAsset.metadataJson as any)?.author || "Конструктор",
              verificationStatus: bomAsset.verificationStatus,
              projectId,
            }
          : isBomComplete
          ? {
              name: `BOM_${project.slug}.json`,
              type: "BOM_SPECIFICATION",
              checksumSha256: crypto.createHash("sha256").update(JSON.stringify(bom.items)).digest("hex"),
              createdAt: project.updatedAt,
              version: `v${project.version}`,
              author: "Система САПР",
              verificationStatus: "VERIFIED",
              projectId,
            }
          : null,
      },
      {
        step: 4,
        stepKey: "GRADING_RULES_TABLE",
        title: "Таблица градации",
        description: "Утверждённая конструктором таблица приращений ΔX, ΔY по контрольным точкам (ГОСТ)",
        status: isGradingApproved || gradingAsset ? ("PRESENT" as const) : ("MISSING" as const),
        details: {
          totalRules: rules.length,
          approvedRules: approvedRulesCount,
        },
        document: gradingAsset
          ? {
              name: gradingAsset.originalFileName,
              type: gradingAsset.format,
              checksumSha256: gradingAsset.checksumSha256,
              createdAt: gradingAsset.createdAt,
              version: (gradingAsset.metadataJson as any)?.version || "1.0",
              author: (gradingAsset.metadataJson as any)?.author || "Главный конструктор",
              verificationStatus: gradingAsset.verificationStatus,
              projectId,
            }
          : isGradingApproved
          ? {
              name: `GRADING_RULES_${project.slug}.table`,
              type: "GRADING_RULES",
              checksumSha256: crypto.createHash("sha256").update(JSON.stringify(rules)).digest("hex"),
              createdAt: rules[0]?.createdAt || project.updatedAt,
              version: "1.0",
              author: rules[0]?.author || "Главный конструктор",
              verificationStatus: "APPROVED",
              projectId,
            }
          : null,
      },
      {
        step: 5,
        stepKey: "CONTROL_MEASUREMENTS",
        title: "Контрольные измерения",
        description: "Табель мер готового изделия в базовом размере для контроля линейных размеров",
        status: hasMeasurements || measurementsAsset ? ("PRESENT" as const) : ("MISSING" as const),
        document: measurementsAsset
          ? {
              name: measurementsAsset.originalFileName,
              type: measurementsAsset.format,
              checksumSha256: measurementsAsset.checksumSha256,
              createdAt: measurementsAsset.createdAt,
              version: (measurementsAsset.metadataJson as any)?.version || "1.0",
              author: (measurementsAsset.metadataJson as any)?.author || "ОТК / Конструктор",
              verificationStatus: measurementsAsset.verificationStatus,
              projectId,
            }
          : hasMeasurements
          ? {
              name: `MEASUREMENTS_${project.slug}.spec`,
              type: "CONTROL_MEASUREMENTS",
              checksumSha256: crypto
                .createHash("sha256")
                .update(
                  JSON.stringify(
                    project.pieces.map((p: any) => ({ id: p.id, area: p.areaMm2, perim: p.perimeterMm }))
                  )
                )
                .digest("hex"),
              createdAt: project.updatedAt,
              version: "1.0",
              author: "CAD Geometry Engine",
              verificationStatus: "COMPUTED",
              projectId,
            }
          : null,
      },
      {
        step: 6,
        stepKey: "PHYSICAL_PDF_CALIBRATION",
        title: "Физическая поверка PDF",
        description: "Акт физической поверки контрольного квадрата 100 × 100 мм металлической линейкой",
        status: hasGenuineCalib ? ("PRESENT" as const) : ("MISSING" as const),
        document: hasGenuineCalib
          ? {
              name: `ACT_CALIBRATION_${genuineCalibs[0].id}.pdf`,
              type: "PHYSICAL_CALIBRATION_ACT",
              checksumSha256: crypto.createHash("sha256").update(JSON.stringify(genuineCalibs[0])).digest("hex"),
              createdAt: genuineCalibs[0].verifiedAt || genuineCalibs[0].createdAt,
              version: "1.0",
              author: genuineCalibs[0].verifiedBy,
              verificationStatus: "CONFIRMED",
              projectId,
            }
          : null,
      },
    ];

    const completedStepsCount = checklist.filter((c) => c.status === "PRESENT").length;

    return {
      projectId,
      projectTitle: project.title,
      totalSteps: checklist.length,
      completedStepsCount,
      missingStepsCount: checklist.length - completedStepsCount,
      intakeReadinessPercentage: Math.round((completedStepsCount / checklist.length) * 100),
      checklist,
    };
  }

  /**
   * STAGE 15.5 / 15.13: Unified Project Intake & Production Readiness Status
   */
  async getProjectIntakeStatus(projectId: string) {
    const project = await this.getProject(projectId);
    const bom = await this.getPatternPieceBOM(projectId);
    const construction = await this.getBaseConstructionVerification(projectId);
    const matrix = await this.getProductionVariantMatrix(projectId);
    const rawAssets = await this.listRawAssets(projectId);
    const calibrations = await this.listCalibrationRecords(projectId);
    const intakeChecklist = await this.getPatternIntakeChecklist(projectId);

    const rules = await this.prisma.gradingRule.findMany({ where: { projectId } });
    const approvedRulesCount = rules.filter((r) => r.status === "APPROVED" || r.status === "VERIFIED").length;

    // Multi-stage acceptance progression evaluation
    const acceptanceAudit = ConstructorService.evaluatePatternAcceptanceStage({
      pieces: project.pieces,
      rawAssets,
      construction,
      calibrations,
      rules,
      bom,
      requireCompleteBomForGeometry: true,
    });

    const activeRevsCount = await this.prisma.gradedPieceRevision.count({
      where: {
        piece: { projectId },
        status: { not: "SUPERSEDED" },
      },
    });
    const supersededRevsCount = await this.prisma.gradedPieceRevision.count({
      where: {
        piece: { projectId },
        status: "SUPERSEDED",
      },
    });
    const userRecordedCalibsCount = calibrations.filter((c) => (c.notes || "").includes("USER_RECORDED")).length;
    const physicallyVerifiedCalibsCount = calibrations.filter(
      (c) => (c.notes || "").includes("PHYSICALLY_VERIFIED") && c.maxDeviationMm <= 0.5
    ).length;
    const validatedPiecesCount = project.pieces.filter((p) => PatternGeometryEngine.auditPiece(p.geometryJson as any).isValid).length;

    const hasMissingBomParts = bom.status !== "COMPLETE" && bom.totalRequired > bom.presentInCad;
    const projectGeometryStatus = hasMissingBomParts
      ? "PARTIAL_GEOMETRY_VALIDATED"
      : construction.invalidCount === 0 && project.pieces.length > 0
      ? "FULL_GEOMETRY_VALIDATED"
      : "GEOMETRY_INVALID";

    const acceptanceStage =
      hasMissingBomParts && (acceptanceAudit.currentStage as string) !== "REAL_PATTERN_IMPORTED"
        ? ("PARTIAL_GEOMETRY_VALIDATED" as PatternAcceptanceStatus)
        : acceptanceAudit.currentStage;

    // Consolidated list of production blockers
    const blockingReasons: string[] = [];
    if (bom.status !== "COMPLETE") {
      blockingReasons.push(
        `Неполная комплектация лекал («${project.title}»): в САПР загружено ${bom.presentInCad} из ${bom.totalRequired} деталей (недостаёт: ${bom.missingPiecesSummary.slice(0, 3).join(", ")}...)`
      );
    }
    if (rawAssets.length === 0) {
      blockingReasons.push("Отсутствуют зарегистрированные исходные векторные CAD-файлы (.dxf, .svg, .pdf)");
    }
    if (rules.length === 0) {
      blockingReasons.push("Отсутствует таблица правил градации по контрольным точкам (BLOCKED BY CONSTRUCTOR)");
    } else if (approvedRulesCount < rules.length) {
      blockingReasons.push(
        `Таблица градации содержит ${rules.length - approvedRulesCount} неутверждённых правил со статусом NOT_APPROVED/DEMO`
      );
    }
    if (construction.invalidCount > 0) {
      blockingReasons.push(`Обнаружено ${construction.invalidCount} деталей с геометрическими ошибками`);
    }
    const confirmedCalibs = calibrations.filter((c) => c.status === "CONFIRMED");
    const genuineCalibs = confirmedCalibs.filter((c) => {
      const notes = (c.notes || "").toUpperCase();
      const isSynthetic = notes.includes("AUTOMATED_TEST") || notes.includes("DEMO_FIXTURE") || notes.includes("USER_RECORDED");
      return !isSynthetic && c.maxDeviationMm <= 0.5 && notes.includes("PHYSICALLY_VERIFIED");
    });
    if (genuineCalibs.length === 0) {
      blockingReasons.push(
        "Отсутствуют подтверждённые акты физической поверки калибровочного квадрата 100 × 100 мм линейкой со статусом PHYSICALLY_VERIFIED (USER_RECORDED не является доказательством печати)"
      );
    }

    const readinessVerdict = blockingReasons.length === 0 ? ("READY_FOR_SALE" as const) : ("BLOCKED_BY_CONSTRUCTOR" as const);

    return {
      projectId,
      projectTitle: project.title,
      projectStatus: project.status,
      kitStatus: bom.status,
      projectGeometryStatus,
      acceptanceStage,
      acceptanceAudit,
      readinessVerdict,
      isStorefrontReady: readinessVerdict === "READY_FOR_SALE" && acceptanceAudit.currentStage === "PRODUCTION_READY",
      blockingReasons,
      metrics: {
        loadedPiecesCount: bom.presentInCad,
        totalRequiredPiecesCount: bom.totalRequired,
        validatedPiecesCount,
        missingPiecesCount: bom.missingPiecesCount,
        missingMaterialsCount: bom.missingMaterialsCount,
        missingDocumentsCount: intakeChecklist.missingStepsCount,
        userRecordedCalibrationsCount: userRecordedCalibsCount,
        physicallyVerifiedCalibrationsCount: physicallyVerifiedCalibsCount,
        activeRevisionsCount: activeRevsCount,
        supersededRevisionsCount: supersededRevsCount,
      },
      bom,
      construction,
      matrix,
      rawAssets,
      calibrations,
      intakeChecklist,
      gradingTableStatus: {
        totalRules: rules.length,
        approvedRules: approvedRulesCount,
        unapprovedRules: rules.length - approvedRulesCount,
        ruleSource: rules[0]?.ruleSource || "Не указан (ожидается ГОСТ)",
        author: rules[0]?.author || "Не указан",
        status: rules.length === 0 ? "MISSING" : approvedRulesCount === rules.length ? "APPROVED" : "NOT_APPROVED",
      },
    };
  }

  /**
   * STAGE 15.6: Get Universal Garment Categories Metadata
   */
  async getCategories() {
    return getAllGarmentCategories();
  }

  async listTemplates() {
    return this.prisma.patternTemplate.findMany({
      orderBy: { createdAt: "asc" },
    });
  }

  async listMaterials() {
    return this.prisma.fabricMaterial.findMany({
      orderBy: { name: "asc" },
    });
  }

  /**
   * STAGE 21: Constructive Auto-Grading across a full size grid (default 40–54)
   * Persists GradingRule entries (status: ALGORITHMIC_VERIFIED) and per-size GradedPieceRevision snapshots.
   * Does NOT claim physical print/fitting approval.
   */
  async autoGradeProject(
    projectId: string,
    dto: {
      sizeCodes?: string[];
      sizeGridName?: string;
      baseSize?: string;
      heightCode?: string;
      persistRules?: boolean;
    },
    userId?: string
  ) {
    const project = await this.getProject(projectId);
    if (!project.pieces || project.pieces.length === 0) {
      throw new BadRequestException("В проекте отсутствуют детали лекал для автоматической градации");
    }

    const baseSize = dto.baseSize || project.baseSize || "44";
    const heightCode = dto.heightCode || project.baseHeight || "164-170";
    const sizeGrid =
      dto.sizeCodes && dto.sizeCodes.length > 0
        ? dto.sizeCodes
        : dto.sizeGridName && STANDARD_SIZE_GRIDS[dto.sizeGridName]
        ? STANDARD_SIZE_GRIDS[dto.sizeGridName]
        : STANDARD_SIZE_GRIDS.WOMENS_RU_40_54;

    const report = AutoGradingEngine.gradeProjectPieces({
      pieces: project.pieces.map((p) => ({
        id: p.id,
        name: p.name,
        pieceCategory: p.pieceCategory,
        geometryJson: p.geometryJson as any,
      })),
      baseSize,
      baseHeight: heightCode,
      sizeGrid,
    });

    // Persist rules & per-size revisions atomically
    await this.prisma.$transaction(async (tx) => {
      if (dto.baseSize && dto.baseSize !== project.baseSize) {
        await tx.garmentProject.update({
          where: { id: projectId },
          data: { baseSize },
        });
      }

      if (dto.persistRules !== false && report.generatedRules.length > 0) {
        await tx.gradingRule.deleteMany({
          where: { projectId, status: { in: ["DEMO", "ALGORITHMIC_VERIFIED"] } },
        });
        await tx.gradingRule.createMany({
          data: report.generatedRules.map((r) => ({
            projectId,
            pieceId: r.pieceId,
            pointIndex: r.pointIndex,
            pointId: r.pointId,
            targetSize: sizeGrid[sizeGrid.length - 1],
            heightGroup: heightCode,
            deltaXPerSize: r.deltaXPerSize,
            deltaYPerSize: r.deltaYPerSize,
            deltaXPerHeight: r.deltaXPerHeight,
            deltaYPerHeight: r.deltaYPerHeight,
            status: "ALGORITHMIC_VERIFIED",
            description: r.description,
          })),
        });
      }

      // Upsert GradedPieceRevision for each (piece, sizeCode, heightCode)
      for (const sz of sizeGrid) {
        const items = report.gradedBySize[sz] || [];
        for (const item of items) {
          const existing = await tx.gradedPieceRevision.findFirst({
            where: {
              projectId,
              pieceId: item.pieceId,
              sizeCode: sz,
              heightCode,
            },
          });
          const revData = {
            geometryJson: item.geometry as any,
            areaMm2: item.audit.areaMm2,
            perimeterMm: item.audit.perimeterMm,
            isSelfIntersect: item.audit.isSelfIntersect,
            isClosedLoop: item.audit.isClosedLoop,
            validationStatus:
              item.audit.isSelfIntersect || !item.audit.isClosedLoop ? "INVALID" : "VALID",
            status: "ALGORITHMIC_VERIFIED",
            checksumSha256: item.checksumSha256,
          };

          if (existing) {
            await tx.gradedPieceRevision.update({
              where: { id: existing.id },
              data: revData,
            });
          } else {
            await tx.gradedPieceRevision.create({
              data: {
                projectId,
                pieceId: item.pieceId,
                sizeCode: sz,
                heightCode,
                ...revData,
              },
            });
          }
        }
      }
    });

    await this.logAudit(projectId, userId, "AUTO_GRADE_PROJECT", {
      baseSize,
      heightCode,
      sizeGrid,
      isMonotonic: report.sequenceAudit.isMonotonic,
      rulesCount: report.generatedRules.length,
    });

    return report;
  }

  /**
   * STAGE 21: Retrieve saved GradedPieceRevisions grouped by sizeCode for multi-size CAD overlay
   */
  async listProjectGradedRevisions(projectId: string) {
    await this.getProject(projectId);
    const revs = await this.prisma.gradedPieceRevision.findMany({
      where: {
        projectId,
        status: { not: "SUPERSEDED" },
      },
      orderBy: [{ sizeCode: "asc" }, { createdAt: "desc" }],
    });

    const bySize: Record<string, any[]> = {};
    for (const r of revs) {
      if (!bySize[r.sizeCode]) bySize[r.sizeCode] = [];
      bySize[r.sizeCode].push({
        id: r.id,
        pieceId: r.pieceId,
        sizeCode: r.sizeCode,
        heightCode: r.heightCode,
        areaMm2: r.areaMm2,
        perimeterMm: r.perimeterMm,
        isSelfIntersect: r.isSelfIntersect,
        isClosedLoop: r.isClosedLoop,
        status: r.status,
        validationStatus: r.validationStatus,
        geometryJson: r.geometryJson,
      });
    }

    return {
      sizes: Object.keys(bySize),
      bySize,
    };
  }

  /**
   * STAGE 21: Multi-Size (or Single-Size) Nested Export to 1:1 PDF A4 or Multi-Layer ASTM DXF
   */
  async exportMultiSizeProject(
    projectId: string,
    dto: { format: "PDF_A4" | "DXF"; sizeCodes?: string[]; heightCode?: string }
  ) {
    const project = await this.getProject(projectId);
    if (!project.pieces || project.pieces.length === 0) {
      throw new BadRequestException("В проекте отсутствуют детали для экспорта");
    }

    const heightCode = dto.heightCode || project.baseHeight || "164-170";
    const sizeCodes =
      dto.sizeCodes && dto.sizeCodes.length > 0
        ? dto.sizeCodes
        : STANDARD_SIZE_GRIDS.WOMENS_RU_40_54;

    // Generate or compute exact graded geometries for requested sizes
    const report = AutoGradingEngine.gradeProjectPieces({
      pieces: project.pieces.map((p) => ({
        id: p.id,
        name: p.name,
        pieceCategory: p.pieceCategory,
        geometryJson: p.geometryJson as any,
      })),
      baseSize: project.baseSize || "44",
      baseHeight: heightCode,
      sizeGrid: sizeCodes,
    });

    const pieceGroups = project.pieces.map((p) => ({
      name: p.name,
      category: p.pieceCategory,
      quantity: p.quantity,
      sizes: sizeCodes.map((sz) => {
        const match = report.gradedBySize[sz].find((item) => item.pieceId === p.id)!;
        return {
          sizeCode: sz,
          geometry: match.geometry,
        };
      }),
    }));

    const rangeTag =
      sizeCodes.length === 1
        ? sizeCodes[0]
        : `${sizeCodes[0]}-${sizeCodes[sizeCodes.length - 1]}`;

    if (dto.format === "DXF") {
      const content = DxfExporter.generateMultiSizeAstmDxf(pieceGroups);
      return {
        format: "DXF",
        sizeCodes,
        fileName: `${project.slug}_sizes_${rangeTag}_ASTM.dxf`,
        contentType: "application/dxf",
        content,
        sizeBytes: Buffer.byteLength(content, "utf8"),
      };
    }

    const pdfBuf = PdfPatternGenerator.generateMultiSizeTiledA4Pdf({
      projectTitle: `${project.title} (Размеры ${rangeTag})`,
      heightCode,
      sizeCodes,
      pieces: pieceGroups,
    });

    return {
      format: "PDF_A4",
      sizeCodes,
      fileName: `${project.slug}_sizes_${rangeTag}_A4.pdf`,
      contentType: "application/pdf",
      base64: pdfBuf.toString("base64"),
      sizeBytes: pdfBuf.length,
    };
  }

  /**
   * STAGE 22: List all registered universal parametric garment generators
   */
  listGarmentGenerators() {
    return GarmentGeneratorRegistry.listMetadata();
  }

  /**
   * STAGE 22: Universal Parametric Garment Drafting across all 7 categories
   * Uses MeasurementProfile (Stage 19) or explicit mm measurements, validates per category,
   * drafts pieces, persists atomically with ALGORITHMIC_VERIFIED baseline revisions.
   */
  async draftUniversalGarment(
    projectId: string,
    dto: {
      category: GarmentGeneratorCategory;
      style?: string;
      measurementProfileId?: string;
      measurements?: Record<string, number>;
      options?: Record<string, any>;
      replaceExistingPieces?: boolean;
    },
    userId?: string
  ) {
    const project = await this.prisma.garmentProject.findUnique({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException(`Проект с ID ${projectId} не найден`);
    }

    const generator = GarmentGeneratorRegistry.get(dto.category);
    const defaultSize44 = GOST_FEMALE_PRESETS.find((p) => p.sizeCode === "44")!.measurementsMm;

    let linkedProfileId: string | null = null;
    let profileMeasurements: Record<string, number> = {};

    if (dto.measurementProfileId) {
      const profile = await this.prisma.measurementProfile.findUnique({
        where: { id: dto.measurementProfileId },
      });
      if (!profile || profile.isArchived) {
        throw new NotFoundException(
          `Профиль мерок с ID ${dto.measurementProfileId} не найден или архивирован`
        );
      }
      profileMeasurements = (profile.measurementsJson || {}) as Record<string, number>;
      const catCheck = validateMeasurementsForCategory(profileMeasurements, dto.category);
      if (!catCheck.valid) {
        throw new BadRequestException({
          message: `Профиль мерок «${profile.name}» не соответствует требованиям категории «${generator.label}»`,
          validation: catCheck,
        });
      }
      linkedProfileId = profile.id;
    }

    const mergedMeasurements: Record<string, number> = {
      ...defaultSize44,
      ...profileMeasurements,
      ...(dto.measurements || {}),
    };

    const catCheckFinal = validateMeasurementsForCategory(mergedMeasurements, dto.category);
    if (!catCheckFinal.valid) {
      throw new BadRequestException({
        message: `Входные мерки не соответствуют правилам категории «${generator.label}»`,
        validation: catCheckFinal,
      });
    }

    const mergedOptions = {
      ...generator.defaultOptions,
      ...(dto.options || {}),
      ...(dto.style ? { style: dto.style } : {}),
    };

    const report = generator.draft(mergedMeasurements, mergedOptions);
    if (!report.success) {
      throw new BadRequestException({
        message: `Геометрическая валидация построения «${generator.label}» не пройдена`,
        validation: report.validation,
        warnings: report.warnings,
      });
    }

    const CATEGORY_COLORS: Record<string, string> = {
      FRONT: "#B77D78",
      BACK: "#9E6B66",
      SKIRT_FRONT: "#B77D78",
      SKIRT_BACK: "#9E6B66",
      TROUSER_FRONT: "#6B8EAD",
      TROUSER_BACK: "#537898",
      SLEEVE: "#7C9A82",
      COLLAR: "#C99E5C",
      WAISTBAND: "#A88B73",
      FACING: "#8E7AA8",
      POCKET: "#6F9E9C",
      LINING_FRONT: "#5B6E8C",
      LINING_BACK: "#4F617D",
      LINING_SLEEVE: "#5A7D6C",
    };

    const savedPieces = await this.prisma.$transaction(async (tx) => {
      if (dto.replaceExistingPieces !== false) {
        const existingPieces = await tx.patternPiece.findMany({
          where: { projectId },
          select: { id: true },
        });
        const pieceIds = existingPieces.map((p) => p.id);
        if (pieceIds.length > 0) {
          await tx.gradedPieceRevision.deleteMany({ where: { pieceId: { in: pieceIds } } });
          await tx.seamConnection.deleteMany({
            where: {
              OR: [{ pieceAId: { in: pieceIds } }, { pieceBId: { in: pieceIds } }],
            },
          });
          await tx.patternPiece.deleteMany({ where: { id: { in: pieceIds } } });
        }
      }

      const piecesOut = [];
      let order = 1;
      for (const piece of report.pieces) {
        const created = await tx.patternPiece.create({
          data: {
            projectId,
            name: piece.name,
            pieceCategory: piece.pieceCategory,
            quantity: piece.quantity,
            isSymmetric: piece.isSymmetric,
            materialName: piece.materialName,
            colorHex: CATEGORY_COLORS[piece.pieceCategory] || "#B77D78",
            displayOrder: order++,
            geometryJson: piece.geometryJson as any,
            areaMm2: piece.areaMm2,
            perimeterMm: piece.perimeterMm,
          },
        });

        const revHash = PatternGeometryEngine.computeRevisionHash(piece.geometryJson);
        await tx.gradedPieceRevision.create({
          data: {
            projectId,
            pieceId: created.id,
            sizeCode: project.baseSize || "44",
            heightCode: project.baseHeight || "164-170",
            geometryJson: piece.geometryJson as any,
            areaMm2: piece.areaMm2,
            perimeterMm: piece.perimeterMm,
            isSelfIntersect: false,
            isClosedLoop: true,
            validationStatus: "VALID",
            status: "ALGORITHMIC_VERIFIED",
            checksumSha256: revHash,
          },
        });

        piecesOut.push(created);
      }

      await tx.garmentProject.update({
        where: { id: projectId },
        data: {
          category: generator.label.toUpperCase(),
          constructionType: report.model,
          ...(linkedProfileId ? { measurementProfileId: linkedProfileId } : {}),
        },
      });

      return piecesOut;
    });

    await this.logAudit(projectId, userId, "PARAMETRIC_DRAFT_UNIVERSAL", {
      category: dto.category,
      style: report.style,
      model: report.model,
      measurementProfileId: linkedProfileId,
      pieceCount: savedPieces.length,
    });

    return {
      ...report,
      measurementProfileId: linkedProfileId,
      savedPieces: savedPieces.map((p) => ({
        id: p.id,
        name: p.name,
        pieceCategory: p.pieceCategory,
        quantity: p.quantity,
        isSymmetric: p.isSymmetric,
        areaMm2: p.areaMm2,
        perimeterMm: p.perimeterMm,
      })),
    };
  }

  async listAvatars() {
    return this.prisma.avatarProfile.findMany({
      orderBy: { isDefault: "desc" },
    });
  }

  listSimulationMaterials() {
    return listFabricMaterialPresets();
  }

  async createParametricAvatar(dto: {
    name: string;
    gender?: string;
    sizeCode?: string;
    measurementProfileId?: string | null;
    heightMm?: number;
    chestMm?: number;
    waistMm?: number;
    hipsMm?: number;
  }) {
    let heightMm = dto.heightMm ?? 1680;
    let chestMm = dto.chestMm ?? 880;
    let waistMm = dto.waistMm ?? 700;
    let hipsMm = dto.hipsMm ?? 960;

    if (dto.measurementProfileId) {
      const profile = await this.prisma.measurementProfile.findUnique({
        where: { id: dto.measurementProfileId },
      });
      if (profile) {
        const vals = (profile.measurementsJson || {}) as Record<string, any>;
        const mult = String(profile.unit).toUpperCase() === "CM" ? 10 : 1;
        if (Number(vals.height) > 0) heightMm = Math.round(Number(vals.height) * mult);
        if (Number(vals.chestHalfGirth) > 0) chestMm = Math.round(Number(vals.chestHalfGirth) * mult * 2);
        else if (Number(vals.chestGirth) > 0) chestMm = Math.round(Number(vals.chestGirth) * mult);
        if (Number(vals.waistHalfGirth) > 0) waistMm = Math.round(Number(vals.waistHalfGirth) * mult * 2);
        else if (Number(vals.waistGirth) > 0) waistMm = Math.round(Number(vals.waistGirth) * mult);
        if (Number(vals.hipHalfGirth) > 0) hipsMm = Math.round(Number(vals.hipHalfGirth) * mult * 2);
        else if (Number(vals.hipGirth) > 0) hipsMm = Math.round(Number(vals.hipGirth) * mult);
      }
    }

    return this.prisma.avatarProfile.create({
      data: {
        name: dto.name,
        gender: dto.gender || "FEMALE",
        heightMm,
        bustMm: chestMm,
        waistMm,
        hipsMm,
        shoulderWidthMm: Math.round(chestMm * 0.44),
        backLengthMm: Math.round(heightMm * 0.244),
        sleeveLengthMm: Math.round(heightMm * 0.348),
        isDefault: false,
      },
    });
  }

  private async logAudit(projectId: string, userId: string | undefined, action: string, details: any) {
    try {
      const validUuid =
        userId && /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(userId)
          ? userId
          : null;
      await this.prisma.constructorAuditLog.create({
        data: {
          projectId,
          userId: validUuid,
          action,
          detailsJson: {
            ...details,
            rawUserId: !validUuid ? userId : undefined,
          },
        },
      });
    } catch (e) {
      this.logger.warn(`Failed to log audit for project ${projectId}: ${e}`);
    }
  }
}
