/**
 * Stage 23 — Physical Fabric Material Presets for XPBD Cloth Simulation
 * All properties use SI / textile industry units:
 * - densityGsm: areal mass in g/m²
 * - thicknessMm: fabric thickness in mm
 * - stretchStiffness: [0.05..1.0] resistance to warp/weft extension
 * - bendStiffness: [0.02..1.0] resistance to out-of-plane folding/draping
 * - shearStiffness: [0.05..1.0] resistance to bias/diagonal distortion
 * - elasticity: [0.01..0.60] recoverable stretch ratio (higher for knits)
 * - frictionCoeff: [0.10..0.90] Coulomb friction against avatar body
 * - damping: [0.01..0.15] internal aerodynamic & structural velocity damping
 */

export type FabricMaterialCode =
  | "COTTON"
  | "KNIT"
  | "DENIM"
  | "SILK"
  | "WOOL"
  | "COAT_WOOL";

export interface FabricPhysicalProperties {
  code: FabricMaterialCode;
  name: string;
  nameRu: string;
  category: string;
  description: string;
  densityGsm: number;
  thicknessMm: number;
  stretchStiffness: number;
  bendStiffness: number;
  shearStiffness: number;
  elasticity: number;
  frictionCoeff: number;
  damping: number;
  roughness: number;
  colorHex: string;
}

export const FABRIC_MATERIAL_PRESETS: Record<FabricMaterialCode, FabricPhysicalProperties> = {
  COTTON: {
    code: "COTTON",
    name: "Cotton Poplin",
    nameRu: "Хлопок (поплин / сорочечный)",
    category: "WOVEN",
    description: "Умеренно плотная хлопковая ткань с чёткими складками и низкой растяжимостью.",
    densityGsm: 145,
    thicknessMm: 0.35,
    stretchStiffness: 0.88,
    bendStiffness: 0.38,
    shearStiffness: 0.65,
    elasticity: 0.04,
    frictionCoeff: 0.45,
    damping: 0.035,
    roughness: 0.88,
    colorHex: "#D9CFC3",
  },
  KNIT: {
    code: "KNIT",
    name: "Jersey Knit",
    nameRu: "Трикотаж (джерси / кулирка)",
    category: "KNIT",
    description: "Эластичное трикотажное полотно с мягкой драпировкой и высокой растяжимостью по фигуре.",
    densityGsm: 190,
    thicknessMm: 0.60,
    stretchStiffness: 0.34,
    bendStiffness: 0.22,
    shearStiffness: 0.30,
    elasticity: 0.35,
    frictionCoeff: 0.50,
    damping: 0.045,
    roughness: 0.90,
    colorHex: "#C9A7A2",
  },
  DENIM: {
    code: "DENIM",
    name: "Denim 12oz",
    nameRu: "Деним (джинса 12 oz)",
    category: "WOVEN_HEAVY",
    description: "Плотная саржевая ткань с высокой жёсткостью на изгиб и растяжение, держит архитектурную форму.",
    densityGsm: 340,
    thicknessMm: 1.05,
    stretchStiffness: 0.96,
    bendStiffness: 0.78,
    shearStiffness: 0.86,
    elasticity: 0.02,
    frictionCoeff: 0.65,
    damping: 0.055,
    roughness: 0.92,
    colorHex: "#4A627A",
  },
  SILK: {
    code: "SILK",
    name: "Silk Crepe",
    nameRu: "Шёлк (крепдешин / атлас)",
    category: "WOVEN_LIGHT",
    description: "Лёгкая струящаяся ткань с минимальной жёсткостью на изгиб и низким трением о тело.",
    densityGsm: 75,
    thicknessMm: 0.18,
    stretchStiffness: 0.78,
    bendStiffness: 0.07,
    shearStiffness: 0.22,
    elasticity: 0.06,
    frictionCoeff: 0.20,
    damping: 0.020,
    roughness: 0.42,
    colorHex: "#D8B4A6",
  },
  WOOL: {
    code: "WOOL",
    name: "Suiting Wool",
    nameRu: "Шерсть (костюмная)",
    category: "WOVEN_MEDIUM",
    description: "Костюмная шерсть средней плотности с упругой посадкой и мягкой формоустойчивостью.",
    densityGsm: 260,
    thicknessMm: 0.80,
    stretchStiffness: 0.84,
    bendStiffness: 0.56,
    shearStiffness: 0.68,
    elasticity: 0.08,
    frictionCoeff: 0.58,
    damping: 0.045,
    roughness: 0.89,
    colorHex: "#7A6F68",
  },
  COAT_WOOL: {
    code: "COAT_WOOL",
    name: "Coat Wool Melton",
    nameRu: "Пальтовая ткань (драп / шерсть)",
    category: "OUTERWEAR_HEAVY",
    description: "Тяжёлая толстая пальтовая ткань с максимальной жёсткостью на изгиб и высоким сопротивлением деформации.",
    densityGsm: 480,
    thicknessMm: 2.20,
    stretchStiffness: 0.95,
    bendStiffness: 0.92,
    shearStiffness: 0.88,
    elasticity: 0.03,
    frictionCoeff: 0.70,
    damping: 0.065,
    roughness: 0.94,
    colorHex: "#5C4D46",
  },
};

export function listFabricMaterialPresets(): FabricPhysicalProperties[] {
  return Object.values(FABRIC_MATERIAL_PRESETS);
}

export function resolveFabricMaterial(
  code?: string | null,
  overrides?: Partial<FabricPhysicalProperties> | null
): FabricPhysicalProperties {
  const normalized = (code || "COTTON").toUpperCase() as FabricMaterialCode;
  const base = FABRIC_MATERIAL_PRESETS[normalized] || FABRIC_MATERIAL_PRESETS.COTTON;
  if (!overrides) return { ...base };

  return {
    ...base,
    densityGsm: clamp(overrides.densityGsm ?? base.densityGsm, 30, 900),
    thicknessMm: clamp(overrides.thicknessMm ?? base.thicknessMm, 0.08, 6.0),
    stretchStiffness: clamp(overrides.stretchStiffness ?? base.stretchStiffness, 0.05, 1.0),
    bendStiffness: clamp(overrides.bendStiffness ?? base.bendStiffness, 0.02, 1.0),
    shearStiffness: clamp(overrides.shearStiffness ?? base.shearStiffness, 0.05, 1.0),
    elasticity: clamp(overrides.elasticity ?? base.elasticity, 0.01, 0.65),
    frictionCoeff: clamp(overrides.frictionCoeff ?? base.frictionCoeff, 0.05, 0.95),
    damping: clamp(overrides.damping ?? base.damping, 0.005, 0.25),
    roughness: clamp(overrides.roughness ?? base.roughness, 0.1, 1.0),
    colorHex: overrides.colorHex || base.colorHex,
  };
}

/**
 * Convert normalized textile stiffness [0..1] into XPBD compliance alpha (m/N).
 * Lower compliance = stiffer constraint.
 */
export function computeXpbdCompliance(material: FabricPhysicalProperties) {
  // Stretch: stiff woven (~1e-6), stretchy knit (~2.5e-3)
  const stretchFactor = Math.max(0.01, 1.0 - material.stretchStiffness);
  const stretchCompliance = 1e-6 + Math.pow(stretchFactor, 2.2) * 3.2e-3 * (1 + material.elasticity * 2.5);

  // Shear: diagonal distortion resistance
  const shearFactor = Math.max(0.01, 1.0 - material.shearStiffness);
  const shearCompliance = 2e-5 + Math.pow(shearFactor, 2.0) * 8.0e-3;

  // Bend: silk drapes freely (high compliance), coat wool resists folding (low compliance)
  const bendFactor = Math.max(0.01, 1.0 - material.bendStiffness);
  const bendCompliance = 5e-5 + Math.pow(bendFactor, 2.4) * 6.5e-2;

  return {
    stretchCompliance,
    shearCompliance,
    bendCompliance,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
