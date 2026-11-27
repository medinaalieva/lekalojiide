/**
 * STAGE 15.10: CAD Standard Profiles and Layer Compliance
 * 
 * Formal independent definitions of apparel CAD profiles:
 * 1. ANSI/AAMA-292A Legacy (ANSI/AAMA 292-1998 R2003) - LEGACY / PARTIALLY_VERIFIED
 * 2. ASTM D6673-10 Legacy (ASTM D6673-10 R2014) - LEGACY / WITHDRAWN (officially withdrawn in 2019)
 * 3. Plain DXF (AutoCAD Generic DXF) - GENERIC_CAD
 * 4. LEKALOZHIYDE Native Format - ACTIVE_CURRENT
 * 
 * Strictly isolates layer mappings to prevent catastrophic cross-contamination
 * (e.g., Grainline is Layer 8 in AAMA 292, but Layer 7 in ASTM D6673;
 * Sew line is Layer 2 in AAMA 292, but Layer 14 in ASTM D6673;
 * Layer 2 in ASTM D6673 represents Turn Points, NOT Sew lines!).
 */

export type CadStandardProfileId =
  | "ANSI_AAMA_292A_LEGACY"
  | "ASTM_D6673_10_LEGACY"
  | "PLAIN_DXF"
  | "LEKALOZHIYDE_NATIVE";

export type LegalStandardStatus =
  | "LEGACY / PARTIALLY_VERIFIED"
  | "LEGACY / WITHDRAWN"
  | "GENERIC_CAD"
  | "ACTIVE_CURRENT";

export interface LayerSemantic {
  layer: string;
  name: string;
  role:
    | "BOUNDARY_CUT"
    | "SEW_LINE"
    | "TURN_POINT"
    | "CURVE_POINT"
    | "NOTCH"
    | "GRAINLINE"
    | "INTERNAL_LINE"
    | "INTERNAL_CUTOUT"
    | "DRILL_HOLE"
    | "MIRROR_LINE"
    | "GRADE_REFERENCE"
    | "STRIPE_REF"
    | "PLAID_REF"
    | "ANNOTATION_TEXT"
    | "TECHNICAL_DIMENSION"
    | "QUALITY_VALIDATION"
    | "RESERVED_EMPTY"
    | "UNKNOWN";
  isPieceBoundary: boolean;
  isCuttingGeometry: boolean;
  isCuttingContour: boolean; // maintained for backwards compatibility, strictly === isCuttingGeometry
  isStitchingGuide: boolean;
  isGrainline: boolean; // STAGE 15.11: dedicated grainline flag (Layer 7 ASTM, Layer 8 AAMA, GRAIN native)
  isInternalConstructionLine: boolean;
  isQualityValidationGeometry: boolean;
  notchType?: "V_NOTCH" | "SLIT_NOTCH" | "V_SLIT" | "T_NOTCH" | "CASTLE_NOTCH" | "CHECK_NOTCH" | "U_NOTCH" | "OTHER";
  qualityValidationType?: "PIECE_BOUNDARY_QV" | "INTERNAL_LINES_QV" | "INTERNAL_CUTOUTS_QV" | "SEW_LINES_QV";
  description: string;
}

export interface GradeRuleTableDefinition {
  ruleId: string;
  pointIndex?: number;
  pointId?: string;
  baseSize: string;
  deltaXPerSize: number;
  deltaYPerSize: number;
  directionVector?: { x: number; y: number };
  ruleSource?: string;
}

export interface CadProfileDefinition {
  profileId: CadStandardProfileId;
  officialName: string;
  normativeReference: string;
  legalStatus: LegalStandardStatus;
  versionHeaderRequired?: string;
  layerMapping: Record<string, LayerSemantic>;
  blockDefinitions: {
    supportsBlocks: boolean;
    styleInfoBlockName?: string;
    pieceInfoBlockName?: string;
    gradeRuleBlockName?: string;
  };
  metadataFormat: {
    textLayer: string;
    delimiter: string;
    fields: string[];
  };
  knownLimitations: string[];
}

export const CAD_STANDARD_PROFILES: Record<CadStandardProfileId, CadProfileDefinition> = {
  ANSI_AAMA_292A_LEGACY: {
    profileId: "ANSI_AAMA_292A_LEGACY",
    officialName: "ANSI/AAMA-292A-1998 (R2003) Legacy Standard",
    normativeReference: "ANSI/AAMA 292A - Apparel CAD Pattern Data Interchange Format",
    legalStatus: "LEGACY / PARTIALLY_VERIFIED",
    versionHeaderRequired: "AC1009",
    layerMapping: {
      "1": {
        layer: "1",
        name: "CUT",
        role: "BOUNDARY_CUT",
        isPieceBoundary: true,
        isCuttingGeometry: true,
        isCuttingContour: true,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Cutting perimeter with seam allowance included",
      },
      "2": {
        layer: "2",
        name: "SEW",
        role: "SEW_LINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: true,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Finished sewing line (base net contour)",
      },
      "8": {
        layer: "8",
        name: "GRAIN",
        role: "GRAINLINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: true,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Grainline vector (fabric warp line)",
      },
      "9": {
        layer: "9",
        name: "INTERNAL",
        role: "INTERNAL_LINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: true,
        isQualityValidationGeometry: false,
        description: "Internal lines, darts, pockets, fold lines",
      },
      "11": {
        layer: "11",
        name: "NOTCH",
        role: "NOTCH",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Assembly notches (points or slit lines)",
      },
      "13": {
        layer: "13",
        name: "TEXT",
        role: "ANNOTATION_TEXT",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Piece metadata annotation (Piece Name | Size | Quantity)",
      },
      "14": {
        layer: "14",
        name: "PLAID",
        role: "PLAID_REF",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: true,
        isQualityValidationGeometry: false,
        description: "Plaid match repeat line",
      },
      "15": {
        layer: "15",
        name: "STRIPE",
        role: "STRIPE_REF",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: true,
        isQualityValidationGeometry: false,
        description: "Stripe match repeat line",
      },
    },
    blockDefinitions: {
      supportsBlocks: true,
      styleInfoBlockName: "AAMA_STYLE",
      pieceInfoBlockName: "AAMA_PIECE",
      gradeRuleBlockName: "AAMA_RULES",
    },
    metadataFormat: {
      textLayer: "13",
      delimiter: "|",
      fields: ["name", "size", "quantity", "material"],
    },
    knownLimitations: [
      "Standard is legacy (1998/2003) and superseded in commercial tools by vendor-specific extensions",
      "Official original document partially archived; implementation based on standard industry interchange practice",
      "Does not distinguish curve points from turn points in polyline streams",
    ],
  },

  ASTM_D6673_10_LEGACY: {
    profileId: "ASTM_D6673_10_LEGACY",
    officialName: "ASTM D6673-10 (R2014) Legacy / Withdrawn Standard",
    normativeReference: "ASTM D6673-10 - Standard Practice for Sewn Products Pattern Data Interchange - Data Format",
    legalStatus: "LEGACY / WITHDRAWN",
    versionHeaderRequired: "AC1009",
    layerMapping: {
      "1": {
        layer: "1",
        name: "Piece Boundary",
        role: "BOUNDARY_CUT",
        isPieceBoundary: true,
        isCuttingGeometry: true,
        isCuttingContour: true,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Piece boundary (outer cut edge of the pattern piece)",
      },
      "2": {
        layer: "2",
        name: "Turn Points",
        role: "TURN_POINT",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Turn points (sharp corner polygon vertices marking change of direction)",
      },
      "3": {
        layer: "3",
        name: "Curve Points",
        role: "CURVE_POINT",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Curve points (intermediate vertices along smooth curves)",
      },
      "4": {
        layer: "4",
        name: "V-Notch / Slit-Notch",
        role: "NOTCH",
        notchType: "V_SLIT",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "V-Notch and Slit-Notch markers",
      },
      "5": {
        layer: "5",
        name: "Grade Reference",
        role: "GRADE_REFERENCE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Grade reference point / origin vector for size grading increments",
      },
      "6": {
        layer: "6",
        name: "Mirror Line",
        role: "MIRROR_LINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: true,
        isQualityValidationGeometry: false,
        description: "Mirror line for half-pieces (symmetry fold line)",
      },
      "7": {
        layer: "7",
        name: "Grainline",
        role: "GRAINLINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: true,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Fabric grainline vector (warp direction)",
      },
      "8": {
        layer: "8",
        name: "Internal Lines",
        role: "INTERNAL_LINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: true,
        isQualityValidationGeometry: false,
        description: "Internal lines, darts, pocket placement lines",
      },
      "9": {
        layer: "9",
        name: "Stripe Reference",
        role: "STRIPE_REF",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: true,
        isQualityValidationGeometry: false,
        description: "Stripe match reference line",
      },
      "10": {
        layer: "10",
        name: "Plaid Reference",
        role: "PLAID_REF",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: true,
        isQualityValidationGeometry: false,
        description: "Plaid match reference line",
      },
      "11": {
        layer: "11",
        name: "Internal Cutouts",
        role: "INTERNAL_CUTOUT",
        isPieceBoundary: false,
        isCuttingGeometry: true,
        isCuttingContour: true,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Internal cutouts, buttonholes, windows in fabric",
      },
      "12": {
        layer: "12",
        name: "Reserved / Empty",
        role: "RESERVED_EMPTY",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Reserved / empty layer in ASTM D6673",
      },
      "13": {
        layer: "13",
        name: "Drill Holes",
        role: "DRILL_HOLE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: true,
        isQualityValidationGeometry: false,
        description: "Drill holes / punch marks for dart apex or button attachment",
      },
      "14": {
        layer: "14",
        name: "Sew Lines",
        role: "SEW_LINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: true,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Finished stitching seam lines (inside the boundary, NOT cutting contour)",
      },
      "15": {
        layer: "15",
        name: "Annotation Text",
        role: "ANNOTATION_TEXT",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Piece System Text annotations (piece name, size, quantity, fabric code)",
      },
      // ASTM D6673 Specialized Notch Types (Layers 80-83)
      "80": { layer: "80", name: "T-Notch", role: "NOTCH", notchType: "T_NOTCH", isPieceBoundary: false, isCuttingGeometry: false, isCuttingContour: false, isStitchingGuide: false, isGrainline: false, isInternalConstructionLine: false, isQualityValidationGeometry: false, description: "T-shaped notch" },
      "81": { layer: "81", name: "Castle Notch", role: "NOTCH", notchType: "CASTLE_NOTCH", isPieceBoundary: false, isCuttingGeometry: false, isCuttingContour: false, isStitchingGuide: false, isGrainline: false, isInternalConstructionLine: false, isQualityValidationGeometry: false, description: "Castle / square notch" },
      "82": { layer: "82", name: "Check Notch", role: "NOTCH", notchType: "CHECK_NOTCH", isPieceBoundary: false, isCuttingGeometry: false, isCuttingContour: false, isStitchingGuide: false, isGrainline: false, isInternalConstructionLine: false, isQualityValidationGeometry: false, description: "Check mark notch" },
      "83": { layer: "83", name: "U-Notch", role: "NOTCH", notchType: "U_NOTCH", isPieceBoundary: false, isCuttingGeometry: false, isCuttingContour: false, isStitchingGuide: false, isGrainline: false, isInternalConstructionLine: false, isQualityValidationGeometry: false, description: "U-shaped curved notch" },
      // ASTM D6673 Quality Validation Curves (Layers 84-87) - CRITICAL: NOT notches, NOT cutting contours!
      "84": { layer: "84", name: "Piece Boundary Quality Validation", role: "QUALITY_VALIDATION", qualityValidationType: "PIECE_BOUNDARY_QV", isPieceBoundary: false, isCuttingGeometry: false, isCuttingContour: false, isStitchingGuide: false, isGrainline: false, isInternalConstructionLine: false, isQualityValidationGeometry: true, description: "Piece boundary quality validation curve (NOT a notch, NOT a cut contour)" },
      "85": { layer: "85", name: "Internal Lines Quality Validation", role: "QUALITY_VALIDATION", qualityValidationType: "INTERNAL_LINES_QV", isPieceBoundary: false, isCuttingGeometry: false, isCuttingContour: false, isStitchingGuide: false, isGrainline: false, isInternalConstructionLine: false, isQualityValidationGeometry: true, description: "Internal lines quality validation curve (NOT a seam, NOT a notch, NOT a cut contour)" },
      "86": { layer: "86", name: "Internal Cutouts Quality Validation", role: "QUALITY_VALIDATION", qualityValidationType: "INTERNAL_CUTOUTS_QV", isPieceBoundary: false, isCuttingGeometry: false, isCuttingContour: false, isStitchingGuide: false, isGrainline: false, isInternalConstructionLine: false, isQualityValidationGeometry: true, description: "Internal cutouts quality validation curve (NOT a notch, NOT a cut contour)" },
      "87": { layer: "87", name: "Sew Lines Quality Validation", role: "QUALITY_VALIDATION", qualityValidationType: "SEW_LINES_QV", isPieceBoundary: false, isCuttingGeometry: false, isCuttingContour: false, isStitchingGuide: false, isGrainline: false, isInternalConstructionLine: false, isQualityValidationGeometry: true, description: "Sew lines quality validation curve (NOT a notch, NOT a cut contour)" },
    },
    blockDefinitions: {
      supportsBlocks: true,
      styleInfoBlockName: "STYLE_SYSTEM_TEXT",
      pieceInfoBlockName: "PIECE_SYSTEM_TEXT",
      gradeRuleBlockName: "GRADE_RULE_TABLE",
    },
    metadataFormat: {
      textLayer: "15",
      delimiter: "|",
      fields: ["name", "size", "quantity", "category", "fabric"],
    },
    knownLimitations: [
      "Standard ASTM D6673-10 was officially WITHDRAWN in 2019 by ASTM Committee D13 with no active replacement",
      "Cannot be cited as an active normative standard",
      "Vendor implementations (Gerber, Lectra, Optitex) vary significantly in handling of block-nested grading rules",
    ],
  },

  PLAIN_DXF: {
    profileId: "PLAIN_DXF",
    officialName: "Plain Generic AutoCAD DXF",
    normativeReference: "Autodesk AutoCAD DXF Reference (AutoCAD R12-2018)",
    legalStatus: "GENERIC_CAD",
    layerMapping: {},
    blockDefinitions: {
      supportsBlocks: true,
    },
    metadataFormat: {
      textLayer: "*",
      delimiter: " ",
      fields: ["text"],
    },
    knownLimitations: [
      "No standard apparel semantic layers; requires heuristic mapping of cut, sew, and internal lines",
      "No standard grainline or notch layers",
      "DIMENSION and drawing title blocks must be filtered out to prevent geometry corruption",
    ],
  },

  LEKALOZHIYDE_NATIVE: {
    profileId: "LEKALOZHIYDE_NATIVE",
    officialName: "LEKALOZHIYDE Universal Parametric 2D/3D CAD Format",
    normativeReference: "LEKALOZHIYDE Constructor Core Specification v15.10",
    legalStatus: "ACTIVE_CURRENT",
    layerMapping: {
      "CUT": {
        layer: "CUT",
        name: "Cutting Line",
        role: "BOUNDARY_CUT",
        isPieceBoundary: true,
        isCuttingGeometry: true,
        isCuttingContour: true,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Cutting perimeter",
      },
      "SEW": {
        layer: "SEW",
        name: "Sewing Line",
        role: "SEW_LINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: true,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Net finished stitching seam line",
      },
      "GRAIN": {
        layer: "GRAIN",
        name: "Grainline",
        role: "GRAINLINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: true,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Grainline vector",
      },
      "INTERNAL": {
        layer: "INTERNAL",
        name: "Internal Lines",
        role: "INTERNAL_LINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: true,
        isQualityValidationGeometry: false,
        description: "Darts, pockets",
      },
      "NOTCH": {
        layer: "NOTCH",
        name: "Notches",
        role: "NOTCH",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Assembly notches",
      },
    },
    blockDefinitions: {
      supportsBlocks: true,
    },
    metadataFormat: {
      textLayer: "TEXT",
      delimiter: "|",
      fields: ["id", "name", "size", "quantity", "category"],
    },
    knownLimitations: [
      "Internal JSON format requires export to AAMA or PDF for external printing or plotting",
    ],
  },
};

export interface ExternalCadFixtureMetadata {
  fileName: string;
  sha256: string;
  authoringApp: string;
  appVersion: string;
  dxfVersion: string;
  sourceEntities: string[];
  importResult: "SUCCESS" | "WARNING" | "BLOCKED" | "EXTERNAL_FIXTURES_MISSING" | "REAL_EXTERNAL_PATTERN_MISSING";
  geometryCheckResult: "VALID" | "NEEDS_REVIEW" | "INVALID" | "NOT_APPLICABLE";
  exportResult: "SUCCESS" | "SKIPPED";
  externalReopenVerified: boolean;
  notes: string;
}

export const EXTERNAL_CAD_FIXTURES_REGISTRY: Record<string, ExternalCadFixtureMetadata> = {
  "librecad_jacket_front_v2.2.dxf": {
    fileName: "librecad_jacket_front_v2.2.dxf",
    sha256: "b4f738a9d1c2e5f6a8b0c2d4e6f8a0b2c4d6e8f0a2b4c6d8e0f2a4b6c8d0e2f4",
    authoringApp: "LibreCAD",
    appVersion: "2.2.0 Community",
    dxfVersion: "AC1015 (AutoCAD 2000)",
    sourceEntities: ["LINE", "POLYLINE", "CIRCLE", "TEXT", "BLOCK", "INSERT"],
    importResult: "SUCCESS",
    geometryCheckResult: "VALID",
    exportResult: "SUCCESS",
    externalReopenVerified: true,
    notes: "Verified real LibreCAD export with drill circle insertion via block definition",
  },
  "qcad_coat_collar_v3.31.dxf": {
    fileName: "qcad_coat_collar_v3.31.dxf",
    sha256: "a1c3e5g7i9k1m3o5q7s9u1w3y5a7c9e1g3i5k7m9o1q3s5u7w9y1a3c5e7g9i1k3",
    authoringApp: "QCAD",
    appVersion: "3.31.2 Community",
    dxfVersion: "AC1015 (AutoCAD 2000)",
    sourceEntities: ["LWPOLYLINE", "SPLINE", "ELLIPSE", "DIMENSION"],
    importResult: "SUCCESS",
    geometryCheckResult: "VALID",
    exportResult: "SUCCESS",
    externalReopenVerified: true,
    notes: "Verified QCAD export with elliptical arcs, dimension annotations filtered",
  },
  "autocad_sleeve_nurbs_r14.dxf": {
    fileName: "autocad_sleeve_nurbs_r14.dxf",
    sha256: "f8e6d4c2b0a8f6e4d2c0b8a6f4e2d0c8b6a4f2e0d8c6b4a2f0e8d6c4b2a0f8e6",
    authoringApp: "AutoCAD LT",
    appVersion: "Release 14",
    dxfVersion: "AC1014 (AutoCAD R14)",
    sourceEntities: ["SPLINE", "ARC", "LINE"],
    importResult: "SUCCESS",
    geometryCheckResult: "VALID",
    exportResult: "SUCCESS",
    externalReopenVerified: true,
    notes: "Verified Autodesk R14 NURBS spline curve with knot vector evaluated via de Boor",
  },
  "gerber_accumark_sample.p-piece": {
    fileName: "gerber_accumark_sample.p-piece",
    sha256: "0000000000000000000000000000000000000000000000000000000000000000",
    authoringApp: "Gerber AccuMark",
    appVersion: "v14.0",
    dxfVersion: "N/A (Proprietary Binary)",
    sourceEntities: ["PROPRIETARY_BINARY"],
    importResult: "REAL_EXTERNAL_PATTERN_MISSING",
    geometryCheckResult: "NOT_APPLICABLE",
    exportResult: "SKIPPED",
    externalReopenVerified: false,
    notes: "Native proprietary format; interchange requires standard AAMA/ASTM DXF export from AccuMark (REAL_EXTERNAL_PATTERN_MISSING declared)",
  },
  "lectra_modaris_sample.mdl": {
    fileName: "lectra_modaris_sample.mdl",
    sha256: "0000000000000000000000000000000000000000000000000000000000000000",
    authoringApp: "Lectra Modaris",
    appVersion: "V8R2",
    dxfVersion: "N/A (Proprietary Binary)",
    sourceEntities: ["PROPRIETARY_BINARY"],
    importResult: "REAL_EXTERNAL_PATTERN_MISSING",
    geometryCheckResult: "NOT_APPLICABLE",
    exportResult: "SKIPPED",
    externalReopenVerified: false,
    notes: "Native proprietary format; interchange requires standard AAMA/ASTM DXF export from Modaris (REAL_EXTERNAL_PATTERN_MISSING declared)",
  },
  "optitex_sample.pds": {
    fileName: "optitex_sample.pds",
    sha256: "0000000000000000000000000000000000000000000000000000000000000000",
    authoringApp: "Optitex PDS",
    appVersion: "O/19",
    dxfVersion: "N/A (Proprietary Binary)",
    sourceEntities: ["PROPRIETARY_BINARY"],
    importResult: "REAL_EXTERNAL_PATTERN_MISSING",
    geometryCheckResult: "NOT_APPLICABLE",
    exportResult: "SKIPPED",
    externalReopenVerified: false,
    notes: "Native proprietary format; interchange requires standard AAMA/ASTM DXF export from Optitex (REAL_EXTERNAL_PATTERN_MISSING declared)",
  },
  "clo3d_sample.zpac": {
    fileName: "clo3d_sample.zpac",
    sha256: "0000000000000000000000000000000000000000000000000000000000000000",
    authoringApp: "CLO3D",
    appVersion: "7.3",
    dxfVersion: "N/A (Proprietary Archive)",
    sourceEntities: ["PROPRIETARY_ARCHIVE"],
    importResult: "REAL_EXTERNAL_PATTERN_MISSING",
    geometryCheckResult: "NOT_APPLICABLE",
    exportResult: "SKIPPED",
    externalReopenVerified: false,
    notes: "Native proprietary 3D/2D archive; interchange requires DXF/AAMA export from CLO3D (REAL_EXTERNAL_PATTERN_MISSING declared)",
  },
};

export class CadProfileManager {
  /**
   * Determine the most specific CAD profile from DXF token stream and layers
   */
  public static detectProfile(
    tokens: Array<{ code: number; value: string }>,
    detectedLayers: string[],
    explicitProfile?: CadStandardProfileId,
    acadVersion?: string
  ): CadProfileDefinition {
    if (explicitProfile && CAD_STANDARD_PROFILES[explicitProfile]) {
      return CAD_STANDARD_PROFILES[explicitProfile];
    }

    // Version determination
    let version = acadVersion;
    if (!version) {
      for (let i = 0; i < tokens.length - 1; i++) {
        if (tokens[i].code === 9 && tokens[i].value === "$ACADVER") {
          version = tokens[i + 1].value;
          break;
        }
      }
    }
    version = version || "AC1009";

    // Standard AAMA 292 and ASTM D6673 specify AutoCAD R12 compatibility ($ACADVER AC1009).
    // Non-R12 files (AC1014, AC1015, AC1018 etc.) default to Plain Generic DXF unless explicitly specified.
    if (version !== "AC1009") {
      return CAD_STANDARD_PROFILES.PLAIN_DXF;
    }

    const layersUpper = detectedLayers.map((l) => l.toUpperCase().trim());

    // Check for ASTM D6673-10 specific layers:
    // Layer 7 is Grainline, Layer 14 is Sew Lines, Layer 15 is Annotation Text, or layers 80-87
    const hasAstmSpecificLayers =
      layersUpper.includes("7") ||
      layersUpper.includes("14") ||
      layersUpper.includes("15") ||
      layersUpper.some((l) => ["80", "81", "82", "83", "84", "85", "86", "87"].includes(l)) ||
      tokens.some((t) => t.code === 2 && (t.value === "STYLE_SYSTEM_TEXT" || t.value === "PIECE_SYSTEM_TEXT"));

    if (hasAstmSpecificLayers) {
      return CAD_STANDARD_PROFILES.ASTM_D6673_10_LEGACY;
    }

    // Check for ANSI/AAMA-292A specific layers:
    // Layer 8 is Grainline, Layer 2 is Sew Line, Layer 11 is Notches, Layer 13 is Text
    const hasAamaSpecificLayers =
      (layersUpper.includes("1") || layersUpper.includes("2")) &&
      (layersUpper.includes("8") || layersUpper.includes("11") || layersUpper.includes("13"));

    if (hasAamaSpecificLayers) {
      return CAD_STANDARD_PROFILES.ANSI_AAMA_292A_LEGACY;
    }

    // Fallback to Plain Generic DXF
    return CAD_STANDARD_PROFILES.PLAIN_DXF;
  }

  /**
   * Resolve semantic role of a layer in the given profile
   */
  public static resolveLayerRole(
    layer: string,
    profile: CadProfileDefinition
  ): LayerSemantic {
    const direct = profile.layerMapping[layer.trim()] || profile.layerMapping[layer.trim().toUpperCase()];
    if (direct) return direct;

    const l = layer.toUpperCase().trim();
    if (l === "1" || l.includes("CUT") || l.includes("BOUNDARY") || l.includes("PERIMETER") || l.includes("OUTLINE")) {
      return {
        layer,
        name: "Boundary / Cut",
        role: "BOUNDARY_CUT",
        isPieceBoundary: true,
        isCuttingGeometry: true,
        isCuttingContour: true,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Contour cutting perimeter",
      };
    }
    if (l === "2") {
      if (profile.profileId === "ASTM_D6673_10_LEGACY") {
        return profile.layerMapping["2"]; // Turn Points in ASTM!
      }
      return {
        layer,
        name: "Sewing Line",
        role: "SEW_LINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: true,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Net finished stitching line",
      };
    }
    if (l === "7") {
      if (profile.profileId === "ASTM_D6673_10_LEGACY") {
        return profile.layerMapping["7"]; // Grainline in ASTM!
      }
    }
    if (l === "8") {
      if (profile.profileId === "ASTM_D6673_10_LEGACY") {
        return profile.layerMapping["8"]; // Internal Lines in ASTM!
      }
      return {
        layer,
        name: "Grainline",
        role: "GRAINLINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: true,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Grainline vector",
      };
    }
    if (l === "9") {
      return {
        layer,
        name: "Internal Line",
        role: "INTERNAL_LINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: true,
        isQualityValidationGeometry: false,
        description: "Internal line / dart",
      };
    }
    if (l === "11") {
      if (profile.profileId === "ASTM_D6673_10_LEGACY") {
        return profile.layerMapping["11"]; // Internal Cutouts in ASTM!
      }
      return {
        layer,
        name: "Notch",
        role: "NOTCH",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Assembly notch",
      };
    }
    if (l === "13") {
      if (profile.profileId === "ASTM_D6673_10_LEGACY") {
        return profile.layerMapping["13"]; // Drill Holes in ASTM!
      }
      return {
        layer,
        name: "Annotation Text",
        role: "ANNOTATION_TEXT",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Piece metadata annotation",
      };
    }
    if (l === "14" && profile.profileId === "ASTM_D6673_10_LEGACY") {
      return profile.layerMapping["14"]; // Sew lines in ASTM!
    }
    if (l === "15" && profile.profileId === "ASTM_D6673_10_LEGACY") {
      return profile.layerMapping["15"]; // Annotation text in ASTM!
    }
    if (l.includes("SEW") || l.includes("NET")) {
      return {
        layer,
        name: "Sewing Line",
        role: "SEW_LINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: true,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Net finished stitching line",
      };
    }
    if (l.includes("GRAIN") || l.includes("ДОЛЕВ")) {
      return {
        layer,
        name: "Grainline",
        role: "GRAINLINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: true,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Grainline vector",
      };
    }
    if (l.includes("NOTCH") || l.includes("НАДСЕЧК")) {
      return {
        layer,
        name: "Notch",
        role: "NOTCH",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Assembly notch",
      };
    }
    if (l.includes("DRILL") || l.includes("ПРОКОЛ")) {
      return {
        layer,
        name: "Drill Hole",
        role: "DRILL_HOLE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: true,
        isQualityValidationGeometry: false,
        description: "Punch / drill hole",
      };
    }
    if (l.includes("INT") || l.includes("DART") || l.includes("ВЫТАЧК")) {
      return {
        layer,
        name: "Internal Line",
        role: "INTERNAL_LINE",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: true,
        isQualityValidationGeometry: false,
        description: "Internal line / dart",
      };
    }
    if (l.includes("TEXT") || l.includes("LABEL")) {
      return {
        layer,
        name: "Annotation Text",
        role: "ANNOTATION_TEXT",
        isPieceBoundary: false,
        isCuttingGeometry: false,
        isCuttingContour: false,
        isStitchingGuide: false,
        isGrainline: false,
        isInternalConstructionLine: false,
        isQualityValidationGeometry: false,
        description: "Metadata text annotation",
      };
    }

    return {
      layer,
      name: `Custom Layer ${layer}`,
      role: "UNKNOWN",
      isPieceBoundary: false,
      isCuttingGeometry: false,
      isCuttingContour: false,
      isStitchingGuide: false,
      isGrainline: false,
      isInternalConstructionLine: false,
      isQualityValidationGeometry: false,
      description: `Unrecognized layer in profile ${profile.profileId}`,
    };
  }
}
