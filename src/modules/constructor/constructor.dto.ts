import { z } from "zod";

export const CreateProjectSchema = z.object({
  title: z.string().min(1, "Название проекта обязательно").max(255),
  category: z.string().min(1, "Категория изделия обязательна").max(100),
  constructionType: z.string().min(1, "Тип конструкции обязателен").max(100),
  baseSize: z.string().default("44"),
  baseHeight: z.string().default("170-176"),
  description: z.string().max(2000).optional().nullable(),
  productId: z.string().uuid().optional().nullable(),
  templateId: z.string().uuid().optional().nullable(),
});

export const UpdateProjectSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  category: z.string().max(100).optional(),
  constructionType: z.string().max(100).optional(),
  status: z.enum(["DRAFT", "IN_PROGRESS", "NEEDS_REVIEW", "APPROVED", "PUBLISHED", "ARCHIVED"]).optional(),
  baseSize: z.string().optional(),
  baseHeight: z.string().optional(),
  description: z.string().max(2000).optional().nullable(),
  productId: z.string().uuid().optional().nullable(),
});

export const CreatePieceSchema = z.object({
  name: z.string().min(1, "Название детали обязательно").max(150),
  pieceCategory: z.string().default("FRONT"),
  quantity: z.number().int().min(1).max(10).default(1),
  isSymmetric: z.boolean().default(false),
  materialName: z.string().max(100).optional().nullable(),
  colorHex: z.string().max(30).optional().nullable(),
  displayOrder: z.number().int().default(0),
  geometryJson: z.object({
    points: z.array(z.object({
      id: z.string().optional(),
      x: z.number().finite(),
      y: z.number().finite(),
      type: z.enum(["CORNER", "SMOOTH", "CONTROL"]).optional(),
      cpIn: z.object({ x: z.number().finite(), y: z.number().finite() }).optional(),
      cpOut: z.object({ x: z.number().finite(), y: z.number().finite() }).optional(),
    })),
    seamAllowanceMm: z.number().min(0).max(100).default(10),
    grainline: z.object({
      x1: z.number().finite(),
      y1: z.number().finite(),
      x2: z.number().finite(),
      y2: z.number().finite(),
    }).optional().nullable(),
    notches: z.array(z.object({
      id: z.string().optional(),
      x: z.number().finite(),
      y: z.number().finite(),
      type: z.string().optional(),
      name: z.string().optional(),
      angleRad: z.number().finite().optional(),
    })).optional(),
    internalLines: z.array(z.any()).optional(),
    seamPoints: z.array(z.object({
      id: z.string().optional(),
      x: z.number().finite(),
      y: z.number().finite(),
      type: z.enum(["CORNER", "SMOOTH", "CONTROL"]).optional(),
    })).optional(),
    metadata: z.any().optional(),
  }).passthrough(),
});

export const UpdatePieceSchema = CreatePieceSchema.partial().extend({
  changeReason: z.string().max(255).optional(),
});

export const CreateSeamSchema = z.object({
  name: z.string().min(1, "Название шва обязательно").max(150),
  pieceAId: z.string().uuid(),
  segmentAIndex: z.number().int().min(0),
  rangeAStart: z.number().min(0).max(1).default(0.0),
  rangeAEnd: z.number().min(0).max(1).default(1.0),
  pieceBId: z.string().uuid(),
  segmentBIndex: z.number().int().min(0),
  rangeBStart: z.number().min(0).max(1).default(0.0),
  rangeBEnd: z.number().min(0).max(1).default(1.0),
  direction: z.enum(["SAME", "REVERSED"]).default("SAME"),
  seamType: z.string().default("STANDARD"),
});

export const RunSimulationSchema = z.object({
  avatarId: z.string().uuid().optional().nullable(),
  measurementProfileId: z.string().uuid().optional().nullable(),
  fabricMaterialId: z.string().uuid().optional().nullable(),
  materialCode: z.enum(["COTTON", "KNIT", "DENIM", "SILK", "WOOL", "COAT_WOOL"]).optional(),
  customMaterial: z
    .object({
      densityGsm: z.number().min(30).max(900).optional(),
      thicknessMm: z.number().min(0.08).max(6).optional(),
      stretchStiffness: z.number().min(0.05).max(1).optional(),
      bendStiffness: z.number().min(0.02).max(1).optional(),
      shearStiffness: z.number().min(0.05).max(1).optional(),
      elasticity: z.number().min(0.01).max(0.65).optional(),
      frictionCoeff: z.number().min(0.05).max(0.95).optional(),
      damping: z.number().min(0.005).max(0.25).optional(),
      colorHex: z.string().max(16).optional(),
    })
    .optional(),
  customMeasurementsMm: z
    .object({
      heightMm: z.number().min(1450).max(1950).optional(),
      chestHalfGirthMm: z.number().min(360).max(680).optional(),
      waistHalfGirthMm: z.number().min(260).max(620).optional(),
      hipHalfGirthMm: z.number().min(390).max(720).optional(),
      neckHalfGirthMm: z.number().min(145).max(240).optional(),
      shoulderWidthMm: z.number().min(320).max(520).optional(),
      backWaistLengthMm: z.number().min(340).max(500).optional(),
      hipHeightMm: z.number().min(150).max(250).optional(),
      thighGirthMm: z.number().min(420).max(780).optional(),
      kneeGirthMm: z.number().min(290).max(500).optional(),
      upperArmGirthMm: z.number().min(210).max(440).optional(),
      sleeveLengthMm: z.number().min(480).max(700).optional(),
    })
    .optional(),
  quality: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
  shadingMode: z.enum(["solid", "strain"]).default("solid"),
  frames: z.number().int().min(10).max(120).default(42),
  gravity: z.number().default(9810),
  substeps: z.number().int().min(1).max(12).default(4),
  collisionDamping: z.number().min(0).max(1).default(0.2),
  enableSelfCollision: z.boolean().default(true),
  enableSeamStitching: z.boolean().default(true),
  includeAvatarInGlb: z.boolean().default(true),
  enginePreference: z
    .enum(["XPBD_CLOTH_SOLVER", "DEMO_HEURISTIC", "BLENDER_HEADLESS", "CLO3D_LOCAL_BRIDGE"])
    .default("XPBD_CLOTH_SOLVER"),
});

export const CreateParametricAvatarSchema = z.object({
  name: z.string().min(1).max(120),
  gender: z.enum(["FEMALE", "MALE", "UNISEX"]).default("FEMALE"),
  sizeCode: z.string().min(1).max(20).default("44"),
  measurementProfileId: z.string().uuid().optional().nullable(),
  heightMm: z.number().min(1450).max(1950).default(1680),
  chestMm: z.number().min(720).max(1360).default(880),
  waistMm: z.number().min(520).max(1240).default(700),
  hipsMm: z.number().min(780).max(1440).default(960),
});

export const ExportProjectSchema = z.object({
  format: z.enum(["PDF_A4", "PLOTTER_900", "DXF", "GLB", "TECH_PACK"]),
  sizeCode: z.string().default("44"),
  heightCode: z.string().default("170-176"),
  allowDemoExport: z.boolean().default(false),
  isProductionExport: z.boolean().default(false),
});

export const GradingRuleItemSchema = z.object({
  pieceId: z.string().uuid(),
  pointIndex: z.number().int().min(0).default(0),
  pointId: z.string().max(100).optional().nullable(),
  deltaXPerSize: z.number(),
  deltaYPerSize: z.number(),
  deltaXPerHeight: z.number().default(0),
  deltaYPerHeight: z.number().default(0),
  status: z.enum(["DEMO", "VERIFIED", "APPROVED", "NOT_APPROVED", "BLOCKED_BY_CONSTRUCTOR"]).default("DEMO"),
  description: z.string().max(255).optional().nullable(),
});

export const SetGradingRulesSchema = z.object({
  rules: z.array(GradingRuleItemSchema),
});

export const GenerateGradedRevisionSchema = z.object({
  sizeCode: z.string().min(1),
  heightCode: z.string().min(1),
  allowDemo: z.boolean().default(false),
  requireApprovedRules: z.boolean().default(false),
});

export const ValidateProjectGradingSchema = z.object({
  sizeCodes: z.array(z.string()).default(["42", "44", "46", "48"]),
  heightCode: z.string().default("164-170"),
});

export const AddRawAssetSchema = z.object({
  originalFileName: z.string().min(1, "Оригинальное имя файла обязательно").max(255),
  format: z.string().default("DXF_AAMA"),
  fileSizeBytes: z.number().int().min(0).optional(),
  checksumSha256: z.string().length(64).optional(),
  units: z.string().default("mm"),
  scale: z.string().default("1:1"),
  pieceCount: z.number().int().min(0).default(0),
  version: z.number().int().default(1),
  s3Bucket: z.string().optional().nullable(),
  s3Key: z.string().optional().nullable(),
  storageUrl: z.string().optional().nullable(),
  verificationStatus: z.enum(["UNVERIFIED", "PENDING_REVIEW", "VERIFIED", "REJECTED"]).default("PENDING_REVIEW"),
  metadataJson: z.any().optional(),
  allowDuplicate: z.boolean().optional(),
});

export const RecordPhysicalCalibrationSchema = z.object({
  variantId: z.string().uuid().optional().nullable(),
  sizeCode: z.string().min(1),
  heightCode: z.string().min(1),
  formatCode: z.enum(["A4", "PLOTTER_900"]),
  measuredWidthMm: z.number().min(50).max(150),
  measuredHeightMm: z.number().min(50).max(150),
  verifiedBy: z.string().min(1, "ФИО проверяющего обязательно").max(150),
  notes: z.string().max(1000).optional().nullable(),
  recordType: z.enum(["AUTOMATED_TEST", "DEMO_FIXTURE", "USER_RECORDED", "PHYSICALLY_VERIFIED"]).optional().default("USER_RECORDED"),
  revisionId: z.string().max(100).optional().nullable(),
  proofDocumentUrl: z.string().max(500).optional().nullable(),
  proofSha256: z.string().max(64).optional().nullable(),
  isApprovedByAdmin: z.boolean().optional(),
  confirmedByAdminId: z.string().max(100).optional().nullable(),
});

export const RestorePieceRevisionSchema = z.object({
  revisionIndex: z.number().int(),
});

export const RestoreArchivedPieceSchema = z.object({
  pieceId: z.string().uuid("ID детали должен быть корректным UUID"),
});

export const ImportGradingRulesTableSchema = z.object({
  baseSize: z.string().default("44"),
  rules: z.array(
    z.object({
      pieceId: z.string().uuid(),
      pointIndex: z.number().int().min(0).optional(),
      pointId: z.string().max(100).optional().nullable(),
      targetSize: z.string().optional().nullable(),
      heightGroup: z.string().optional().nullable(),
      deltaX: z.number(),
      deltaY: z.number(),
      units: z.string().default("mm"),
      ruleSource: z.string().optional().nullable(),
      author: z.string().optional().nullable(),
      approvalStatus: z.enum(["DEMO", "APPROVED", "NOT_APPROVED", "BLOCKED_BY_CONSTRUCTOR"]).default("NOT_APPROVED"),
      description: z.string().optional().nullable(),
    })
  ),
  ruleSource: z.string().optional().nullable(),
  author: z.string().optional().nullable(),
  approvalStatus: z.enum(["DEMO", "APPROVED", "NOT_APPROVED", "BLOCKED_BY_CONSTRUCTOR"]).default("NOT_APPROVED"),
  version: z.number().int().default(1),
});

export const ImportRawAssetSchema = z.object({
  previewOnly: z.boolean().default(false),
  replaceExistingPieces: z.boolean().default(false),
  scaleFactorOverride: z.number().positive().optional(),
});

export const DraftWomensSkirtSchema = z.object({
  measurementProfileId: z.string().uuid().optional(),          // STAGE 19: Optional link to unified MeasurementProfile
  waistHalfGirthMm: z.number().min(250).max(650).optional(),   // Ст (норма 340 мм для размера 44)
  hipHalfGirthMm: z.number().min(350).max(850).optional(),     // Сб (норма 480 мм для размера 44)
  backWaistLengthMm: z.number().min(300).max(550).optional(),  // Дтс (400 мм)
  hipHeightMm: z.number().min(120).max(300).optional(),        // Вб (190 мм)
  skirtLengthMm: z.number().min(300).max(1200).optional(),     // Дизд (650 мм)
  waistEaseMm: z.number().min(0).max(50).optional().default(10),           // Пт (10 мм)
  hipEaseMm: z.number().min(0).max(60).optional().default(20),             // Пб (20 мм)
  skirtEaseWaistMm: z.number().min(0).max(25).optional().default(5),       // Ppos (5.0 мм)
  silhouette: z.enum(["STRAIGHT", "TAPERED", "A_LINE"]).optional().default("STRAIGHT"),
  taperingMm: z.number().min(0).max(60).optional().default(15),
  flareMm: z.number().min(0).max(100).optional().default(30),
  hasSlit: z.boolean().optional().default(true),
  slitLengthMm: z.number().min(50).max(400).optional().default(180),
  slitWidthMm: z.number().min(20).max(80).optional().default(40),
  sideSeamAllowanceMm: z.number().min(0).max(30).optional().default(15),
  waistSeamAllowanceMm: z.number().min(0).max(30).optional().default(10),
  hemAllowanceMm: z.number().min(0).max(80).optional().default(40),
  centerBackSeamAllowanceMm: z.number().min(0).max(30).optional().default(15),
  replaceExistingPieces: z.boolean().optional().default(true),
});

export type DraftWomensSkirtDto = z.infer<typeof DraftWomensSkirtSchema>;
export type DraftWomensSkirtInput = z.input<typeof DraftWomensSkirtSchema>;

// STAGE 21: Auto-Grading & Multi-Size Export Schemas
export const AutoGradeProjectSchema = z.object({
  sizeCodes: z.array(z.string().min(1).max(20)).min(1).max(20).optional(),
  sizeGridName: z.enum(["WOMENS_RU_40_54", "WOMENS_RU_42_50", "EU_34_48", "LETTER_XS_XXL"]).optional(),
  baseSize: z.string().min(1).max(20).optional(),
  heightCode: z.string().min(1).max(30).optional(),
  persistRules: z.boolean().optional().default(true),
});

export const ExportMultiSizeSchema = z.object({
  format: z.enum(["PDF_A4", "DXF"]),
  sizeCodes: z.array(z.string().min(1).max(20)).min(1).max(20).optional(),
  heightCode: z.string().min(1).max(30).optional(),
});

// STAGE 22: Universal Multi-Garment Parametric Drafting Schema
export const DraftUniversalGarmentSchema = z.object({
  category: z.enum(["SKIRT", "TROUSERS", "BODICE", "SLEEVE", "DRESS", "JACKET", "COAT"]),
  style: z.string().min(1).max(50).optional(),
  measurementProfileId: z.string().uuid().optional(),
  measurements: z.record(z.string(), z.number().finite().positive()).optional(),
  options: z.record(z.string(), z.any()).optional(),
  replaceExistingPieces: z.boolean().optional().default(true),
});

// STAGE 24: Tech Pack, BOM, Physical Verification & Constructor -> Store Bridge Schemas
export const BomItemSchema = z.object({
  id: z.string().max(100).optional(),
  type: z.enum([
    "MAIN_FABRIC",
    "LINING",
    "INTERFACING",
    "THREAD",
    "ZIPPER",
    "BUTTON",
    "SNAP",
    "HOOK",
    "OTHER",
  ]),
  name: z.string().min(1).max(200),
  articleCode: z.string().max(100).nullable().optional(),
  unit: z.string().min(1).max(30).default("шт"),
  consumption: z.number().nonnegative().nullable().optional(),
  supplier: z.string().max(150).nullable().optional(),
  unitCost: z.number().nonnegative().nullable().optional(),
  currency: z.string().max(10).default("KGS"),
  notes: z.string().max(500).nullable().optional(),
});

export const SaveBomSchema = z.object({
  items: z.array(BomItemSchema).max(100),
});

export const RecordPhysicalVerificationSchema = z.object({
  specialistName: z.string().min(2, "ФИО специалиста обязательно").max(150),
  protocolNumber: z.string().min(1, "Номер протокола обязателен").max(100),
  testNotes: z.string().min(5, "Опишите результаты физического испытания").max(2000),
  verifiedAt: z.string().optional(),
  proofDocumentUrl: z.string().max(500).nullable().optional(),
  proofSha256: z.string().max(64).nullable().optional(),
});

export const PublishToStoreSchema = z.object({
  categoryId: z.string().uuid("Выберите корректную категорию магазина"),
  title: z.string().min(2, "Название товара обязательно").max(255),
  description: z.string().min(5, "Описание товара обязательно").max(5000),
  shortDescription: z.string().max(500).optional(),
  articleCode: z.string().max(100).optional(),
  basePrice: z.number().positive("Цена должна быть положительной"),
  difficultyLevel: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]).default("INTERMEDIATE"),
  sizeCodes: z.array(z.string().min(1).max(20)).min(1).max(20).optional(),
  heightCode: z.string().max(30).optional(),
  publishAsActive: z.boolean().default(false),
  coverImageUrl: z.string().max(1000).nullable().optional(),
  confirmPublish: z.boolean(),
});

// TASK 30 & 31: Physical Validation Workflow Schema (strict 7-generator enum)
export const SubmitPhysicalValidationSchema = z.object({
  generatorType: z.enum(["SKIRT", "TROUSERS", "BODICE", "SLEEVE", "DRESS", "JACKET", "COAT"]),
  size: z.string().min(1).max(20),
  patternVersion: z.string().min(1).max(30),
  testDate: z.string().optional(),
  tester: z.string().min(1).max(150),
  fabric: z.string().min(1).max(200),
  measurements: z
    .array(
      z.object({
        key: z.string().min(1).max(80),
        label: z.string().min(1).max(150),
        expectedMm: z.number().finite(),
        actualMm: z.number().finite(),
        toleranceMm: z.number().finite().positive(),
      })
    )
    .max(40),
  tolerances: z
    .object({
      scaleSquareMm: z.number().positive().optional(),
      girthMm: z.number().positive().optional(),
      lengthMm: z.number().positive().optional(),
      balanceMm: z.number().positive().optional(),
    })
    .optional(),
  requestedStatus: z.enum([
    "ALGORITHMIC_VERIFIED",
    "PHYSICAL_TEST_PENDING",
    "PHYSICAL_TEST_FAILED",
    "PHYSICALLY_VERIFIED",
  ]),
  comments: z.string().max(2000),
  evidencePhotos: z
    .array(
      z.object({
        role: z.enum(["SCALE_SQUARE", "FRONT", "SIDE", "BACK", "DETAIL", "OTHER"]),
        url: z.string().min(1).max(1000),
        caption: z.string().max(255).nullable().optional(),
      })
    )
    .max(20),
  pdfPatternReference: z.object({
    fileName: z.string().min(1).max(255),
    sha256: z.string().min(1).max(64),
    url: z.string().max(1000).nullable().optional(),
  }),
});

