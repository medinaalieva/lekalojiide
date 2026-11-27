import { Injectable, Logger, NotFoundException, BadRequestException, Optional } from "@nestjs/common";
import * as crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaService } from "../../lib/prisma.service";
import { prisma as defaultPrisma } from "../../lib/prisma";
import { PatternGeometryEngine } from "./geometry/pattern-geometry.engine";
import { DxfExporter } from "./exporters/dxf-exporter";
import { PdfPatternGenerator } from "./exporters/pdf-pattern-generator";
import { GlbGarmentExporter } from "./exporters/glb-garment-exporter";
import { slugify } from "../../utils/slug";
import { BadRequestError } from "../../utils/errors";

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

    // Strict Production Export Gatekeeper
    if (dto.isProductionExport) {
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
        const dxfString = DxfExporter.generateAamaDxf(piecesData);
        return {
          format: "DXF",
          fileName: `${project.slug}_${targetSize}_AAMA.dxf`,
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
   * Approve and Publish to Storefront Product
   */
  async approveAndPublish(projectId: string, userId?: string) {
    const project = await this.getProject(projectId);
    if (!project.pieces || project.pieces.length === 0) {
      throw new BadRequestException("Нельзя утвердить проект без деталей лекал");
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
