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
      x: z.number(),
      y: z.number(),
      type: z.enum(["CORNER", "SMOOTH", "CONTROL"]).optional(),
    })),
    seamAllowanceMm: z.number().min(0).max(100).default(10),
    grainline: z.object({
      x1: z.number(),
      y1: z.number(),
      x2: z.number(),
      y2: z.number(),
    }).optional(),
    notches: z.array(z.object({
      id: z.string().optional(),
      x: z.number(),
      y: z.number(),
      type: z.string().optional(),
      name: z.string().optional(),
    })).optional(),
    internalLines: z.array(z.any()).optional(),
  }),
});

export const UpdatePieceSchema = CreatePieceSchema.partial();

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
  fabricMaterialId: z.string().uuid().optional().nullable(),
  gravity: z.number().default(9800),
  substeps: z.number().int().min(1).max(20).default(5),
  collisionDamping: z.number().min(0).max(1).default(0.2),
  enginePreference: z.enum(["DEMO_HEURISTIC", "BLENDER_HEADLESS", "CLO3D_LOCAL_BRIDGE"]).default("DEMO_HEURISTIC"),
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
  waistHalfGirthMm: z.number().min(250).max(650).default(340), // Ст (норма 340 мм для размера 44)
  hipHalfGirthMm: z.number().min(350).max(850).default(480),   // Сб (норма 480 мм для размера 44)
  backWaistLengthMm: z.number().min(300).max(550).optional().default(400), // Дтс (400 мм)
  hipHeightMm: z.number().min(120).max(300).optional().default(190),       // Вб (190 мм)
  skirtLengthMm: z.number().min(300).max(1200).optional().default(650),    // Дизд (650 мм)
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

