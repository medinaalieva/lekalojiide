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
    | "UNKNOWN";
  isCuttingContour: boolean;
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
        isCuttingContour: true,
        description: "Cutting perimeter with seam allowance included",
      },
      "2": {
        layer: "2",
        name: "SEW",
        role: "SEW_LINE",
        isCuttingContour: true,
        description: "Finished sewing line (base net contour)",
      },
      "8": {
        layer: "8",
        name: "GRAIN",
        role: "GRAINLINE",
        isCuttingContour: false,
        description: "Grainline vector (fabric warp line)",
      },
      "9": {
        layer: "9",
        name: "INTERNAL",
        role: "INTERNAL_LINE",
        isCuttingContour: false,
        description: "Internal lines, darts, pockets, fold lines",
      },
      "11": {
        layer: "11",
        name: "NOTCH",
        role: "NOTCH",
        isCuttingContour: false,
        description: "Assembly notches (points or slit lines)",
      },
      "13": {
        layer: "13",
        name: "TEXT",
        role: "ANNOTATION_TEXT",
        isCuttingContour: false,
        description: "Piece metadata annotation (Piece Name | Size | Quantity)",
      },
      "14": {
        layer: "14",
        name: "PLAID",
        role: "PLAID_REF",
        isCuttingContour: false,
        description: "Plaid match repeat line",
      },
      "15": {
        layer: "15",
        name: "STRIPE",
        role: "STRIPE_REF",
        isCuttingContour: false,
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
        isCuttingContour: true,
        description: "Piece boundary (outer cut edge of the pattern piece)",
      },
      "2": {
        layer: "2",
        name: "Turn Points",
        role: "TURN_POINT",
        isCuttingContour: false,
        description: "Turn points (sharp corner polygon vertices marking change of direction)",
      },
      "3": {
        layer: "3",
        name: "Curve Points",
        role: "CURVE_POINT",
        isCuttingContour: false,
        description: "Curve points (intermediate vertices along smooth curves)",
      },
      "4": {
        layer: "4",
        name: "Notches",
        role: "NOTCH",
        isCuttingContour: false,
        description: "Assembly notches along boundary or sew line",
      },
      "5": {
        layer: "5",
        name: "Grade Reference",
        role: "GRADE_REFERENCE",
        isCuttingContour: false,
        description: "Grade reference point / origin vector for size grading increments",
      },
      "6": {
        layer: "6",
        name: "Mirror Line",
        role: "MIRROR_LINE",
        isCuttingContour: false,
        description: "Mirror line for half-pieces (symmetry fold line)",
      },
      "7": {
        layer: "7",
        name: "Grainline",
        role: "GRAINLINE",
        isCuttingContour: false,
        description: "Fabric grainline vector (warp direction)",
      },
      "8": {
        layer: "8",
        name: "Internal Lines",
        role: "INTERNAL_LINE",
        isCuttingContour: false,
        description: "Internal lines, darts, pocket placement lines",
      },
      "9": {
        layer: "9",
        name: "Stripe Reference",
        role: "STRIPE_REF",
        isCuttingContour: false,
        description: "Stripe match reference line",
      },
      "10": {
        layer: "10",
        name: "Plaid Reference",
        role: "PLAID_REF",
        isCuttingContour: false,
        description: "Plaid match reference line",
      },
      "11": {
        layer: "11",
        name: "Internal Cutouts",
        role: "INTERNAL_CUTOUT",
        isCuttingContour: false,
        description: "Internal cutouts, buttonholes, windows in fabric",
      },
      "13": {
        layer: "13",
        name: "Drill Holes",
        role: "DRILL_HOLE",
        isCuttingContour: false,
        description: "Drill holes / punch marks for dart apex or button attachment",
      },
      "14": {
        layer: "14",
        name: "Sew Lines",
        role: "SEW_LINE",
        isCuttingContour: true,
        description: "Finished stitching seam lines (inside the boundary)",
      },
      "15": {
        layer: "15",
        name: "Annotation Text",
        role: "ANNOTATION_TEXT",
        isCuttingContour: false,
        description: "Piece System Text annotations (piece name, size, quantity, fabric code)",
      },
      // ASTM D6673 Specific Notch Types (Layers 80-87)
      "80": { layer: "80", name: "Slit Notch", role: "NOTCH", isCuttingContour: false, description: "Slit notch" },
      "81": { layer: "81", name: "T-Notch", role: "NOTCH", isCuttingContour: false, description: "T-shaped notch" },
      "82": { layer: "82", name: "V-Notch", role: "NOTCH", isCuttingContour: false, description: "V-shaped notch" },
      "83": { layer: "83", name: "Castle Notch", role: "NOTCH", isCuttingContour: false, description: "Castle / square notch" },
      "84": { layer: "84", name: "U-Notch", role: "NOTCH", isCuttingContour: false, description: "U-shaped curved notch" },
      "85": { layer: "85", name: "Check Notch", role: "NOTCH", isCuttingContour: false, description: "Check mark notch" },
      "86": { layer: "86", name: "Reverse V-Notch", role: "NOTCH", isCuttingContour: false, description: "Reverse V-notch" },
      "87": { layer: "87", name: "Drill Marker", role: "DRILL_HOLE", isCuttingContour: false, description: "Drill / Awl hole marker" },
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
      "CUT": { layer: "CUT", name: "Cutting Line", role: "BOUNDARY_CUT", isCuttingContour: true, description: "Cutting perimeter" },
      "SEW": { layer: "SEW", name: "Sewing Line", role: "SEW_LINE", isCuttingContour: true, description: "Net seam line" },
      "GRAIN": { layer: "GRAIN", name: "Grainline", role: "GRAINLINE", isCuttingContour: false, description: "Grainline vector" },
      "INTERNAL": { layer: "INTERNAL", name: "Internal Lines", role: "INTERNAL_LINE", isCuttingContour: false, description: "Darts, pockets" },
      "NOTCH": { layer: "NOTCH", name: "Notches", role: "NOTCH", isCuttingContour: false, description: "Assembly notches" },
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
        isCuttingContour: true,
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
        isCuttingContour: true,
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
        isCuttingContour: false,
        description: "Grainline vector",
      };
    }
    if (l === "9") {
      return {
        layer,
        name: "Internal Line",
        role: "INTERNAL_LINE",
        isCuttingContour: false,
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
        isCuttingContour: false,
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
        isCuttingContour: false,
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
        isCuttingContour: true,
        description: "Net finished stitching line",
      };
    }
    if (l.includes("GRAIN") || l.includes("ДОЛЕВ")) {
      return {
        layer,
        name: "Grainline",
        role: "GRAINLINE",
        isCuttingContour: false,
        description: "Grainline vector",
      };
    }
    if (l.includes("NOTCH") || l.includes("НАДСЕЧК")) {
      return {
        layer,
        name: "Notch",
        role: "NOTCH",
        isCuttingContour: false,
        description: "Assembly notch",
      };
    }
    if (l.includes("DRILL") || l.includes("ПРОКОЛ")) {
      return {
        layer,
        name: "Drill Hole",
        role: "DRILL_HOLE",
        isCuttingContour: false,
        description: "Punch / drill hole",
      };
    }
    if (l.includes("INT") || l.includes("DART") || l.includes("ВЫТАЧК")) {
      return {
        layer,
        name: "Internal Line",
        role: "INTERNAL_LINE",
        isCuttingContour: false,
        description: "Internal line / dart",
      };
    }
    if (l.includes("TEXT") || l.includes("LABEL")) {
      return {
        layer,
        name: "Annotation Text",
        role: "ANNOTATION_TEXT",
        isCuttingContour: false,
        description: "Metadata text annotation",
      };
    }

    return {
      layer,
      name: `Custom Layer ${layer}`,
      role: "UNKNOWN",
      isCuttingContour: false,
      description: `Unrecognized layer in profile ${profile.profileId}`,
    };
  }
}
