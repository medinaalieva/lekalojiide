import { z } from "zod";
import { MEASUREMENT_FIELDS } from "./measurement-categories.config";

export const MeasurementUnitEnum = z.enum(["MM", "CM"]);

export const BodyTypeEnum = z.enum([
  "STANDARD",
  "HOURGLASS",
  "PEAR",
  "APPLE",
  "RECTANGLE",
  "INVERTED_TRIANGLE",
  "ATHLETIC",
  "CUSTOM",
]);

export const MeasurementCategoryEnum = z.enum([
  "SKIRT",
  "TROUSERS",
  "BODICE",
  "SLEEVE",
  "DRESS",
  "JACKET",
  "COAT",
]);

export const BodyFeaturesSchema = z
  .object({
    posture: z.enum(["NORMAL", "STOOPED", "ERECT"]).optional(),
    shoulderSlope: z.enum(["NORMAL", "HIGH", "SLOPED"]).optional(),
    abdomenProminence: z.enum(["FLAT", "MODERATE", "PROMINENT"]).optional(),
    buttockProminence: z.enum(["FLAT", "MODERATE", "PROMINENT"]).optional(),
    asymmetryNotes: z.string().max(500).optional(),
    customNotes: z.string().max(1000).optional(),
  })
  .passthrough()
  .optional();

// Dynamic measurements record: only finite positive numbers accepted
const KNOWN_KEYS = new Set(Object.keys(MEASUREMENT_FIELDS));

export const MeasurementsMapSchema = z
  .record(z.string(), z.number().finite().positive())
  .refine(
    (obj) => Object.keys(obj).length > 0,
    "Необходимо указать хотя бы одну мерку"
  )
  .refine(
    (obj) => Object.keys(obj).every((k) => KNOWN_KEYS.has(k) || k.startsWith("custom_")),
    "Обнаружены недопустимые ключи мерок (допускаются стандартные ключи ГОСТ или custom_*)"
  );

export const CreateMeasurementProfileSchema = z.object({
  name: z.string().trim().min(2, "Название профиля должно содержать минимум 2 символа").max(150),
  gender: z.enum(["FEMALE", "MALE", "UNISEX", "KIDS"]).optional().default("FEMALE"),
  unit: MeasurementUnitEnum.optional().default("MM"),
  measuredAt: z.string().datetime().optional(),
  bodyType: BodyTypeEnum.optional().default("STANDARD"),
  bodyFeatures: BodyFeaturesSchema,
  measurements: MeasurementsMapSchema,
  comments: z.string().max(2000).optional().nullable(),
  isDefault: z.boolean().optional().default(false),
  targetCategory: MeasurementCategoryEnum.optional(),
});

export const UpdateMeasurementProfileSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  gender: z.enum(["FEMALE", "MALE", "UNISEX", "KIDS"]).optional(),
  unit: MeasurementUnitEnum.optional(),
  measuredAt: z.string().datetime().optional(),
  bodyType: BodyTypeEnum.optional(),
  bodyFeatures: BodyFeaturesSchema,
  measurements: MeasurementsMapSchema.optional(),
  comments: z.string().max(2000).optional().nullable(),
  isDefault: z.boolean().optional(),
  changeReason: z.string().trim().max(255).optional(),
  targetCategory: MeasurementCategoryEnum.optional(),
});

export const ValidateProfileForCategorySchema = z.object({
  category: MeasurementCategoryEnum,
});

export type CreateMeasurementProfileDto = z.infer<typeof CreateMeasurementProfileSchema>;
export type UpdateMeasurementProfileDto = z.infer<typeof UpdateMeasurementProfileSchema>;
