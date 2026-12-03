/**
 * Stage 24 — Production Tech Pack, BOM, Size Spec & Lifecycle Status Types
 */

export type BomComponentType =
  | "MAIN_FABRIC"
  | "LINING"
  | "INTERFACING"
  | "THREAD"
  | "ZIPPER"
  | "BUTTON"
  | "SNAP"
  | "HOOK"
  | "OTHER";

export interface BomItem {
  id: string;
  type: BomComponentType;
  name: string;
  articleCode: string | null;
  unit: string; // м, шт, катушка, м²
  consumption: number | null; // NEVER fabricated if unknown
  supplier: string | null;
  unitCost: number | null; // NEVER fabricated if unknown
  currency: string;
  notes: string | null;
}

export type ProductionLifecycleStatus =
  | "DRAFT"
  | "ALGORITHMIC_VERIFIED"
  | "DIGITALLY_SIMULATED"
  | "PHYSICALLY_VERIFIED"
  | "PRODUCTION_APPROVED";

export interface PhysicalVerificationProtocol {
  specialistName: string;
  verifiedAt: string; // ISO date
  protocolNumber: string;
  testNotes: string;
  proofDocumentUrl: string | null;
  proofSha256: string | null;
  approvedByUserId: string | null;
}

export interface SizeSpecRow {
  sizeCode: string;
  chestGirthMm: number;
  waistGirthMm: number;
  hipGirthMm: number;
  garmentWidthMm: number;
  garmentLengthMm: number;
  deltaWidthFromBaseMm: number;
  deltaLengthFromBaseMm: number;
  toleranceMm: number;
}

export interface SizeSpecificationTable {
  baseSize: string;
  heightCode: string;
  sizeCodes: string[];
  rows: SizeSpecRow[];
  gradingSummary: string;
}

export interface TechPackCutPieceRow {
  id: string;
  name: string;
  pieceCategory: string;
  quantity: number;
  isSymmetric: boolean;
  materialName: string;
  areaCm2: number;
  perimeterMm: number;
  seamAllowanceMm: number;
}

export interface TechPackSeamRow {
  name: string;
  pieceA: string;
  pieceB: string;
  seamType: string;
  allowanceMm: number;
}

export interface TechPackDocument {
  documentVersion: string;
  generatedAt: string;
  projectId: string;
  projectVersion: number;
  title: string;
  articleCode: string;
  category: string;
  constructionType: string;
  description: string | null;
  baseSize: string;
  baseHeight: string;
  linkedProductId: string | null;
  productionStatus: ProductionLifecycleStatus;
  statusBreakdown: {
    hasValidGeometry: boolean;
    hasDigitalSimulation: boolean;
    hasPhysicalVerification: boolean;
    isProductionApproved: boolean;
    blockingReasons: string[];
  };
  technicalSketch: {
    frontOutlines: Array<{ name: string; points: Array<{ x: number; y: number }> }>;
    backOutlines: Array<{ name: string; points: Array<{ x: number; y: number }> }>;
  };
  cutPieces: TechPackCutPieceRow[];
  measurements: Array<{ key: string; label: string; valueMm: number | null }>;
  easeAllowances: Array<{ key: string; label: string; valueMm: number | null }>;
  sizeSpecification: SizeSpecificationTable;
  bom: BomItem[];
  hardwareAndTrims: BomItem[];
  seams: TechPackSeamRow[];
  sewingSequence: string[];
  qualityControlChecklist: string[];
  patternAudit: {
    isValid: boolean;
    piecesChecked: number;
    errors: string[];
    warnings: string[];
  };
  validationSummary: {
    digitalSimulation: {
      available: boolean;
      engineType: string | null;
      isRealPhysics: boolean;
      fitStatus: string | null;
      maxStrainPercent: number | null;
      completedAt: string | null;
    };
    physicalVerification: PhysicalVerificationProtocol | null;
    physicalCalibrationsCount: number;
  };
}
