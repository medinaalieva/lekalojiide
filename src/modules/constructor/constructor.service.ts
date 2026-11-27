import { Injectable, Logger, NotFoundException, BadRequestException, Optional } from "@nestjs/common";
import * as crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaService } from "../../lib/prisma.service";
import { prisma as defaultPrisma } from "../../lib/prisma";
import { PatternGeometryEngine } from "./geometry/pattern-geometry.engine";
import { DxfExporter } from "./exporters/dxf-exporter";
import { PdfPatternGenerator } from "./exporters/pdf-pattern-generator";
import { GlbGarmentExporter } from "./exporters/glb-garment-exporter";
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
      status: "COMPLETED" | "IN_PROGRESS" | "BLOCKED" | "NOT_STARTED";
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
   * Update Pattern Piece
   */
  async updatePiece(pieceId: string, dto: any, userId?: string) {
    const piece = await this.prisma.patternPiece.findUnique({ where: { id: pieceId } });
    if (!piece) throw new NotFoundException("Деталь не найдена");

    let area = piece.areaMm2;
    let perim = piece.perimeterMm;
    let geom = dto.geometryJson || piece.geometryJson;

    if (dto.geometryJson?.points) {
      const pts = dto.geometryJson.points;
      area = PatternGeometryEngine.computeAreaMm2(pts);
      perim = PatternGeometryEngine.computePerimeterMm(pts);
      const seamPts = PatternGeometryEngine.computeSeamAllowance(
        pts,
        dto.geometryJson.seamAllowanceMm || 10
      );
      geom = {
        ...dto.geometryJson,
        seamPoints: seamPts,
      };

      // STAGE 15.12: Strict Geometric Invalidation
      // Any mutation of base piece points/geometry obsoletes all prior graded revisions
      // and revokes previous APPROVAL status of the project, requiring fresh acceptance.
      await this.prisma.gradedPieceRevision.deleteMany({
        where: { pieceId },
      });

      const currentProj = await this.prisma.garmentProject.findUnique({
        where: { id: piece.projectId },
        select: { status: true },
      });
      if (currentProj?.status === "APPROVED") {
        await this.prisma.garmentProject.update({
          where: { id: piece.projectId },
          data: {
            status: "IN_PROGRESS",
            version: { increment: 1 },
          },
        });
      }
    }

    const updated = await this.prisma.patternPiece.update({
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

    await this.logAudit(piece.projectId, userId, "UPDATE_PIECE", { pieceId, name: updated.name });
    return updated;
  }

  /**
   * Delete Piece
   */
  async deletePiece(pieceId: string, userId?: string) {
    const piece = await this.prisma.patternPiece.findUnique({ where: { id: pieceId } });
    if (!piece) throw new NotFoundException("Деталь не найдена");

    // STAGE 15.12: Invalidate cascaded revisions, rules and approved status
    await this.prisma.gradedPieceRevision.deleteMany({ where: { pieceId } });
    await this.prisma.gradingRule.deleteMany({ where: { pieceId } });
    await this.prisma.seamConnection.deleteMany({
      where: { OR: [{ pieceAId: pieceId }, { pieceBId: pieceId }] },
    });

    const currentProj = await this.prisma.garmentProject.findUnique({
      where: { id: piece.projectId },
      select: { status: true },
    });
    if (currentProj?.status === "APPROVED") {
      await this.prisma.garmentProject.update({
        where: { id: piece.projectId },
        data: {
          status: "IN_PROGRESS",
          version: { increment: 1 },
        },
      });
    }

    await this.prisma.patternPiece.delete({ where: { id: pieceId } });
    await this.logAudit(piece.projectId, userId, "DELETE_PIECE", { pieceId });
    return { success: true };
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
   * Run 3D Cloth Simulation (Job Initiation)
   */
  async runSimulation(projectId: string, dto: any) {
    const project = await this.getProject(projectId);
    if (!project.pieces || project.pieces.length === 0) {
      throw new BadRequestException("В проекте нет деталей лекал для симуляции");
    }

    const engineType = dto.enginePreference || "DEMO_HEURISTIC";

    const simRun = await this.prisma.simulationRun.create({
      data: {
        projectId,
        status: "RUNNING",
        progress: 10,
        engineType,
        isRealPhysics: false, // Explicitly marked as demo heuristic
        settingsJson: {
          ...dto,
          disclaimer: "DEMO: Эвристическое пространственное позиционирование полотен. Численный физический solver ткани не подключён.",
        },
      },
    });

    // Prepare 3D garment mesh from pieces
    const vertices: any[] = [];
    const indices: number[] = [];
    let vertOffset = 0;

    for (let pIdx = 0; pIdx < project.pieces.length; pIdx++) {
      const piece = project.pieces[pIdx];
      const pts = (piece.geometryJson as any)?.points || [];
      if (pts.length < 3) continue;

      // Position in 3D: Front vs Back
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

      // Simple fan triangulation for preview
      for (let i = 1; i < pts.length - 1; i++) {
        if (isBack) {
          indices.push(vertOffset, vertOffset + i + 1, vertOffset + i);
        } else {
          indices.push(vertOffset, vertOffset + i, vertOffset + i + 1);
        }
      }
      vertOffset += pts.length;
    }

    // Generate GLB buffer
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
        fitStatus: "DEMO_OPTIMAL",
        completedAt: new Date(),
      },
    });

    return {
      ...completed,
      statusNote: "DEMO: Эвристическое пространственное позиционирование полотен. Численный физический solver ткани не подключён.",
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
    const targetSize = dto.sizeCode || project.baseSize;
    const targetHeight = dto.heightCode || project.baseHeight;

    const isBase = targetSize === project.baseSize && targetHeight === project.baseHeight;

    // Strict Production Export Gatekeeper:
    // Any export is production by default unless allowDemoExport is explicitly true
    const isProduction = dto.isProductionExport !== false && dto.allowDemoExport !== true;

    if (isProduction) {
      const blockingReasons: string[] = [];

      // Condition 1: Rules must exist
      const allRules = await this.prisma.gradingRule.findMany({ where: { projectId } });
      if (allRules.length === 0) {
        blockingReasons.push("В проекте отсутствуют утверждённые правила градации (BLOCKED BY CONSTRUCTOR)");
      }

      // Condition 2: All rules must be APPROVED or VERIFIED (fail if any is DEMO or NOT_APPROVED)
      const unapprovedRules = allRules.filter((r) => r.status !== "APPROVED" && r.status !== "VERIFIED");
      if (unapprovedRules.length > 0) {
        blockingReasons.push(`Обнаружено ${unapprovedRules.length} неутверждённых правил градации (статус DEMO). Требуется статус APPROVED/VERIFIED.`);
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

        items.push({
          index: index + 1,
          name: spec.name,
          pieceCategory: spec.pieceCategory,
          quantity: matchedPiece.quantity || spec.quantity,
          isSymmetric: matchedPiece.isSymmetric ?? spec.isSymmetric,
          materialType: spec.materialType,
          materialName: matchedPiece.materialName || spec.materialName,
          hasCadSource: true,
          hasBaseGeometry: true,
          cadPieceId: matchedPiece.id,
          hasSeamAllowance,
          seamAllowanceMm: geo?.seamAllowanceMm ?? 0,
          hasNotches,
          notchesCount,
          hasGrainline,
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
          hasBaseGeometry: false,
          cadPieceId: null,
          hasSeamAllowance: false,
          seamAllowanceMm: 0,
          hasNotches: false,
          notchesCount: 0,
          hasGrainline: false,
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

      items.push({
        index: items.length + 1,
        name: extraPiece.name,
        pieceCategory: extraPiece.pieceCategory,
        quantity: extraPiece.quantity,
        isSymmetric: extraPiece.isSymmetric,
        materialType: (extraPiece.materialName?.toLowerCase().includes("подклад") ? "LINING" : "SHELL") as any,
        materialName: extraPiece.materialName || "Основная ткань",
        hasCadSource: true,
        hasBaseGeometry: true,
        cadPieceId: extraPiece.id,
        hasSeamAllowance,
        seamAllowanceMm: geo?.seamAllowanceMm ?? 0,
        hasNotches,
        notchesCount,
        hasGrainline,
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
      missingPiecesSummary: items
        .filter((it) => it.checkStatus === "MISSING_SOURCE")
        .map((it) => it.name),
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
   */
  async addRawAsset(
    projectId: string,
    dto: {
      originalFileName: string;
      format: string;
      fileSizeBytes: number;
      checksumSha256: string;
      units?: string;
      scale?: string;
      pieceCount?: number;
      version?: number;
      s3Bucket?: string | null;
      s3Key?: string | null;
      storageUrl?: string | null;
      verificationStatus?: string;
      metadataJson?: any;
    },
    userId?: string
  ) {
    await this.getProject(projectId);

    const asset = await this.prisma.rawPatternAsset.create({
      data: {
        projectId,
        originalFileName: dto.originalFileName,
        format: dto.format || "DXF_AAMA",
        fileSizeBytes: BigInt(dto.fileSizeBytes || 0),
        checksumSha256: dto.checksumSha256,
        units: dto.units || "mm",
        scale: dto.scale || "1:1",
        pieceCount: dto.pieceCount || 0,
        version: dto.version || 1,
        s3Bucket: dto.s3Bucket || null,
        s3Key: dto.s3Key || null,
        storageUrl: dto.storageUrl || null,
        verificationStatus: dto.verificationStatus || "UNVERIFIED",
        metadataJson: dto.metadataJson || {},
      },
    });

    await this.logAudit(projectId, userId, "ADD_RAW_ASSET", {
      assetId: asset.id,
      fileName: asset.originalFileName,
      format: asset.format,
      checksumSha256: asset.checksumSha256,
    });

    return {
      ...asset,
      fileSizeBytes: Number(asset.fileSizeBytes),
    };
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
    const rawContent: string = meta.rawContent || "";

    if (!rawContent) {
      throw new BadRequestException("Текстовое содержимое CAD-файла отсутствует в метаданных ассета (metadataJson.rawContent)");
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

      // Update piece count on raw asset record
      await this.prisma.rawPatternAsset.update({
        where: { id: assetId },
        data: { pieceCount: parseResult.pieces.length },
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
   * STAGE 15.5: Record Physical PDF Ruler Calibration Result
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
        notes: dto.notes || null,
      },
    });

    await this.logAudit(projectId, userId, "RECORD_PHYSICAL_CALIBRATION", {
      recordId: record.id,
      sizeCode: dto.sizeCode,
      formatCode: dto.formatCode,
      maxDeviationMm,
      status,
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
   * STAGE 15.11: Strict Multi-Stage Pattern Acceptance Progression Model
   * DEMO_ONLY -> REAL_PATTERN_IMPORTED -> GEOMETRY_VALIDATED -> EXTERNAL_CAD_VERIFIED -> PHYSICAL_PRINT_VERIFIED -> GRADING_APPROVED -> PRODUCTION_READY
   */
  public static evaluatePatternAcceptanceStage(params: {
    pieces: any[];
    rawAssets: any[];
    construction: { invalidCount: number; warningCount: number; validCount: number };
    calibrations: any[];
    rules: any[];
    bom: { status: string; presentInCad: number; totalRequired: number };
  }): PatternAcceptanceStageAudit {
    const { pieces, rawAssets, construction, calibrations, rules, bom } = params;

    const approvedRulesCount = rules.filter((r) => r.status === "APPROVED" || r.status === "VERIFIED").length;
    const confirmedCalibs = calibrations.filter((c) => c.status === "CONFIRMED");

    const stageProgress: Record<
      PatternAcceptanceStatus,
      { passed: boolean; status: "COMPLETED" | "IN_PROGRESS" | "BLOCKED" | "NOT_STARTED"; reasons: string[] }
    > = {
      DEMO_ONLY: { passed: true, status: "COMPLETED", reasons: [] },
      REAL_PATTERN_IMPORTED: { passed: false, status: "NOT_STARTED", reasons: [] },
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

    // Stage 2: GEOMETRY_VALIDATED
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
      if (geoBlockers.length === 0) {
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
    if (stageProgress.EXTERNAL_CAD_VERIFIED.passed) {
      if (confirmedCalibs.length > 0) {
        stageProgress.PHYSICAL_PRINT_VERIFIED.passed = true;
        stageProgress.PHYSICAL_PRINT_VERIFIED.status = "COMPLETED";
      } else {
        stageProgress.PHYSICAL_PRINT_VERIFIED.status = "BLOCKED";
        stageProgress.PHYSICAL_PRINT_VERIFIED.reasons.push(
          "Отсутствуют подтверждённые акты физической поверки калибровочного квадрата 100 × 100 мм линейкой (PHYSICAL_PRINT_VERIFIED)"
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
   * STAGE 15.5: Unified Project Intake & Production Readiness Status
   */
  async getProjectIntakeStatus(projectId: string) {
    const project = await this.getProject(projectId);
    const bom = await this.getPatternPieceBOM(projectId);
    const construction = await this.getBaseConstructionVerification(projectId);
    const matrix = await this.getProductionVariantMatrix(projectId);
    const rawAssets = await this.listRawAssets(projectId);
    const calibrations = await this.listCalibrationRecords(projectId);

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
    });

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
    if (confirmedCalibs.length === 0) {
      blockingReasons.push("Отсутствуют подтверждённые акты физической поверки калибровочного квадрата 100 × 100 мм");
    }

    const readinessVerdict = blockingReasons.length === 0 ? ("READY_FOR_SALE" as const) : ("BLOCKED_BY_CONSTRUCTOR" as const);

    return {
      projectId,
      projectTitle: project.title,
      projectStatus: project.status,
      acceptanceStage: acceptanceAudit.currentStage,
      acceptanceAudit,
      readinessVerdict,
      isStorefrontReady: readinessVerdict === "READY_FOR_SALE" && acceptanceAudit.currentStage === "PRODUCTION_READY",
      blockingReasons,
      bom,
      construction,
      matrix,
      rawAssets,
      calibrations,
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

  async listAvatars() {
    return this.prisma.avatarProfile.findMany({
      orderBy: { isDefault: "desc" },
    });
  }

  private async logAudit(projectId: string, userId: string | undefined, action: string, details: any) {
    try {
      await this.prisma.constructorAuditLog.create({
        data: {
          projectId,
          userId: userId || null,
          action,
          detailsJson: details || {},
        },
      });
    } catch (e) {
      this.logger.warn(`Failed to log audit for project ${projectId}: ${e}`);
    }
  }
}
