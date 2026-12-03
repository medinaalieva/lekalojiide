/**
 * LEKALOZHIYDE — Unified Measurement System (STAGE 19)
 * Measurement field catalog, 7 garment categories, GOST 17522-72 / 31396-2009 presets,
 * unit conversion (MM <-> CM), and category-dependent anthropometric validation.
 *
 * Canonical internal unit: MILLIMETERS (mm).
 */

export type MeasurementCategoryCode =
  | "SKIRT"
  | "TROUSERS"
  | "BODICE"
  | "SLEEVE"
  | "DRESS"
  | "JACKET"
  | "COAT";

export type MeasurementUnitCode = "MM" | "CM";

export interface MeasurementFieldSpec {
  key: string;
  gostCode: string;
  label: string;
  description: string;
  minMm: number;
  maxMm: number;
  defaultMm: number;
  group: "HEIGHT" | "GIRTH" | "LENGTH" | "WIDTH" | "ARM" | "LEG";
}

export interface MeasurementCategorySpec {
  code: MeasurementCategoryCode;
  label: string;
  description: string;
  requiredFields: string[];
  optionalFields: string[];
}

export interface MeasurementPreset {
  id: string;
  label: string;
  sizeCode: string;
  heightGroup: string;
  gender: "FEMALE";
  bodyType: "STANDARD";
  measurementsMm: Record<string, number>;
}

export interface CategoryValidationResult {
  valid: boolean;
  category: MeasurementCategoryCode;
  missingFields: Array<{ key: string; gostCode: string; label: string }>;
  errors: string[];
  warnings: string[];
}

/**
 * Canonical measurement catalog (stored in millimeters)
 */
export const MEASUREMENT_FIELDS: Record<string, MeasurementFieldSpec> = {
  heightMm: {
    key: "heightMm",
    gostCode: "Р",
    label: "Рост",
    description: "Рост фигуры без обуви от макушки до пола",
    minMm: 1350,
    maxMm: 2050,
    defaultMm: 1680,
    group: "HEIGHT",
  },
  chestHalfGirthMm: {
    key: "chestHalfGirthMm",
    gostCode: "Сг",
    label: "Полуобхват груди (Сг III)",
    description: "Половина полного обхвата груди по выступающим точкам",
    minMm: 360,
    maxMm: 750,
    defaultMm: 440,
    group: "GIRTH",
  },
  waistHalfGirthMm: {
    key: "waistHalfGirthMm",
    gostCode: "Ст",
    label: "Полуобхват талии",
    description: "Половина обхвата талии по самому узкому месту туловища",
    minMm: 250,
    maxMm: 650,
    defaultMm: 340,
    group: "GIRTH",
  },
  hipHalfGirthMm: {
    key: "hipHalfGirthMm",
    gostCode: "Сб",
    label: "Полуобхват бёдер",
    description: "Половина обхвата бёдер по наиболее выступающим точкам ягодиц с учётом выступа живота",
    minMm: 350,
    maxMm: 850,
    defaultMm: 480,
    group: "GIRTH",
  },
  neckHalfGirthMm: {
    key: "neckHalfGirthMm",
    gostCode: "Сш",
    label: "Полуобхват шеи",
    description: "Половина обхвата основания шеи над яремной впадиной",
    minMm: 140,
    maxMm: 260,
    defaultMm: 180,
    group: "GIRTH",
  },
  backWaistLengthMm: {
    key: "backWaistLengthMm",
    gostCode: "Дтс",
    label: "Длина спины до талии",
    description: "От 7-го шейного позвонка до линии талии",
    minMm: 300,
    maxMm: 550,
    defaultMm: 400,
    group: "LENGTH",
  },
  frontWaistLengthMm: {
    key: "frontWaistLengthMm",
    gostCode: "Дтп",
    label: "Длина переда до талии",
    description: "От высшей точки плечевого шва через выступающую точку груди до талии",
    minMm: 320,
    maxMm: 580,
    defaultMm: 430,
    group: "LENGTH",
  },
  hipHeightMm: {
    key: "hipHeightMm",
    gostCode: "Вб",
    label: "Высота бёдер",
    description: "Расстояние от линии талии до линии бёдер (ориентир: 0.5·Дтс − 10 мм)",
    minMm: 120,
    maxMm: 300,
    defaultMm: 190,
    group: "LENGTH",
  },
  backWidthMm: {
    key: "backWidthMm",
    gostCode: "Шс",
    label: "Ширина спины (полуширина)",
    description: "Половина ширины спины между задними углами подмышечных впадин",
    minMm: 130,
    maxMm: 260,
    defaultMm: 175,
    group: "WIDTH",
  },
  chestWidthMm: {
    key: "chestWidthMm",
    gostCode: "Шг",
    label: "Ширина груди (полуширина)",
    description: "Половина ширины груди над основанием грудных желёз",
    minMm: 130,
    maxMm: 270,
    defaultMm: 168,
    group: "WIDTH",
  },
  shoulderWidthMm: {
    key: "shoulderWidthMm",
    gostCode: "Шп",
    label: "Ширина плечевого ската",
    description: "От основания шеи до плечевой точки",
    minMm: 95,
    maxMm: 180,
    defaultMm: 130,
    group: "WIDTH",
  },
  bustHeightMm: {
    key: "bustHeightMm",
    gostCode: "Вг",
    label: "Высота груди",
    description: "От высшей точки плечевого шва до выступающей точки груди",
    minMm: 200,
    maxMm: 380,
    defaultMm: 260,
    group: "LENGTH",
  },
  bustCenterMm: {
    key: "bustCenterMm",
    gostCode: "Цг",
    label: "Центр груди (половина)",
    description: "Половина расстояния между выступающими точками грудных желёз",
    minMm: 70,
    maxMm: 145,
    defaultMm: 96,
    group: "WIDTH",
  },
  sleeveLengthMm: {
    key: "sleeveLengthMm",
    gostCode: "Друк",
    label: "Длина рукава",
    description: "От плечевой точки по слегка согнутой руке до запястья",
    minMm: 450,
    maxMm: 750,
    defaultMm: 590,
    group: "ARM",
  },
  upperArmGirthMm: {
    key: "upperArmGirthMm",
    gostCode: "Оп",
    label: "Обхват плеча",
    description: "Полный обхват руки на уровне подмышечной впадины",
    minMm: 210,
    maxMm: 480,
    defaultMm: 275,
    group: "ARM",
  },
  wristGirthMm: {
    key: "wristGirthMm",
    gostCode: "Озап",
    label: "Обхват запястья",
    description: "Полный обхват лучезапястного сустава",
    minMm: 120,
    maxMm: 240,
    defaultMm: 155,
    group: "ARM",
  },
  skirtLengthMm: {
    key: "skirtLengthMm",
    gostCode: "Дизд",
    label: "Длина юбки",
    description: "От линии талии вниз до желаемого уровня низа юбки",
    minMm: 300,
    maxMm: 1200,
    defaultMm: 650,
    group: "LENGTH",
  },
  trouserLengthMm: {
    key: "trouserLengthMm",
    gostCode: "Дбр",
    label: "Длина брюк по боку",
    description: "От линии талии по боковой поверхности бедра до пола / низа брюк",
    minMm: 750,
    maxMm: 1250,
    defaultMm: 1030,
    group: "LEG",
  },
  inseamLengthMm: {
    key: "inseamLengthMm",
    gostCode: "Дш",
    label: "Длина шага (внутренний шов)",
    description: "По внутренней поверхности ноги от промежности до низа брюк",
    minMm: 550,
    maxMm: 980,
    defaultMm: 780,
    group: "LEG",
  },
  seatDepthMm: {
    key: "seatDepthMm",
    gostCode: "Вс",
    label: "Высота сидения",
    description: "От линии талии до плоскости сидения в положении сидя",
    minMm: 200,
    maxMm: 360,
    defaultMm: 255,
    group: "LEG",
  },
  thighGirthMm: {
    key: "thighGirthMm",
    gostCode: "Обед",
    label: "Обхват бедра (одной ноги)",
    description: "Полный обхват ноги в самой широкой верхней части под ягодичной складкой",
    minMm: 420,
    maxMm: 820,
    defaultMm: 550,
    group: "LEG",
  },
  kneeGirthMm: {
    key: "kneeGirthMm",
    gostCode: "Окол",
    label: "Обхват колена",
    description: "Полный обхват ноги на уровне коленной чашечки",
    minMm: 290,
    maxMm: 540,
    defaultMm: 360,
    group: "LEG",
  },
  dressLengthMm: {
    key: "dressLengthMm",
    gostCode: "Дпл",
    label: "Длина платья",
    description: "От 7-го шейного позвонка вдоль спины до линии низа платья",
    minMm: 750,
    maxMm: 1550,
    defaultMm: 1050,
    group: "LENGTH",
  },
  jacketLengthMm: {
    key: "jacketLengthMm",
    gostCode: "Джак",
    label: "Длина жакета",
    description: "От 7-го шейного позвонка до линии низа жакета",
    minMm: 450,
    maxMm: 900,
    defaultMm: 640,
    group: "LENGTH",
  },
  coatLengthMm: {
    key: "coatLengthMm",
    gostCode: "Дпал",
    label: "Длина пальто",
    description: "От 7-го шейного позвонка до линии низа пальто",
    minMm: 800,
    maxMm: 1450,
    defaultMm: 1120,
    group: "LENGTH",
  },
};

/**
 * 7 garment categories with category-dependent required and optional measurements
 */
export const MEASUREMENT_CATEGORIES: Record<MeasurementCategoryCode, MeasurementCategorySpec> = {
  SKIRT: {
    code: "SKIRT",
    label: "Юбки",
    description: "Прямые, зауженные, расклешённые и конические юбки",
    requiredFields: [
      "waistHalfGirthMm",
      "hipHalfGirthMm",
      "backWaistLengthMm",
      "hipHeightMm",
      "skirtLengthMm",
    ],
    optionalFields: ["heightMm"],
  },
  TROUSERS: {
    code: "TROUSERS",
    label: "Брюки",
    description: "Классические прямые, зауженные и широкие брюки",
    requiredFields: [
      "waistHalfGirthMm",
      "hipHalfGirthMm",
      "seatDepthMm",
      "trouserLengthMm",
      "inseamLengthMm",
      "thighGirthMm",
    ],
    optionalFields: ["hipHeightMm", "kneeGirthMm", "heightMm"],
  },
  BODICE: {
    code: "BODICE",
    label: "Лиф (базовая основа)",
    description: "Плечевая базовая основа полочки и спинки для блузок, топов и платьев",
    requiredFields: [
      "chestHalfGirthMm",
      "waistHalfGirthMm",
      "hipHalfGirthMm",
      "neckHalfGirthMm",
      "backWidthMm",
      "chestWidthMm",
      "shoulderWidthMm",
      "backWaistLengthMm",
      "frontWaistLengthMm",
      "bustHeightMm",
      "bustCenterMm",
    ],
    optionalFields: ["hipHeightMm", "heightMm"],
  },
  SLEEVE: {
    code: "SLEEVE",
    label: "Рукава",
    description: "Втачной одношовный, двухшовный, рубашечный и реглан рукава",
    requiredFields: [
      "sleeveLengthMm",
      "upperArmGirthMm",
      "wristGirthMm",
      "shoulderWidthMm",
    ],
    optionalFields: ["chestHalfGirthMm", "backWaistLengthMm"],
  },
  DRESS: {
    code: "DRESS",
    label: "Платья",
    description: "Цельнокроеные и отрезные по талии платья",
    requiredFields: [
      "chestHalfGirthMm",
      "waistHalfGirthMm",
      "hipHalfGirthMm",
      "neckHalfGirthMm",
      "backWidthMm",
      "chestWidthMm",
      "shoulderWidthMm",
      "backWaistLengthMm",
      "frontWaistLengthMm",
      "bustHeightMm",
      "bustCenterMm",
      "hipHeightMm",
      "dressLengthMm",
    ],
    optionalFields: ["sleeveLengthMm", "upperArmGirthMm", "wristGirthMm", "heightMm"],
  },
  JACKET: {
    code: "JACKET",
    label: "Жакеты",
    description: "Приталенные и прямые жакеты и пиджаки с втачным рукавом",
    requiredFields: [
      "chestHalfGirthMm",
      "waistHalfGirthMm",
      "hipHalfGirthMm",
      "neckHalfGirthMm",
      "backWidthMm",
      "chestWidthMm",
      "shoulderWidthMm",
      "backWaistLengthMm",
      "frontWaistLengthMm",
      "bustHeightMm",
      "bustCenterMm",
      "hipHeightMm",
      "sleeveLengthMm",
      "upperArmGirthMm",
      "wristGirthMm",
      "jacketLengthMm",
    ],
    optionalFields: ["heightMm"],
  },
  COAT: {
    code: "COAT",
    label: "Пальто",
    description: "Демисезонные и зимние пальто с подкладкой и прибавками на пакет",
    requiredFields: [
      "chestHalfGirthMm",
      "waistHalfGirthMm",
      "hipHalfGirthMm",
      "neckHalfGirthMm",
      "backWidthMm",
      "chestWidthMm",
      "shoulderWidthMm",
      "backWaistLengthMm",
      "frontWaistLengthMm",
      "bustHeightMm",
      "bustCenterMm",
      "hipHeightMm",
      "sleeveLengthMm",
      "upperArmGirthMm",
      "wristGirthMm",
      "coatLengthMm",
    ],
    optionalFields: ["heightMm"],
  },
};

/**
 * Standard GOST 17522-72 / 31396-2009 presets for women (height 164-170 cm)
 */
export const GOST_FEMALE_PRESETS: MeasurementPreset[] = [
  {
    id: "gost-f-42-164",
    label: "Типовая ГОСТ 42 (рост 164–170)",
    sizeCode: "42",
    heightGroup: "164-170",
    gender: "FEMALE",
    bodyType: "STANDARD",
    measurementsMm: {
      heightMm: 1660,
      chestHalfGirthMm: 420,
      waistHalfGirthMm: 320,
      hipHalfGirthMm: 460,
      neckHalfGirthMm: 175,
      backWaistLengthMm: 396,
      frontWaistLengthMm: 424,
      hipHeightMm: 188,
      backWidthMm: 170,
      chestWidthMm: 163,
      shoulderWidthMm: 127,
      bustHeightMm: 255,
      bustCenterMm: 93,
      sleeveLengthMm: 585,
      upperArmGirthMm: 264,
      wristGirthMm: 152,
      skirtLengthMm: 640,
      trouserLengthMm: 1020,
      inseamLengthMm: 775,
      seatDepthMm: 250,
      thighGirthMm: 530,
      kneeGirthMm: 350,
      dressLengthMm: 1030,
      jacketLengthMm: 630,
      coatLengthMm: 1100,
    },
  },
  {
    id: "gost-f-44-164",
    label: "Типовая ГОСТ 44 (рост 164–170) — Базовая",
    sizeCode: "44",
    heightGroup: "164-170",
    gender: "FEMALE",
    bodyType: "STANDARD",
    measurementsMm: {
      heightMm: 1680,
      chestHalfGirthMm: 440,
      waistHalfGirthMm: 340,
      hipHalfGirthMm: 480,
      neckHalfGirthMm: 180,
      backWaistLengthMm: 400,
      frontWaistLengthMm: 430,
      hipHeightMm: 190,
      backWidthMm: 175,
      chestWidthMm: 168,
      shoulderWidthMm: 130,
      bustHeightMm: 260,
      bustCenterMm: 96,
      sleeveLengthMm: 590,
      upperArmGirthMm: 275,
      wristGirthMm: 155,
      skirtLengthMm: 650,
      trouserLengthMm: 1030,
      inseamLengthMm: 780,
      seatDepthMm: 255,
      thighGirthMm: 550,
      kneeGirthMm: 360,
      dressLengthMm: 1050,
      jacketLengthMm: 640,
      coatLengthMm: 1120,
    },
  },
  {
    id: "gost-f-46-164",
    label: "Типовая ГОСТ 46 (рост 164–170)",
    sizeCode: "46",
    heightGroup: "164-170",
    gender: "FEMALE",
    bodyType: "STANDARD",
    measurementsMm: {
      heightMm: 1680,
      chestHalfGirthMm: 460,
      waistHalfGirthMm: 360,
      hipHalfGirthMm: 500,
      neckHalfGirthMm: 184,
      backWaistLengthMm: 404,
      frontWaistLengthMm: 436,
      hipHeightMm: 192,
      backWidthMm: 180,
      chestWidthMm: 174,
      shoulderWidthMm: 132,
      bustHeightMm: 266,
      bustCenterMm: 99,
      sleeveLengthMm: 595,
      upperArmGirthMm: 288,
      wristGirthMm: 158,
      skirtLengthMm: 650,
      trouserLengthMm: 1035,
      inseamLengthMm: 780,
      seatDepthMm: 260,
      thighGirthMm: 572,
      kneeGirthMm: 370,
      dressLengthMm: 1060,
      jacketLengthMm: 650,
      coatLengthMm: 1130,
    },
  },
  {
    id: "gost-f-48-164",
    label: "Типовая ГОСТ 48 (рост 164–170)",
    sizeCode: "48",
    heightGroup: "164-170",
    gender: "FEMALE",
    bodyType: "STANDARD",
    measurementsMm: {
      heightMm: 1680,
      chestHalfGirthMm: 480,
      waistHalfGirthMm: 380,
      hipHalfGirthMm: 520,
      neckHalfGirthMm: 188,
      backWaistLengthMm: 408,
      frontWaistLengthMm: 443,
      hipHeightMm: 194,
      backWidthMm: 185,
      chestWidthMm: 180,
      shoulderWidthMm: 135,
      bustHeightMm: 273,
      bustCenterMm: 102,
      sleeveLengthMm: 600,
      upperArmGirthMm: 302,
      wristGirthMm: 162,
      skirtLengthMm: 660,
      trouserLengthMm: 1040,
      inseamLengthMm: 780,
      seatDepthMm: 266,
      thighGirthMm: 595,
      kneeGirthMm: 382,
      dressLengthMm: 1070,
      jacketLengthMm: 660,
      coatLengthMm: 1140,
    },
  },
  {
    id: "gost-f-50-170",
    label: "Типовая ГОСТ 50 (рост 170–176)",
    sizeCode: "50",
    heightGroup: "170-176",
    gender: "FEMALE",
    bodyType: "STANDARD",
    measurementsMm: {
      heightMm: 1720,
      chestHalfGirthMm: 500,
      waistHalfGirthMm: 405,
      hipHalfGirthMm: 540,
      neckHalfGirthMm: 193,
      backWaistLengthMm: 416,
      frontWaistLengthMm: 454,
      hipHeightMm: 198,
      backWidthMm: 191,
      chestWidthMm: 186,
      shoulderWidthMm: 138,
      bustHeightMm: 280,
      bustCenterMm: 106,
      sleeveLengthMm: 610,
      upperArmGirthMm: 316,
      wristGirthMm: 166,
      skirtLengthMm: 670,
      trouserLengthMm: 1060,
      inseamLengthMm: 795,
      seatDepthMm: 273,
      thighGirthMm: 620,
      kneeGirthMm: 394,
      dressLengthMm: 1090,
      jacketLengthMm: 675,
      coatLengthMm: 1160,
    },
  },
];

/**
 * Convert incoming numeric measurements into canonical millimeters (mm).
 * If inputUnit === "CM", multiplies every numeric value by 10.
 */
export function normalizeMeasurementsToMm(
  rawMeasurements: Record<string, number | undefined | null>,
  inputUnit: MeasurementUnitCode = "MM"
): Record<string, number> {
  const factor = inputUnit === "CM" ? 10 : 1;
  const result: Record<string, number> = {};

  for (const [key, val] of Object.entries(rawMeasurements || {})) {
    if (typeof val === "number" && Number.isFinite(val)) {
      result[key] = Math.round(val * factor * 100) / 100;
    }
  }
  return result;
}

/**
 * Convert canonical millimeter values to display unit (MM or CM).
 */
export function convertMeasurementsFromMm(
  measurementsMm: Record<string, number>,
  targetUnit: MeasurementUnitCode = "MM"
): Record<string, number> {
  const factor = targetUnit === "CM" ? 0.1 : 1;
  const result: Record<string, number> = {};
  for (const [key, val] of Object.entries(measurementsMm || {})) {
    if (typeof val === "number" && Number.isFinite(val)) {
      result[key] = Math.round(val * factor * 100) / 100;
    }
  }
  return result;
}

/**
 * Validate canonical millimeter measurements against a specific garment category.
 */
export function validateMeasurementsForCategory(
  measurementsMm: Record<string, number>,
  category: MeasurementCategoryCode
): CategoryValidationResult {
  const spec = MEASUREMENT_CATEGORIES[category];
  if (!spec) {
    return {
      valid: false,
      category,
      missingFields: [],
      errors: [`Неизвестная категория мерок: ${category}`],
      warnings: [],
    };
  }

  const missingFields: Array<{ key: string; gostCode: string; label: string }> = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Check required fields for this category
  for (const fieldKey of spec.requiredFields) {
    const fieldSpec = MEASUREMENT_FIELDS[fieldKey];
    const val = measurementsMm[fieldKey];
    if (val === undefined || val === null || !Number.isFinite(val) || val <= 0) {
      missingFields.push({
        key: fieldKey,
        gostCode: fieldSpec?.gostCode || fieldKey,
        label: fieldSpec?.label || fieldKey,
      });
    }
  }

  // 2. Check physiological min/max bounds for all provided known fields
  const relevantFields = new Set([...spec.requiredFields, ...spec.optionalFields]);
  for (const [key, val] of Object.entries(measurementsMm)) {
    const fieldSpec = MEASUREMENT_FIELDS[key];
    if (!fieldSpec || !relevantFields.has(key)) continue;
    if (typeof val !== "number" || !Number.isFinite(val)) {
      errors.push(`Мерка «${fieldSpec.label}» (${fieldSpec.gostCode}) должна быть числом`);
      continue;
    }
    if (val < fieldSpec.minMm || val > fieldSpec.maxMm) {
      errors.push(
        `Мерка «${fieldSpec.label}» (${fieldSpec.gostCode}) = ${val} мм выходит за допустимый диапазон [${fieldSpec.minMm}..${fieldSpec.maxMm}] мм`
      );
    }
  }

  // 3. Category-specific anthropometric guard rails
  const St = measurementsMm.waistHalfGirthMm;
  const Sb = measurementsMm.hipHalfGirthMm;
  const Sg = measurementsMm.chestHalfGirthMm;
  const Dts = measurementsMm.backWaistLengthMm;
  const Dtp = measurementsMm.frontWaistLengthMm;
  const Shs = measurementsMm.backWidthMm;
  const Shg = measurementsMm.chestWidthMm;
  const Dbr = measurementsMm.trouserLengthMm;
  const Dsh = measurementsMm.inseamLengthMm;
  const Vs = measurementsMm.seatDepthMm;
  const Obed = measurementsMm.thighGirthMm;
  const Op = measurementsMm.upperArmGirthMm;
  const Ozap = measurementsMm.wristGirthMm;

  if (category === "SKIRT" && St && Sb) {
    if (Sb <= St) {
      errors.push(
        `Для юбки полуобхват бёдер Сб (${Sb} мм) должен превышать полуобхват талии Ст (${St} мм)`
      );
    } else if (Sb - St < 50) {
      warnings.push(
        `Малая разница Сб − Ст (${Sb - St} мм < 50 мм): раствор передней вытачки будет минимальным`
      );
    } else if (Sb - St > 180) {
      warnings.push(
        `Большая разница Сб − Ст (${Sb - St} мм > 180 мм): рекомендуется разбиение задней вытачки на две`
      );
    }
  }

  if (category === "TROUSERS") {
    if (Dbr && Dsh && Dbr <= Dsh) {
      errors.push(
        `Длина брюк по боку Дбр (${Dbr} мм) должна превышать длину шага Дш (${Dsh} мм)`
      );
    }
    if (Dbr && Dsh && Vs && Math.abs(Dbr - Dsh - Vs) > 60) {
      warnings.push(
        `Проверьте высоту сидения Вс (${Vs} мм): расчётная разница Дбр − Дш = ${Dbr - Dsh} мм`
      );
    }
    if (Obed && Sb && Obed > Sb * 1.65) {
      warnings.push(
        `Обхват бедра Обед (${Obed} мм) необычно велик относительно Сб (${Sb} мм) — проверьте снятие мерки`
      );
    }
  }

  if (category === "BODICE" || category === "DRESS" || category === "JACKET" || category === "COAT") {
    if (Sg && St && Sg < St - 20) {
      warnings.push(
        `Полуобхват груди Сг (${Sg} мм) меньше полуобхвата талии Ст (${St} мм) — проверьте тип фигуры и прибавки`
      );
    }
    if (Dts && Dtp && Dtp < Dts - 30) {
      errors.push(
        `Длина переда до талии Дтп (${Dtp} мм) не может быть меньше длины спины Дтс (${Dts} мм) более чем на 30 мм`
      );
    }
    if (Shs && Shg && Sg && Shs + Shg > Sg * 1.15) {
      warnings.push(
        `Сумма Шс + Шг (${Shs + Shg} мм) превышает Сг (${Sg} мм) — проверьте замеры ширины спины и груди`
      );
    }
  }

  if (category === "SLEEVE" || category === "JACKET" || category === "COAT") {
    if (Op && Ozap && Op <= Ozap) {
      errors.push(
        `Обхват плеча Оп (${Op} мм) должен превышать обхват запястья Озап (${Ozap} мм)`
      );
    }
  }

  return {
    valid: missingFields.length === 0 && errors.length === 0,
    category,
    missingFields,
    errors,
    warnings,
  };
}
