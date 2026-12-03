import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  Req,
  HttpCode,
  HttpStatus,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { FastifyRequest } from "fastify";
import { Role } from "@prisma/client";
import { ConstructorService } from "./constructor.service";
import { extractAuthUser, checkRolePermissions } from "../auth/auth.guard";
import {
  CreateProjectSchema,
  UpdateProjectSchema,
  CreatePieceSchema,
  UpdatePieceSchema,
  CreateSeamSchema,
  RunSimulationSchema,
  CreateParametricAvatarSchema,
  ExportProjectSchema,
  SetGradingRulesSchema,
  GenerateGradedRevisionSchema,
  ValidateProjectGradingSchema,
  AddRawAssetSchema,
  ImportRawAssetSchema,
  RecordPhysicalCalibrationSchema,
  ImportGradingRulesTableSchema,
  RestorePieceRevisionSchema,
  RestoreArchivedPieceSchema,
  DraftWomensSkirtSchema,
  AutoGradeProjectSchema,
  ExportMultiSizeSchema,
  DraftUniversalGarmentSchema,
  SaveBomSchema,
  RecordPhysicalVerificationSchema,
  PublishToStoreSchema,
  SubmitPhysicalValidationSchema,
} from "./constructor.dto";
import { TechPackService } from "./tech-pack/tech-pack.service";
import { PhysicalValidationService } from "./validation/physical-validation.service";

@Controller("constructor")
export class ConstructorController {
  constructor(private readonly constructorService: ConstructorService) {}

  private checkAccess(req: FastifyRequest, allowedRoles: Role[] = [Role.ADMIN, Role.CONSTRUCTOR]) {
    let authHeader = req.headers.authorization;
    if (!authHeader && (req as any).cookies?.accessToken) {
      authHeader = `Bearer ${(req as any).cookies.accessToken}`;
    }
    const user = extractAuthUser(authHeader);
    checkRolePermissions(user.role, allowedRoles);
    return user;
  }

  @Get("categories")
  async getCategories(@Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.getCategories();
    return { success: true, data };
  }

  @Get("templates")
  async getTemplates(@Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.listTemplates();
    return { success: true, data };
  }

  @Get("materials")
  async getMaterials(@Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.listMaterials();
    return { success: true, data };
  }

  @Get("simulation/materials")
  async getSimulationMaterials(@Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = this.constructorService.listSimulationMaterials();
    return { success: true, data };
  }

  @Get("avatars")
  async getAvatars(@Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.listAvatars();
    return { success: true, data };
  }

  @Post("avatars")
  @HttpCode(HttpStatus.CREATED)
  async createAvatar(@Body() body: unknown, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const parse = CreateParametricAvatarSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException(parse.error.issues[0]?.message || "Неверные параметры аватара");
    }
    const data = await this.constructorService.createParametricAvatar(parse.data);
    return { success: true, data };
  }

  @Get("projects")
  async listProjects(@Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.listProjects();
    return { success: true, data };
  }

  @Get("projects/:id")
  async getProject(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.getProject(id);
    return { success: true, data };
  }

  @Post("projects")
  @HttpCode(HttpStatus.CREATED)
  async createProject(@Body() body: unknown, @Req() req: FastifyRequest) {
    const user = this.checkAccess(req);
    const parse = CreateProjectSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException(parse.error.issues[0]?.message || "Неверные данные проекта");
    }
    const data = await this.constructorService.createProject(parse.data, user.sub);
    return { success: true, data };
  }

  @Patch("projects/:id")
  async updateProject(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = UpdateProjectSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException(parse.error.issues[0]?.message || "Неверные данные обновления");
    }
    const data = await this.constructorService.updateProject(id, parse.data, user.sub);
    return { success: true, data };
  }

  @Post("projects/:id/pieces")
  @HttpCode(HttpStatus.CREATED)
  async addPiece(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = CreatePieceSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException(parse.error.issues[0]?.message || "Неверные данные детали");
    }
    const data = await this.constructorService.addPiece(id, parse.data, user.sub);
    return { success: true, data };
  }

  @Patch("pieces/:pieceId")
  async updatePiece(
    @Param("pieceId") pieceId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = UpdatePieceSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException(parse.error.issues[0]?.message || "Неверные данные детали");
    }
    const data = await this.constructorService.updatePiece(pieceId, parse.data, user.sub);
    return { success: true, data };
  }

  @Delete("pieces/:pieceId")
  async deletePiece(@Param("pieceId") pieceId: string, @Req() req: FastifyRequest) {
    const user = this.checkAccess(req);
    const data = await this.constructorService.deletePiece(pieceId, user.sub);
    return { success: true, data };
  }

  @Post("projects/:id/seams")
  @HttpCode(HttpStatus.CREATED)
  async addSeam(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = CreateSeamSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException(parse.error.issues[0]?.message || "Неверные данные шва");
    }
    const data = await this.constructorService.addSeam(id, parse.data, user.sub);
    return { success: true, data };
  }

  @Delete("seams/:seamId")
  async deleteSeam(@Param("seamId") seamId: string, @Req() req: FastifyRequest) {
    const user = this.checkAccess(req);
    const data = await this.constructorService.deleteSeam(seamId, user.sub);
    return { success: true, data };
  }

  @Post("projects/:id/simulation")
  async runSimulation(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    this.checkAccess(req);
    const parse = RunSimulationSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException("Неверные параметры симуляции");
    }
    const data = await this.constructorService.runSimulation(id, parse.data);
    return { success: true, data };
  }

  @Get("projects/:id/grading-rules")
  async getGradingRules(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.getGradingRules(id);
    return { success: true, data };
  }

  @Post("projects/:id/grading-rules")
  async setGradingRules(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = SetGradingRulesSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException(parse.error.issues[0]?.message || "Неверные правила градации");
    }
    const data = await this.constructorService.setGradingRules(id, parse.data.rules, user.sub);
    return { success: true, data };
  }

  @Post("projects/:id/grading/generate")
  async generateGradedRevision(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = GenerateGradedRevisionSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException("Неверные параметры размерной градации");
    }
    const data = await this.constructorService.generateGradedRevision(id, parse.data, user.sub);
    return { success: true, data };
  }

  @Get("projects/:id/grading/validate")
  async validateGradingGet(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.validateProjectGrading(id, {});
    return { success: true, data };
  }

  @Post("projects/:id/grading/validate")
  async validateGrading(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    this.checkAccess(req);
    const parse = ValidateProjectGradingSchema.safeParse(body || {});
    if (!parse.success) {
      throw new BadRequestException("Неверные параметры валидации градации");
    }
    const data = await this.constructorService.validateProjectGrading(id, parse.data);
    return { success: true, data };
  }

  @Post("projects/:id/simulation/:runId/cancel")
  async cancelSimulation(
    @Param("id") id: string,
    @Param("runId") runId: string,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const data = await this.constructorService.cancelSimulation(id, runId, user.sub);
    return { success: true, data };
  }

  @Post("projects/:id/export")
  async exportProject(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    this.checkAccess(req);
    const parse = ExportProjectSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException("Неверные параметры экспорта");
    }
    const data = await this.constructorService.exportProject(id, parse.data);
    return { success: true, data };
  }

  @Post("projects/:id/export/production")
  async exportPatternProduction(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    this.checkAccess(req);
    const parse = ExportProjectSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException("Неверные параметры производственного экспорта");
    }
    const data = await this.constructorService.exportPatternProduction(id, parse.data);
    return { success: true, data };
  }

  @Post("projects/:id/approve")
  async approveProject(@Param("id") id: string, @Req() req: FastifyRequest) {
    // Only ADMIN can approve projects
    const user = this.checkAccess(req, [Role.ADMIN]);
    const data = await this.constructorService.approveAndPublish(id, user.sub);
    return { success: true, data };
  }

  // ==========================================
  // STAGE 15.5: REAL PATTERN INTAKE & PRODUCTION READINESS
  // ==========================================

  @Get("projects/:id/intake")
  async getProjectIntakeStatus(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.getProjectIntakeStatus(id);
    return { success: true, data };
  }

  @Get("projects/:id/bom")
  async getPatternPieceBOM(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.getPatternPieceBOM(id);
    return { success: true, data };
  }

  @Get("projects/:id/construction-audit")
  async getBaseConstructionVerification(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.getBaseConstructionVerification(id);
    return { success: true, data };
  }

  @Get("projects/:id/production-matrix")
  async getProductionVariantMatrix(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.getProductionVariantMatrix(id);
    return { success: true, data };
  }

  @Get("projects/:id/raw-assets")
  async listRawAssets(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.listRawAssets(id);
    return { success: true, data };
  }

  @Post("projects/:id/raw-assets")
  async addRawAsset(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = AddRawAssetSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException("Неверные параметры метаданных исходного CAD-файла");
    }
    const data = await this.constructorService.addRawAsset(id, parse.data, user.sub);
    return { success: true, data };
  }

  @Post("projects/:id/raw-assets/:assetId/import")
  async importRawPatternAsset(
    @Param("id") id: string,
    @Param("assetId") assetId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = ImportRawAssetSchema.safeParse(body || {});
    if (!parse.success) {
      throw new BadRequestException("Неверные параметры импорта CAD-ассета");
    }
    const data = await this.constructorService.importRawPatternAsset(id, assetId, parse.data, user.sub);
    return { success: true, data };
  }

  @Put("projects/:id/raw-assets/:assetId")
  @Patch("projects/:id/raw-assets/:assetId")
  async updateRawAsset() {
    throw new ForbiddenException(
      "Исходные файлы лекал (RawPatternAsset) неизменяемы. Перезапись зарегистрированных оригиналов строго запрещена."
    );
  }

  @Post("projects/:id/draft/skirt")
  async draftSkirt(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = DraftWomensSkirtSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException(parse.error.format());
    }
    const result = await this.constructorService.draftSkirtPattern(id, parse.data, user.sub);
    return { success: true, data: result };
  }

  @Get("projects/:id/calibrations")
  async listCalibrationRecords(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.listCalibrationRecords(id);
    return { success: true, data };
  }

  @Post("projects/:id/calibrations")
  async recordPhysicalCalibration(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = RecordPhysicalCalibrationSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException("Неверные параметры физической поверки линейкой");
    }
    const data = await this.constructorService.recordPhysicalCalibration(id, parse.data, user.sub);
    return { success: true, data };
  }

  @Get("projects/:id/intake-checklist")
  async getPatternIntakeChecklist(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.getPatternIntakeChecklist(id);
    return { success: true, data };
  }

  @Post("pieces/:pieceId/restore-revision")
  async restorePieceRevision(
    @Param("pieceId") pieceId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = RestorePieceRevisionSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException("Неверные параметры восстановления ревизии (revisionIndex)");
    }
    const data = await this.constructorService.restorePieceRevision(pieceId, parse.data.revisionIndex, user.sub);
    return { success: true, data };
  }

  @Post("projects/:id/grading-rules/import")
  async importGradingRulesTable(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = ImportGradingRulesTableSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException("Неверная структура таблицы правил градации");
    }
    const data = await this.constructorService.importGradingRulesTable(id, parse.data, user.sub);
    return { success: true, data };
  }

  @Post("projects/:id/restore-archived-piece")
  async restoreArchivedPiece(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = RestoreArchivedPieceSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException("Неверный ID детали для восстановления из архива");
    }
    const data = await this.constructorService.restoreArchivedPiece(id, parse.data.pieceId, user.sub);
    return { success: true, data };
  }

  // STAGE 21: Constructive Auto-Grading & Multi-Size Export Endpoints
  @Post("projects/:id/grading/auto-grade")
  async autoGradeProject(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = AutoGradeProjectSchema.safeParse(body || {});
    if (!parse.success) {
      throw new BadRequestException({
        message: "Неверные параметры автоматической градации",
        details: parse.error.format(),
      });
    }
    const data = await this.constructorService.autoGradeProject(id, parse.data, user.sub);
    return { success: true, data };
  }

  @Get("projects/:id/grading/revisions")
  async listProjectGradedRevisions(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.listProjectGradedRevisions(id);
    return { success: true, data };
  }

  @Post("projects/:id/export/multi-size")
  async exportMultiSizeProject(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    this.checkAccess(req);
    const parse = ExportMultiSizeSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException({
        message: "Неверные параметры мультиразмерного экспорта",
        details: parse.error.format(),
      });
    }
    const data = await this.constructorService.exportMultiSizeProject(id, parse.data);
    return { success: true, data };
  }

  // STAGE 22: Universal Parametric Garment Generator Endpoints
  @Get("generators")
  listGarmentGenerators(@Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = this.constructorService.listGarmentGenerators();
    return { success: true, data };
  }

  @Post("projects/:id/draft/garment")
  async draftUniversalGarment(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = DraftUniversalGarmentSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException({
        message: "Неверные параметры построения изделия",
        details: parse.error.format(),
      });
    }
    const data = await this.constructorService.draftUniversalGarment(id, parse.data, user.sub);
    return { success: true, data };
  }

  // === STAGE 24: Tech Pack, BOM, Physical Verification & Constructor -> Store Bridge ===
  private get techPackService(): TechPackService {
    return new TechPackService();
  }

  private get physicalValidationService(): PhysicalValidationService {
    return new PhysicalValidationService();
  }

  @Get("projects/:id/physical-validations")
  async listPhysicalValidations(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.physicalValidationService.listValidations(id);
    return { success: true, data };
  }

  @Post("projects/:id/physical-validations")
  @HttpCode(HttpStatus.CREATED)
  async submitPhysicalValidation(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = SubmitPhysicalValidationSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException({
        message: parse.error.issues[0]?.message || "Неверные данные протокола физических испытаний",
        details: parse.error.format(),
      });
    }
    const data = await this.physicalValidationService.submitValidation(id, parse.data, user.sub);
    return { success: true, data };
  }

  @Get("projects/:id/tech-pack")
  async getTechPack(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.techPackService.assembleTechPack(id);
    return { success: true, data };
  }

  @Post("projects/:id/tech-pack/pdf")
  async generateTechPackPdf(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const result = await this.techPackService.generateTechPackPdf(id);
    return {
      success: true,
      data: {
        fileName: result.fileName,
        sizeBytes: result.sizeBytes,
        sha256: result.sha256,
        pdfBase64: result.pdfBase64,
        doc: result.doc,
      },
    };
  }

  @Put("projects/:id/tech-pack/bom")
  async saveProjectBom(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = SaveBomSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException({
        message: "Неверные данные спецификации материалов (BOM)",
        details: parse.error.format(),
      });
    }
    const items = await this.techPackService.saveBom(
      id,
      parse.data.items.map((it, i) => ({
        id: it.id || `bom-${i + 1}`,
        type: it.type,
        name: it.name,
        articleCode: it.articleCode ?? null,
        unit: it.unit,
        consumption: it.consumption ?? null,
        supplier: it.supplier ?? null,
        unitCost: it.unitCost ?? null,
        currency: it.currency,
        notes: it.notes ?? null,
      })),
      user.sub
    );
    return { success: true, data: items };
  }

  @Get("projects/:id/tech-pack/size-spec/csv")
  async getSizeSpecCsv(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.techPackService.exportSizeSpecCsv(id);
    return { success: true, data };
  }

  @Post("projects/:id/verification/physical")
  async recordPhysicalVerification(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = RecordPhysicalVerificationSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException({
        message: parse.error.issues[0]?.message || "Неверные данные протокола физического отшива",
        details: parse.error.format(),
      });
    }
    const data = await this.techPackService.recordPhysicalVerification(id, parse.data, user.sub);
    return { success: true, data };
  }

  @Post("projects/:id/verification/approve-production")
  async approveForProduction(@Param("id") id: string, @Req() req: FastifyRequest) {
    const user = this.checkAccess(req);
    const data = await this.techPackService.approveForProduction(id, user.sub);
    return { success: true, data };
  }

  @Get("projects/:id/publish/prepare")
  async preparePublishToStore(@Param("id") id: string, @Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.techPackService.preparePublishCheck(id);
    return { success: true, data };
  }

  @Post("projects/:id/publish")
  async publishToStore(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.checkAccess(req);
    const parse = PublishToStoreSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException({
        message: parse.error.issues[0]?.message || "Неверные параметры публикации товара",
        details: parse.error.format(),
      });
    }
    const data = await this.techPackService.publishToStore(id, parse.data, user.sub);
    return { success: true, data };
  }
}
