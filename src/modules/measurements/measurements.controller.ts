import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Req,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from "@nestjs/common";
import { FastifyRequest } from "fastify";
import { extractAuthUser } from "../auth/auth.guard";
import { AccessTokenPayload } from "../../utils/jwt";
import { MeasurementsService } from "./measurements.service";
import {
  CreateMeasurementProfileSchema,
  UpdateMeasurementProfileSchema,
  MeasurementCategoryEnum,
} from "./measurements.dto";
import { MeasurementCategoryCode } from "./measurement-categories.config";

@Controller("measurements")
export class MeasurementsController {
  constructor(private readonly measurementsService: MeasurementsService) {}

  private getAuthUser(req: FastifyRequest): AccessTokenPayload {
    let authHeader = req.headers.authorization;
    if (!authHeader && (req as any).cookies?.accessToken) {
      authHeader = `Bearer ${(req as any).cookies.accessToken}`;
    }
    return extractAuthUser(authHeader);
  }

  /**
   * GET /api/v1/measurements/categories
   * Reference catalog of 7 garment categories & GOST fields
   */
  @Get("categories")
  @HttpCode(HttpStatus.OK)
  getCategories(@Req() req: FastifyRequest) {
    this.getAuthUser(req);
    return {
      success: true,
      data: this.measurementsService.getCategoriesCatalog(),
    };
  }

  /**
   * GET /api/v1/measurements/presets
   * Standard GOST 17522-72 / 31396-2009 measurement presets
   */
  @Get("presets")
  @HttpCode(HttpStatus.OK)
  getPresets(@Req() req: FastifyRequest) {
    this.getAuthUser(req);
    return {
      success: true,
      data: this.measurementsService.getGostPresets(),
    };
  }

  /**
   * GET /api/v1/measurements/profiles
   */
  @Get("profiles")
  @HttpCode(HttpStatus.OK)
  async listProfiles(
    @Req() req: FastifyRequest,
    @Query("scope") scope?: string,
    @Query("includeArchived") includeArchived?: string,
    @Query("category") category?: string
  ) {
    const user = this.getAuthUser(req);
    let parsedCategory: MeasurementCategoryCode | undefined;
    if (category) {
      const catCheck = MeasurementCategoryEnum.safeParse(category.toUpperCase());
      if (!catCheck.success) {
        throw new BadRequestException(`Недопустимая категория мерок: ${category}`);
      }
      parsedCategory = catCheck.data;
    }

    const data = await this.measurementsService.listProfiles(user, {
      scope,
      includeArchived: includeArchived === "true",
      category: parsedCategory,
    });
    return { success: true, data };
  }

  /**
   * POST /api/v1/measurements/profiles
   */
  @Post("profiles")
  @HttpCode(HttpStatus.CREATED)
  async createProfile(@Body() body: unknown, @Req() req: FastifyRequest) {
    const user = this.getAuthUser(req);
    const parse = CreateMeasurementProfileSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException({
        message: "Ошибка валидации данных профиля мерок",
        details: parse.error.format(),
      });
    }
    const data = await this.measurementsService.createProfile(user, parse.data);
    return { success: true, data };
  }

  /**
   * GET /api/v1/measurements/profiles/:id
   */
  @Get("profiles/:id")
  @HttpCode(HttpStatus.OK)
  async getProfile(@Param("id") id: string, @Req() req: FastifyRequest) {
    const user = this.getAuthUser(req);
    const data = await this.measurementsService.getProfile(id, user);
    return { success: true, data };
  }

  /**
   * PATCH /api/v1/measurements/profiles/:id
   */
  @Patch("profiles/:id")
  @HttpCode(HttpStatus.OK)
  async updateProfile(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.getAuthUser(req);
    const parse = UpdateMeasurementProfileSchema.safeParse(body);
    if (!parse.success) {
      throw new BadRequestException({
        message: "Ошибка валидации обновления профиля мерок",
        details: parse.error.format(),
      });
    }
    const data = await this.measurementsService.updateProfile(id, user, parse.data);
    return { success: true, data };
  }

  /**
   * DELETE /api/v1/measurements/profiles/:id (soft archive)
   */
  @Delete("profiles/:id")
  @HttpCode(HttpStatus.OK)
  async archiveProfile(@Param("id") id: string, @Req() req: FastifyRequest) {
    const user = this.getAuthUser(req);
    const data = await this.measurementsService.archiveProfile(id, user);
    return { success: true, data };
  }

  /**
   * GET /api/v1/measurements/profiles/:id/history
   */
  @Get("profiles/:id/history")
  @HttpCode(HttpStatus.OK)
  async getHistory(@Param("id") id: string, @Req() req: FastifyRequest) {
    const user = this.getAuthUser(req);
    const data = await this.measurementsService.getProfileHistory(id, user);
    return { success: true, data };
  }

  /**
   * POST /api/v1/measurements/profiles/:id/validate/:category
   */
  @Post("profiles/:id/validate/:category")
  @HttpCode(HttpStatus.OK)
  async validateForCategory(
    @Param("id") id: string,
    @Param("category") category: string,
    @Req() req: FastifyRequest
  ) {
    const user = this.getAuthUser(req);
    const catCheck = MeasurementCategoryEnum.safeParse(category.toUpperCase());
    if (!catCheck.success) {
      throw new BadRequestException(`Недопустимая категория мерок: ${category}`);
    }
    const data = await this.measurementsService.validateProfileForCategory(
      id,
      catCheck.data,
      user
    );
    return { success: true, data };
  }
}
