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
} from "./constructor.dto";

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

  @Get("avatars")
  async getAvatars(@Req() req: FastifyRequest) {
    this.checkAccess(req);
    const data = await this.constructorService.listAvatars();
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
}
