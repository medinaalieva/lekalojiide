import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { Role, MeasurementUnit, BodyType } from "@prisma/client";
import { PrismaService } from "../../lib/prisma.service";
import { AccessTokenPayload } from "../../utils/jwt";
import {
  MEASUREMENT_FIELDS,
  MEASUREMENT_CATEGORIES,
  GOST_FEMALE_PRESETS,
  MeasurementCategoryCode,
  MeasurementUnitCode,
  normalizeMeasurementsToMm,
  convertMeasurementsFromMm,
  validateMeasurementsForCategory,
  CategoryValidationResult,
} from "./measurement-categories.config";
import {
  CreateMeasurementProfileDto,
  UpdateMeasurementProfileDto,
} from "./measurements.dto";

@Injectable()
export class MeasurementsService {
  constructor(private readonly prismaService: PrismaService) {}

  private get prisma() {
    return this.prismaService.client;
  }

  private isStaff(role: Role): boolean {
    return role === Role.ADMIN || role === Role.CONSTRUCTOR;
  }

  private assertCanAccess(profileUserId: string, user: AccessTokenPayload) {
    if (profileUserId !== user.sub && !this.isStaff(user.role)) {
      throw new ForbiddenException("Нет доступа к чужому профилю индивидуальных мерок");
    }
  }

  private formatProfile(profile: any) {
    const measurementsMm = (profile.measurementsJson || {}) as Record<string, number>;
    const unit = (profile.unit || "MM") as MeasurementUnitCode;
    const displayMeasurements = convertMeasurementsFromMm(measurementsMm, unit);

    // Compute quick readiness summary across all 7 categories
    const categoryReadiness: Record<string, { valid: boolean; missingCount: number }> = {};
    for (const catCode of Object.keys(MEASUREMENT_CATEGORIES) as MeasurementCategoryCode[]) {
      const check = validateMeasurementsForCategory(measurementsMm, catCode);
      categoryReadiness[catCode] = {
        valid: check.valid,
        missingCount: check.missingFields.length,
      };
    }

    return {
      id: profile.id,
      userId: profile.userId,
      name: profile.name,
      gender: profile.gender,
      unit,
      measuredAt: profile.measuredAt,
      bodyType: profile.bodyType,
      bodyFeatures: profile.bodyFeatures || {},
      measurementsMm,
      measurementsDisplay: displayMeasurements,
      comments: profile.comments,
      version: profile.version,
      isDefault: profile.isDefault,
      isArchived: profile.isArchived,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
      categoryReadiness,
      user: profile.user
        ? {
            id: profile.user.id,
            email: profile.user.email,
            firstName: profile.user.firstName,
            lastName: profile.user.lastName,
          }
        : undefined,
    };
  }

  /**
   * List all 7 garment measurement categories and canonical field definitions
   */
  getCategoriesCatalog() {
    return {
      categories: Object.values(MEASUREMENT_CATEGORIES),
      fields: MEASUREMENT_FIELDS,
      units: ["MM", "CM"],
      bodyTypes: [
        { code: "STANDARD", label: "Типовая (стандартная)" },
        { code: "HOURGLASS", label: "Песочные часы" },
        { code: "PEAR", label: "Груша (треугольник)" },
        { code: "APPLE", label: "Яблоко (овал)" },
        { code: "RECTANGLE", label: "Прямоугольник" },
        { code: "INVERTED_TRIANGLE", label: "Перевёрнутый треугольник" },
        { code: "ATHLETIC", label: "Спортивная" },
        { code: "CUSTOM", label: "Индивидуальная / нестандартная" },
      ],
    };
  }

  /**
   * Standard GOST 17522-72 / 31396-2009 presets
   */
  getGostPresets() {
    return GOST_FEMALE_PRESETS;
  }

  /**
   * List measurement profiles with strict RBAC / IDOR isolation
   */
  async listProfiles(
    user: AccessTokenPayload,
    options?: { scope?: string; includeArchived?: boolean; category?: MeasurementCategoryCode }
  ) {
    const where: any = {};

    if (!options?.includeArchived) {
      where.isArchived = false;
    }

    // Customers ALWAYS see only their own profiles; Staff can view all or scope=mine
    if (!this.isStaff(user.role) || options?.scope === "mine") {
      where.userId = user.sub;
    }

    const profiles = await this.prisma.measurementProfile.findMany({
      where,
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
      },
      orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
    });

    const formatted = profiles.map((p) => this.formatProfile(p));

    if (options?.category) {
      return formatted.map((p) => ({
        ...p,
        selectedCategoryValidation: validateMeasurementsForCategory(
          p.measurementsMm,
          options.category!
        ),
      }));
    }

    return formatted;
  }

  /**
   * Get single profile by ID
   */
  async getProfile(id: string, user: AccessTokenPayload) {
    const profile = await this.prisma.measurementProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
      },
    });
    if (!profile) {
      throw new NotFoundException(`Профиль мерок с ID ${id} не найден`);
    }
    this.assertCanAccess(profile.userId, user);
    return this.formatProfile(profile);
  }

  /**
   * Create new MeasurementProfile with canonical mm normalization & version 1 history entry
   */
  async createProfile(user: AccessTokenPayload, dto: CreateMeasurementProfileDto) {
    const inputUnit = (dto.unit || "MM") as MeasurementUnitCode;
    const measurementsMm = normalizeMeasurementsToMm(dto.measurements, inputUnit);

    // Validate physiological bounds for all provided known fields
    const boundErrors: string[] = [];
    for (const [key, val] of Object.entries(measurementsMm)) {
      const spec = MEASUREMENT_FIELDS[key];
      if (!spec) continue;
      if (val < spec.minMm || val > spec.maxMm) {
        boundErrors.push(
          `Мерка «${spec.label}» (${spec.gostCode}) = ${val} мм вне диапазона [${spec.minMm}..${spec.maxMm}] мм`
        );
      }
    }
    if (boundErrors.length > 0) {
      throw new BadRequestException({
        message: "Обнаружены физиологически недопустимые значения мерок",
        errors: boundErrors,
      });
    }

    // If targetCategory is specified, enforce category-dependent required measurements
    let categoryValidation: CategoryValidationResult | undefined;
    if (dto.targetCategory) {
      categoryValidation = validateMeasurementsForCategory(
        measurementsMm,
        dto.targetCategory as MeasurementCategoryCode
      );
      if (!categoryValidation.valid) {
        throw new BadRequestException({
          message: `Профиль не соответствует требованиям категории «${MEASUREMENT_CATEGORIES[dto.targetCategory as MeasurementCategoryCode].label}»`,
          validation: categoryValidation,
        });
      }
    }

    const measuredAtDate = dto.measuredAt ? new Date(dto.measuredAt) : new Date();

    const created = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.measurementProfile.updateMany({
          where: { userId: user.sub, isDefault: true },
          data: { isDefault: false },
        });
      }

      const profile = await tx.measurementProfile.create({
        data: {
          userId: user.sub,
          name: dto.name,
          gender: dto.gender || "FEMALE",
          unit: inputUnit as MeasurementUnit,
          measuredAt: measuredAtDate,
          bodyType: (dto.bodyType || "STANDARD") as BodyType,
          bodyFeatures: (dto.bodyFeatures || {}) as any,
          measurementsJson: measurementsMm as any,
          comments: dto.comments ?? null,
          version: 1,
          isDefault: Boolean(dto.isDefault),
        },
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
        },
      });

      await tx.measurementProfileHistory.create({
        data: {
          profileId: profile.id,
          version: 1,
          unit: profile.unit,
          measuredAt: profile.measuredAt,
          bodyType: profile.bodyType,
          bodyFeatures: profile.bodyFeatures as any,
          measurementsJson: profile.measurementsJson as any,
          comments: profile.comments,
          changedByUserId: user.sub,
          changeReason: "Создание профиля мерок",
        },
      });

      return profile;
    });

    return {
      ...this.formatProfile(created),
      categoryValidation,
    };
  }

  /**
   * Update existing MeasurementProfile, increment version, and append snapshot to history
   */
  async updateProfile(id: string, user: AccessTokenPayload, dto: UpdateMeasurementProfileDto) {
    const existing = await this.prisma.measurementProfile.findUnique({
      where: { id },
    });
    if (!existing || existing.isArchived) {
      throw new NotFoundException(`Профиль мерок с ID ${id} не найден`);
    }
    this.assertCanAccess(existing.userId, user);

    const effectiveUnit = (dto.unit || existing.unit) as MeasurementUnitCode;
    const prevMm = (existing.measurementsJson || {}) as Record<string, number>;
    const nextMm = dto.measurements
      ? { ...prevMm, ...normalizeMeasurementsToMm(dto.measurements, effectiveUnit) }
      : prevMm;

    // Validate physiological bounds
    const boundErrors: string[] = [];
    for (const [key, val] of Object.entries(nextMm)) {
      const spec = MEASUREMENT_FIELDS[key];
      if (!spec) continue;
      if (val < spec.minMm || val > spec.maxMm) {
        boundErrors.push(
          `Мерка «${spec.label}» (${spec.gostCode}) = ${val} мм вне диапазона [${spec.minMm}..${spec.maxMm}] мм`
        );
      }
    }
    if (boundErrors.length > 0) {
      throw new BadRequestException({
        message: "Обнаружены физиологически недопустимые значения мерок",
        errors: boundErrors,
      });
    }

    if (dto.targetCategory) {
      const check = validateMeasurementsForCategory(
        nextMm,
        dto.targetCategory as MeasurementCategoryCode
      );
      if (!check.valid) {
        throw new BadRequestException({
          message: `Профиль не соответствует требованиям категории «${MEASUREMENT_CATEGORIES[dto.targetCategory as MeasurementCategoryCode].label}»`,
          validation: check,
        });
      }
    }

    const nextVersion = existing.version + 1;
    const nextMeasuredAt = dto.measuredAt ? new Date(dto.measuredAt) : existing.measuredAt;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.measurementProfile.updateMany({
          where: { userId: existing.userId, isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }

      const profile = await tx.measurementProfile.update({
        where: { id },
        data: {
          name: dto.name ?? existing.name,
          gender: dto.gender ?? existing.gender,
          unit: effectiveUnit as MeasurementUnit,
          measuredAt: nextMeasuredAt,
          bodyType: (dto.bodyType ?? existing.bodyType) as BodyType,
          bodyFeatures: (dto.bodyFeatures !== undefined ? dto.bodyFeatures : existing.bodyFeatures) as any,
          measurementsJson: nextMm as any,
          comments: dto.comments !== undefined ? dto.comments : existing.comments,
          isDefault: dto.isDefault !== undefined ? dto.isDefault : existing.isDefault,
          version: nextVersion,
        },
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
        },
      });

      await tx.measurementProfileHistory.create({
        data: {
          profileId: profile.id,
          version: nextVersion,
          unit: profile.unit,
          measuredAt: profile.measuredAt,
          bodyType: profile.bodyType,
          bodyFeatures: profile.bodyFeatures as any,
          measurementsJson: profile.measurementsJson as any,
          comments: profile.comments,
          changedByUserId: user.sub,
          changeReason: dto.changeReason || "Обновление мерок профиля",
        },
      });

      return profile;
    });

    return this.formatProfile(updated);
  }

  /**
   * Soft-archive profile (non-destructive)
   */
  async archiveProfile(id: string, user: AccessTokenPayload) {
    const existing = await this.prisma.measurementProfile.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Профиль мерок с ID ${id} не найден`);
    }
    this.assertCanAccess(existing.userId, user);

    await this.prisma.measurementProfile.update({
      where: { id },
      data: { isArchived: true, isDefault: false },
    });

    return { id, archived: true };
  }

  /**
   * Return chronological change history of a MeasurementProfile
   */
  async getProfileHistory(id: string, user: AccessTokenPayload) {
    const existing = await this.prisma.measurementProfile.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Профиль мерок с ID ${id} не найден`);
    }
    this.assertCanAccess(existing.userId, user);

    const history = await this.prisma.measurementProfileHistory.findMany({
      where: { profileId: id },
      orderBy: { version: "desc" },
    });

    return history.map((h) => ({
      id: h.id,
      profileId: h.profileId,
      version: h.version,
      unit: h.unit,
      measuredAt: h.measuredAt,
      bodyType: h.bodyType,
      bodyFeatures: h.bodyFeatures || {},
      measurementsMm: h.measurementsJson as Record<string, number>,
      comments: h.comments,
      changedByUserId: h.changedByUserId,
      changeReason: h.changeReason,
      createdAt: h.createdAt,
    }));
  }

  /**
   * Validate a saved profile against a specific garment category
   */
  async validateProfileForCategory(
    id: string,
    category: MeasurementCategoryCode,
    user: AccessTokenPayload
  ) {
    const existing = await this.prisma.measurementProfile.findUnique({ where: { id } });
    if (!existing || existing.isArchived) {
      throw new NotFoundException(`Профиль мерок с ID ${id} не найден`);
    }
    this.assertCanAccess(existing.userId, user);

    const measurementsMm = (existing.measurementsJson || {}) as Record<string, number>;
    return validateMeasurementsForCategory(measurementsMm, category);
  }
}
