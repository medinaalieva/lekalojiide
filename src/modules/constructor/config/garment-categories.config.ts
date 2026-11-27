/**
 * Universal Garment Architecture - Category Specifications & BOM Registry
 * STAGE 15.6: UNIVERSAL GARMENT ARCHITECTURE VALIDATION
 * 
 * Provides configuration-driven specifications for 10 universal garment types:
 * 1. Coats & Jackets (Пальто и куртки)
 * 2. Dresses (Платья)
 * 3. Skirts (Юбки)
 * 4. Trousers & Shorts (Брюки и шорты)
 * 5. Blouses & Shirts (Блузки и рубашки)
 * 6. Blazers & Tailored Jackets (Жакеты и пиджаки)
 * 7. Vests (Жилеты)
 * 8. Jumpsuits (Комбинезоны)
 * 9. Tailored Suit Sets (Костюмы)
 * 10. Children's Wear (Детская одежда)
 */

export interface StandardBOMItemSpec {
  name: string;
  pieceCategory: string;
  quantity: number;
  isSymmetric: boolean;
  materialType: "SHELL" | "LINING" | "INTERFACING" | "POCKET_FABRIC";
  materialName: string;
  expectedSeamAllowanceMm: number;
  expectedNotchesCount: number;
  description: string;
}

export interface GarmentCategorySpec {
  category: string;
  aliases: string[];
  label: string;
  description: string;
  defaultSizeGrid: string[];
  defaultHeightGroups: string[];
  standardBOM: StandardBOMItemSpec[];
}

export const SIZE_GRIDS = {
  WOMENS_RU: ["40", "42", "44", "46", "48", "50", "52", "54"],
  MENS_RU: ["46", "48", "50", "52", "54", "56", "58"],
  KIDS_HEIGHT_CM: ["98", "104", "110", "116", "122", "128", "134", "140", "146", "152"],
  EU_STANDARD: ["34", "36", "38", "40", "42", "44", "46", "48"],
  LETTER_SIZES: ["XS", "S", "M", "L", "XL", "2XL", "3XL"],
};

export const HEIGHT_GROUPS = {
  WOMENS_STANDARD: ["158-164", "164-170", "170-176"],
  MENS_STANDARD: ["170-176", "176-182", "182-188"],
  KIDS_STANDARD: ["STANDARD"],
};

export const GARMENT_CATEGORIES_REGISTRY: Record<string, GarmentCategorySpec> = {
  // 1. Пальто и куртки
  WOMENS_COAT: {
    category: "WOMENS_COAT",
    aliases: ["COAT", "JACKET", "OUTERWEAR", "COAT_JACKET", "MENS_COAT"],
    label: "Пальто и куртки",
    description: "Верхняя демисезонная и зимняя одежда с подкладкой, воротником и карманами.",
    defaultSizeGrid: ["42", "44", "46", "48"],
    defaultHeightGroups: ["164-170", "170-176"],
    standardBOM: [
      {
        name: "Полочка (Передняя деталь)",
        pieceCategory: "FRONT",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Шерстяное сукно (Пальто)",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 4,
        description: "Основная деталь переда. Содержит лацкан, срез борта и разметку прорезного кармана.",
      },
      {
        name: "Спинка со средним швом",
        pieceCategory: "BACK",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Шерстяное сукно (Пальто)",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Основная деталь спинки со средним швом и шлицей внизу (припуск шлицы 40 мм).",
      },
      {
        name: "Рукав рубашечного кроя",
        pieceCategory: "SLEEVE",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Шерстяное сукно (Пальто)",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Рукав со спущенной проймой. Подгибка низа 40 мм, посадка по переднему и заднему перекату.",
      },
      {
        name: "Воротник отложной со стойкой",
        pieceCategory: "COLLAR",
        quantity: 2,
        isSymmetric: false,
        materialType: "SHELL",
        materialName: "Шерстяное сукно (Пальто)",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Отложной воротник с цельнокроеной стойкой (верхний и нижний воротники).",
      },
      {
        name: "Стойка воротника отрезная",
        pieceCategory: "COLLAR",
        quantity: 2,
        isSymmetric: false,
        materialType: "SHELL",
        materialName: "Шерстяное сукно (Пальто)",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Отрезная стойка воротника для фиксации анатомического прилегания к шее.",
      },
      {
        name: "Подборт цельнокроеный / притачной",
        pieceCategory: "FACING",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Шерстяное сукно (Пальто)",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 3,
        description: "Внутренняя деталь обработки борта с разметкой пуговиц и петель.",
      },
      {
        name: "Листочка прорезного кармана",
        pieceCategory: "POCKET",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Шерстяное сукно (Пальто)",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Видимая планка кармана размером 160 × 30 мм в готовом виде.",
      },
      {
        name: "Подзор прорезного кармана",
        pieceCategory: "POCKET",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Шерстяное сукно (Пальто)",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 0,
        description: "Внутренняя планка кармана из основной ткани для скрытия подкладки при раскрытии.",
      },
      {
        name: "Подкладка полочки",
        pieceCategory: "FACING",
        quantity: 2,
        isSymmetric: true,
        materialType: "LINING",
        materialName: "Вискозный шёлк (Подкладка)",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Подкладка переда с вычетом ширины подборта и припуском на притачивание 15 мм.",
      },
      {
        name: "Подкладка спинки со складкой",
        pieceCategory: "BACK",
        quantity: 2,
        isSymmetric: true,
        materialType: "LINING",
        materialName: "Вискозный шёлк (Подкладка)",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Подкладка спинки со складкой 20 мм по среднему шву на свободу движения.",
      },
      {
        name: "Подкладка рукава",
        pieceCategory: "SLEEVE",
        quantity: 2,
        isSymmetric: true,
        materialType: "LINING",
        materialName: "Вискозный шёлк (Подкладка)",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Подкладка рукава, укороченная на 40 мм по отношению к верху для образования напуска.",
      },
      {
        name: "Мешковина кармана верхняя",
        pieceCategory: "POCKET",
        quantity: 2,
        isSymmetric: true,
        materialType: "LINING",
        materialName: "Карманное полотно / Вискоза",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 1,
        description: "Верхняя деталь мешковины прорезного кармана.",
      },
      {
        name: "Мешковина кармана нижняя",
        pieceCategory: "POCKET",
        quantity: 2,
        isSymmetric: true,
        materialType: "LINING",
        materialName: "Карманное полотно / Вискоза",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 1,
        description: "Нижняя деталь мешковины кармана, притачиваемая к листочке.",
      },
    ],
  },

  // 2. Платья
  WOMENS_DRESS: {
    category: "WOMENS_DRESS",
    aliases: ["DRESS", "SUNDRESS", "GOWN"],
    label: "Платья и сарафаны",
    description: "Плечевые изделия плательного ассортимента различных силуэтов.",
    defaultSizeGrid: ["40", "42", "44", "46", "48", "50"],
    defaultHeightGroups: ["164-170", "170-176"],
    standardBOM: [
      {
        name: "Полочка лифа (Перед платья)",
        pieceCategory: "BODICE_FRONT",
        quantity: 1,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Плательная вискоза / креп",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Передняя деталь лифа с нагрудными и талиевыми вытачками со сгибом посередине.",
      },
      {
        name: "Спинка лифа со средним швом",
        pieceCategory: "BODICE_BACK",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Плательная вискоза / креп",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Деталь спинки лифа с припуском под потайную застёжку-молнию.",
      },
      {
        name: "Переднее полотнище юбки платья",
        pieceCategory: "SKIRT_FRONT",
        quantity: 1,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Плательная вискоза / креп",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Нижняя часть платья (перед) со сгибом посередине.",
      },
      {
        name: "Заднее полотнище юбки платья",
        pieceCategory: "SKIRT_BACK",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Плательная вискоза / креп",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Задняя часть юбки со средним швом и разрезом/шлицей.",
      },
      {
        name: "Втачной рукав платья",
        pieceCategory: "SLEEVE",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Плательная вискоза / креп",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Одношовный рукав платья с посадкой по окату.",
      },
      {
        name: "Обтачка горловины переда и спинки",
        pieceCategory: "FACING",
        quantity: 2,
        isSymmetric: true,
        materialType: "INTERFACING",
        materialName: "Дублированная обтачка",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Анатомическая обтачка для чистой обработки горловины платья.",
      },
      {
        name: "Подкладка юбки платья",
        pieceCategory: "SKIRT_BACK",
        quantity: 2,
        isSymmetric: true,
        materialType: "LINING",
        materialName: "Тонкий вискозный батист",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 1,
        description: "Подкладка юбки для предотвращения просвечивания и растяжения.",
      },
    ],
  },

  // 3. Юбки
  WOMENS_SKIRT: {
    category: "WOMENS_SKIRT",
    aliases: ["SKIRT", "MINI_SKIRT", "MAXI_SKIRT"],
    label: "Юбки",
    description: "Поясные изделия женского ассортимента (прямые, А-силуэт, со шлицей, асимметричные).",
    defaultSizeGrid: ["40", "42", "44", "46", "48", "50", "52"],
    defaultHeightGroups: ["164-170", "170-176"],
    standardBOM: [
      {
        name: "Переднее полотнище юбки",
        pieceCategory: "SKIRT_FRONT",
        quantity: 1,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмный твил / шерсть",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Передняя деталь юбки со сгибом по центру и талиевыми вытачками.",
      },
      {
        name: "Заднее левое полотнище со шлицей",
        pieceCategory: "SKIRT_BACK",
        quantity: 1,
        isSymmetric: false,
        materialType: "SHELL",
        materialName: "Костюмный твил / шерсть",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Задняя левая половинка с выступом под шлицу 40 мм и меткой молнии.",
      },
      {
        name: "Заднее правое полотнище",
        pieceCategory: "SKIRT_BACK",
        quantity: 1,
        isSymmetric: false,
        materialType: "SHELL",
        materialName: "Костюмный твил / шерсть",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Задняя правая половинка с подзором шлицы.",
      },
      {
        name: "Пояс притачной с переходом под пуговицу",
        pieceCategory: "WAISTBAND",
        quantity: 1,
        isSymmetric: false,
        materialType: "SHELL",
        materialName: "Костюмный твил / шерсть",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 3,
        description: "Притачной пояс с припуском под петлю и пуговицу 30 мм.",
      },
      {
        name: "Подкладка юбки",
        pieceCategory: "LINING",
        quantity: 2,
        isSymmetric: true,
        materialType: "LINING",
        materialName: "Вискозная подкладка",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Подкладка юбки со шлицей, короче верха на 30 мм.",
      },
    ],
  },

  // 4. Брюки и шорты
  WOMENS_PANTS: {
    category: "WOMENS_PANTS",
    aliases: ["PANTS", "TROUSERS", "SHORTS", "MENS_PANTS", "PANTS_SHORTS"],
    label: "Брюки и шорты",
    description: "Классические, зауженные и свободные поясные изделия со стрелками или карманами.",
    defaultSizeGrid: ["42", "44", "46", "48", "50", "52"],
    defaultHeightGroups: ["164-170", "170-176"],
    standardBOM: [
      {
        name: "Передняя половинка брюк",
        pieceCategory: "PANTS_FRONT",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмная шерсть / хлопок",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 4,
        description: "Передняя деталь брюк со стрелкой, карманом и гульфиком.",
      },
      {
        name: "Задняя половинка брюк",
        pieceCategory: "PANTS_BACK",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмная шерсть / хлопок",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 4,
        description: "Задняя деталь брюк с талиевой вытачкой и оттяжкой по шаговому срезу.",
      },
      {
        name: "Пояс брючный притачной",
        pieceCategory: "WAISTBAND",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмная шерсть / хлопок",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Двухдетальный пояс с разгрузочным швом сзади.",
      },
      {
        name: "Откосок и гульфик застёжки-молнии",
        pieceCategory: "FACING",
        quantity: 2,
        isSymmetric: false,
        materialType: "SHELL",
        materialName: "Костюмная ткань",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 1,
        description: "Детали обработки застёжки гульфика с потайным карманом под замок.",
      },
      {
        name: "Бочок кармана с мешковиной",
        pieceCategory: "POCKET",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Основная ткань",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Боковая деталь переда с подзором бокового кармана.",
      },
      {
        name: "Мешковина кармана внутренняя",
        pieceCategory: "POCKET",
        quantity: 2,
        isSymmetric: true,
        materialType: "POCKET_FABRIC",
        materialName: "Карманный твил (хлопок)",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 1,
        description: "Внутренняя деталь кармана из специального карманного полотна.",
      },
    ],
  },

  // 5. Блузки и рубашки
  BLOUSE_SHIRT: {
    category: "BLOUSE_SHIRT",
    aliases: ["MENS_SHIRT", "BLOUSE", "SHIRT", "TOP"],
    label: "Блузки и рубашки",
    description: "Плечевые изделия с планкой застёжки, манжетами и рубашечным воротником.",
    defaultSizeGrid: ["40", "42", "44", "46", "48", "50"],
    defaultHeightGroups: ["164-170", "170-176"],
    standardBOM: [
      {
        name: "Полочка со цельнокроеной планкой",
        pieceCategory: "FRONT",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Сорочечный хлопок / поплин",
        expectedSeamAllowanceMm: 12,
        expectedNotchesCount: 4,
        description: "Передняя деталь рубашки с планкой застёжки под пуговицы.",
      },
      {
        name: "Спинка рубашки",
        pieceCategory: "BACK",
        quantity: 1,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Сорочечный хлопок / поплин",
        expectedSeamAllowanceMm: 12,
        expectedNotchesCount: 2,
        description: "Спинка рубашки со складкой под кокетку.",
      },
      {
        name: "Кокетка спинки двойная",
        pieceCategory: "YOKE",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Сорочечный хлопок / поплин",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Верхняя плечевая деталь спинки (внешняя и внутренняя кокетки).",
      },
      {
        name: "Рукав с разрезом под планку",
        pieceCategory: "SLEEVE",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Сорочечный хлопок / поплин",
        expectedSeamAllowanceMm: 12,
        expectedNotchesCount: 3,
        description: "Рукав рубашечный с посадкой по окату и разметкой складки у манжеты.",
      },
      {
        name: "Воротник отложной рубашечный",
        pieceCategory: "COLLAR",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Сорочечный хлопок / поплин",
        expectedSeamAllowanceMm: 8,
        expectedNotchesCount: 2,
        description: "Верхний и нижний воротник рубашки.",
      },
      {
        name: "Стойка воротника рубашечная",
        pieceCategory: "COLLAR",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Сорочечный хлопок / поплин",
        expectedSeamAllowanceMm: 8,
        expectedNotchesCount: 2,
        description: "Внутренняя и внешняя стойки рубашечного воротника.",
      },
      {
        name: "Манжета рукава",
        pieceCategory: "CUFF",
        quantity: 4,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Сорочечный хлопок / поплин",
        expectedSeamAllowanceMm: 8,
        expectedNotchesCount: 2,
        description: "Манжеты рукавов под застёжку на пуговицу или запонку.",
      },
      {
        name: "Накладной нагрудный карман",
        pieceCategory: "POCKET",
        quantity: 1,
        isSymmetric: false,
        materialType: "SHELL",
        materialName: "Сорочечный хлопок / поплин",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 0,
        description: "Фигурный накладной карман с подгибкой верха 25 мм.",
      },
    ],
  },

  // 6. Жакеты и пиджаки
  BLAZER_JACKET: {
    category: "BLAZER_JACKET",
    aliases: ["BLAZER", "JACKET_TAILORED", "SUIT_JACKET"],
    label: "Жакеты и пиджаки",
    description: "Форменные плечевые изделия с лацканами, двухшовным рукавом и бортовой прокладкой.",
    defaultSizeGrid: ["42", "44", "46", "48", "50", "52"],
    defaultHeightGroups: ["164-170", "170-176"],
    standardBOM: [
      {
        name: "Полочка жакета с лацканом",
        pieceCategory: "FRONT",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмная шерсть",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 4,
        description: "Основная деталь переда жакета с цельнокроеным лацканом.",
      },
      {
        name: "Бочок переда и спинки",
        pieceCategory: "FRONT",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмная шерсть",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Отрезной бочок жакета для создания анатомического прилегания.",
      },
      {
        name: "Спинка жакета со средним швом",
        pieceCategory: "BACK",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмная шерсть",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Спинка жакета со шлицей в среднем шве.",
      },
      {
        name: "Верхняя половинка рукава",
        pieceCategory: "SLEEVE",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмная шерсть",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 4,
        description: "Верхняя часть классического двухшовного рукава.",
      },
      {
        name: "Нижняя половинка рукава",
        pieceCategory: "SLEEVE",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмная шерсть",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Нижняя часть двухшовного рукава.",
      },
      {
        name: "Воротник пиджачный со стойкой",
        pieceCategory: "COLLAR",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмная шерсть",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Верхний и нижний воротник пиджачного типа.",
      },
      {
        name: "Подборт жакета",
        pieceCategory: "FACING",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмная шерсть",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 3,
        description: "Внутренняя деталь обработки борта и лацкана.",
      },
      {
        name: "Клапан прорезного кармана",
        pieceCategory: "POCKET",
        quantity: 4,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмная шерсть",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 1,
        description: "Верхний и нижний клапан бокового кармана.",
      },
      {
        name: "Подкладка жакета",
        pieceCategory: "LINING",
        quantity: 4,
        isSymmetric: true,
        materialType: "LINING",
        materialName: "Шелковая вискоза",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Полный комплект подкладки переда, бочка, спинки и рукавов.",
      },
    ],
  },

  // 7. Жилеты
  VEST: {
    category: "VEST",
    aliases: ["WAISTCOAT"],
    label: "Жилеты",
    description: "Безрукавные плечевые изделия классического и повседневного кроя.",
    defaultSizeGrid: ["42", "44", "46", "48", "50", "52"],
    defaultHeightGroups: ["164-170", "170-176"],
    standardBOM: [
      {
        name: "Полочка жилета",
        pieceCategory: "FRONT",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмный твил",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Передняя деталь жилета с вытачками и разметкой карманов.",
      },
      {
        name: "Спинка жилета",
        pieceCategory: "BACK",
        quantity: 2,
        isSymmetric: true,
        materialType: "LINING",
        materialName: "Подкладочный шёлк / жаккард",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Спинка жилета из подкладочной ткани с талиевыми вытачками.",
      },
      {
        name: "Подборт и обтачка проймы",
        pieceCategory: "FACING",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмный твил",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Внутренняя обтачка переда и проймы жилета.",
      },
      {
        name: "Хлястик регулировки спинки",
        pieceCategory: "STRAP",
        quantity: 2,
        isSymmetric: false,
        materialType: "LINING",
        materialName: "Подкладочный шёлк",
        expectedSeamAllowanceMm: 8,
        expectedNotchesCount: 0,
        description: "Регулировочный ремешок с пряжкой на спинке.",
      },
      {
        name: "Листочка кармана жилета",
        pieceCategory: "POCKET",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмный твил",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 1,
        description: "Узкая листочка прорезного кармана жилета 120 × 20 мм.",
      },
    ],
  },

  // 8. Комбинезоны
  JUMPSUIT: {
    category: "JUMPSUIT",
    aliases: ["OVERALLS", "ROMPER"],
    label: "Комбинезоны",
    description: "Цельнокроеные или отрезные по талии изделия, объединяющие лиф и брюки.",
    defaultSizeGrid: ["40", "42", "44", "46", "48", "50"],
    defaultHeightGroups: ["164-170", "170-176"],
    standardBOM: [
      {
        name: "Лиф переда комбинезона",
        pieceCategory: "BODICE_FRONT",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Льняной или хлопковый твил",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Верхняя деталь переда с вытачками и запахом/застёжкой.",
      },
      {
        name: "Лиф спинки комбинезона",
        pieceCategory: "BODICE_BACK",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Льняной или хлопковый твил",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Верхняя деталь спинки со средним швом под молнию.",
      },
      {
        name: "Передняя половинка брюк комбинезона",
        pieceCategory: "PANTS_FRONT",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Льняной или хлопковый твил",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 4,
        description: "Нижняя деталь переда со складками по талии.",
      },
      {
        name: "Задняя половинка брюк комбинезона",
        pieceCategory: "PANTS_BACK",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Льняной или хлопковый твил",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 4,
        description: "Нижняя деталь спинки со средним швом сидения.",
      },
      {
        name: "Пояс / кулиска талии",
        pieceCategory: "WAISTBAND",
        quantity: 1,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Основная ткань",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Съемный или притачной пояс комбинезона.",
      },
      {
        name: "Мешковина кармана комбинезона",
        pieceCategory: "POCKET",
        quantity: 4,
        isSymmetric: true,
        materialType: "LINING",
        materialName: "Карманный хлопок",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 2,
        description: "Мешковины карманов в боковых швах брюк комбинезона.",
      },
    ],
  },

  // 9. Костюмы (комплекты)
  SUIT_SET: {
    category: "SUIT_SET",
    aliases: ["SUIT", "TWO_PIECE"],
    label: "Костюмы (комплекты)",
    description: "Многопредметные комплекты (жакет + юбка / жакет + брюки).",
    defaultSizeGrid: ["42", "44", "46", "48", "50"],
    defaultHeightGroups: ["164-170", "170-176"],
    standardBOM: [
      {
        name: "Полочка жакета костюма",
        pieceCategory: "FRONT",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмный креп",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 4,
        description: "Деталь переда жакета из состава костюма.",
      },
      {
        name: "Спинка жакета костюма",
        pieceCategory: "BACK",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмный креп",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Деталь спинки жакета со шлицей.",
      },
      {
        name: "Рукав жакета костюма",
        pieceCategory: "SLEEVE",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмный креп",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Рукав жакета костюма.",
      },
      {
        name: "Воротник жакета костюма",
        pieceCategory: "COLLAR",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмный креп",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Воротник жакета.",
      },
      {
        name: "Переднее полотнище юбки / брюк костюма",
        pieceCategory: "SKIRT_FRONT",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмный креп",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Нижняя часть костюма (перед).",
      },
      {
        name: "Заднее полотнище юбки / брюк костюма",
        pieceCategory: "SKIRT_BACK",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмный креп",
        expectedSeamAllowanceMm: 15,
        expectedNotchesCount: 3,
        description: "Нижняя часть костюма (спинка/зад).",
      },
      {
        name: "Пояс поясного изделия костюма",
        pieceCategory: "WAISTBAND",
        quantity: 1,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Костюмный креп",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Пояс юбки или брюк комплекта.",
      },
    ],
  },

  // 10. Детская одежда
  KIDS_WEAR: {
    category: "KIDS_WEAR",
    aliases: ["CHILDRENS_WEAR", "KIDS", "BABY", "CHILD"],
    label: "Детская одежда",
    description: "Одежда для детей с ростовой размерной сеткой (от 98 до 152 см) и свободным кроем.",
    defaultSizeGrid: ["104", "110", "116", "122", "128", "134"],
    defaultHeightGroups: ["STANDARD"],
    standardBOM: [
      {
        name: "Перед детского изделия",
        pieceCategory: "FRONT",
        quantity: 1,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Детский органический интерлок / футер",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Передняя деталь детского свитшота/платьица со сгибом.",
      },
      {
        name: "Спинка детского изделия",
        pieceCategory: "BACK",
        quantity: 1,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Детский органический интерлок / футер",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Спинка детского изделия со сгибом по центру.",
      },
      {
        name: "Рукав детский",
        pieceCategory: "SLEEVE",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Детский органический интерлок / футер",
        expectedSeamAllowanceMm: 10,
        expectedNotchesCount: 2,
        description: "Детский рукав комфортного свободного кроя.",
      },
      {
        name: "Бейка горловины эластичная",
        pieceCategory: "COLLAR",
        quantity: 1,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Рибана / кашкорсе с лайкрой",
        expectedSeamAllowanceMm: 8,
        expectedNotchesCount: 2,
        description: "Эластичная обтачка горловины с коэффициентом растяжимости 0.8.",
      },
      {
        name: "Манжета рукава детская",
        pieceCategory: "CUFF",
        quantity: 2,
        isSymmetric: true,
        materialType: "SHELL",
        materialName: "Рибана / кашкорсе с лайкрой",
        expectedSeamAllowanceMm: 8,
        expectedNotchesCount: 1,
        description: "Манжеты рукавов из эластичного трикотажа.",
      },
    ],
  },
};

/**
 * Normalizes input category string and returns the matching GarmentCategorySpec
 */
export function getGarmentCategoryConfig(categoryInput?: string | null): GarmentCategorySpec {
  if (!categoryInput) {
    return GARMENT_CATEGORIES_REGISTRY.WOMENS_COAT;
  }

  const normalized = categoryInput.trim().toUpperCase();

  // Direct match
  if (GARMENT_CATEGORIES_REGISTRY[normalized]) {
    return GARMENT_CATEGORIES_REGISTRY[normalized];
  }

  // Alias lookup
  for (const key of Object.keys(GARMENT_CATEGORIES_REGISTRY)) {
    const spec = GARMENT_CATEGORIES_REGISTRY[key];
    if (spec.aliases.includes(normalized) || spec.aliases.some((a) => normalized.includes(a))) {
      return spec;
    }
  }

  // Substring match
  if (normalized.includes("COAT") || normalized.includes("JACKET") || normalized.includes("ПАЛЬТО")) {
    return GARMENT_CATEGORIES_REGISTRY.WOMENS_COAT;
  }
  if (normalized.includes("DRESS") || normalized.includes("ПЛАТЬ")) {
    return GARMENT_CATEGORIES_REGISTRY.WOMENS_DRESS;
  }
  if (normalized.includes("SKIRT") || normalized.includes("ЮБК")) {
    return GARMENT_CATEGORIES_REGISTRY.WOMENS_SKIRT;
  }
  if (normalized.includes("PANT") || normalized.includes("TROUSER") || normalized.includes("БРЮК")) {
    return GARMENT_CATEGORIES_REGISTRY.WOMENS_PANTS;
  }
  if (normalized.includes("SHIRT") || normalized.includes("BLOUSE") || normalized.includes("РУБАШК")) {
    return GARMENT_CATEGORIES_REGISTRY.BLOUSE_SHIRT;
  }
  if (normalized.includes("BLAZER") || normalized.includes("ПИДЖАК") || normalized.includes("ЖАКЕТ")) {
    return GARMENT_CATEGORIES_REGISTRY.BLAZER_JACKET;
  }
  if (normalized.includes("VEST") || normalized.includes("ЖИЛЕТ")) {
    return GARMENT_CATEGORIES_REGISTRY.VEST;
  }
  if (normalized.includes("JUMP") || normalized.includes("КОМБИНЕЗОН")) {
    return GARMENT_CATEGORIES_REGISTRY.JUMPSUIT;
  }
  if (normalized.includes("SUIT") || normalized.includes("КОСТЮМ")) {
    return GARMENT_CATEGORIES_REGISTRY.SUIT_SET;
  }
  if (normalized.includes("KID") || normalized.includes("CHILD") || normalized.includes("ДЕТС")) {
    return GARMENT_CATEGORIES_REGISTRY.KIDS_WEAR;
  }

  // Fallback default
  return GARMENT_CATEGORIES_REGISTRY.WOMENS_COAT;
}

/**
 * Returns list of all 10 supported categories with public metadata
 */
export function getAllGarmentCategories() {
  return Object.values(GARMENT_CATEGORIES_REGISTRY).map((cat) => ({
    category: cat.category,
    label: cat.label,
    description: cat.description,
    defaultSizeGrid: cat.defaultSizeGrid,
    defaultHeightGroups: cat.defaultHeightGroups,
    standardPiecesCount: cat.standardBOM.length,
  }));
}

/**
 * STAGE 15.7: Extensible Constructive Piece Roles Registry
 * Decouples geometric kernel from hardcoded string arrays.
 */
export interface ConstructiveRoleSpec {
  roleCode: string;
  label: string;
  description: string;
  isPrimaryPanel: boolean;
  requiresNotches: boolean;
  defaultSeamAllowanceMm: number;
}

export const CONSTRUCTIVE_ROLES_REGISTRY: Record<string, ConstructiveRoleSpec> = {
  FRONT: { roleCode: "FRONT", label: "Полочка / Перед", description: "Основная передняя деталь лифа или полотна", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  BACK: { roleCode: "BACK", label: "Спинка", description: "Основная задняя деталь лифа или полотна", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  SLEEVE: { roleCode: "SLEEVE", label: "Рукав", description: "Втачной, рубашечный или реглан рукав", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  BODICE_FRONT: { roleCode: "BODICE_FRONT", label: "Лиф переда", description: "Передняя деталь лифа платья или комбинезона", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  BODICE_BACK: { roleCode: "BODICE_BACK", label: "Лиф спинки", description: "Спинка лифа платья или комбинезона", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  SKIRT_FRONT: { roleCode: "SKIRT_FRONT", label: "Переднее полотнище юбки", description: "Переднее полотнище юбки или платья", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  SKIRT_BACK: { roleCode: "SKIRT_BACK", label: "Заднее полотнище юбки", description: "Заднее полотнище юбки или платья", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  SKIRT_PANEL: { roleCode: "SKIRT_PANEL", label: "Клин / панель юбки", description: "Клинья юбки годе или ярусы", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  PANTS_FRONT: { roleCode: "PANTS_FRONT", label: "Передняя половинка брюк", description: "Передняя половинка брюк или шорт", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  PANTS_BACK: { roleCode: "PANTS_BACK", label: "Задняя половинка брюк", description: "Задняя половинка брюк или шорт", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  TROUSER_FRONT: { roleCode: "TROUSER_FRONT", label: "Передняя половинка брюк", description: "Передняя половинка брюк", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  TROUSER_BACK: { roleCode: "TROUSER_BACK", label: "Задняя половинка брюк", description: "Задняя половинка брюк", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  BLOUSE_FRONT: { roleCode: "BLOUSE_FRONT", label: "Полочка блузки", description: "Передняя деталь блузки", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 12 },
  BLOUSE_BACK: { roleCode: "BLOUSE_BACK", label: "Спинка блузки", description: "Спинка блузки", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 12 },
  SHIRT_FRONT: { roleCode: "SHIRT_FRONT", label: "Полочка рубашки", description: "Передняя деталь рубашки", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 12 },
  SHIRT_BACK: { roleCode: "SHIRT_BACK", label: "Спинка рубашки", description: "Спинка рубашки", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 12 },
  VEST_FRONT: { roleCode: "VEST_FRONT", label: "Полочка жилета", description: "Передняя деталь жилета", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  VEST_BACK: { roleCode: "VEST_BACK", label: "Спинка жилета", description: "Спинка жилета", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
  COLLAR: { roleCode: "COLLAR", label: "Воротник", description: "Отложной, стойка, пиджачный воротник", isPrimaryPanel: false, requiresNotches: true, defaultSeamAllowanceMm: 10 },
  WAISTBAND: { roleCode: "WAISTBAND", label: "Пояс", description: "Притачной или цельнокроеный пояс", isPrimaryPanel: false, requiresNotches: true, defaultSeamAllowanceMm: 10 },
  CUFF: { roleCode: "CUFF", label: "Манжета", description: "Манжета рукава", isPrimaryPanel: false, requiresNotches: true, defaultSeamAllowanceMm: 8 },
  YOKE: { roleCode: "YOKE", label: "Кокетка", description: "Плечевая или талиевая кокетка", isPrimaryPanel: false, requiresNotches: true, defaultSeamAllowanceMm: 10 },
  FACING: { roleCode: "FACING", label: "Подборт / Обтачка", description: "Внутренняя деталь чистой обработки края", isPrimaryPanel: false, requiresNotches: true, defaultSeamAllowanceMm: 10 },
  POCKET: { roleCode: "POCKET", label: "Карман / Мешковина / Листочка", description: "Детали прорезных и накладных карманов", isPrimaryPanel: false, requiresNotches: false, defaultSeamAllowanceMm: 10 },
  STRAP: { roleCode: "STRAP", label: "Хлястик / Бретель", description: "Вспомогательный ремешок или бретель", isPrimaryPanel: false, requiresNotches: false, defaultSeamAllowanceMm: 8 },
  HOOD: { roleCode: "HOOD", label: "Капюшон", description: "Боковые и центральные детали капюшона", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 10 },
  LINING: { roleCode: "LINING", label: "Подкладка", description: "Внутренний чехол изделия", isPrimaryPanel: true, requiresNotches: true, defaultSeamAllowanceMm: 15 },
};

export interface PieceRoleMetadata {
  isPrimary?: boolean;
  requiresNotches?: boolean;
  [key: string]: any;
}

export function isPrimaryPanelRole(pieceCategory: string, metadata?: PieceRoleMetadata): boolean {
  if (typeof metadata?.isPrimary === "boolean") {
    return metadata.isPrimary;
  }
  const norm = (pieceCategory || "FRONT").trim().toUpperCase();
  if (CONSTRUCTIVE_ROLES_REGISTRY[norm]) {
    return CONSTRUCTIVE_ROLES_REGISTRY[norm].isPrimaryPanel;
  }
  return (
    norm.includes("FRONT") ||
    norm.includes("BACK") ||
    norm.includes("SLEEVE") ||
    norm.includes("PANEL") ||
    norm.includes("LEG") ||
    norm.includes("BODICE")
  );
}

export function requiresNotchesRole(pieceCategory: string, metadata?: PieceRoleMetadata): boolean {
  if (typeof metadata?.requiresNotches === "boolean") {
    return metadata.requiresNotches;
  }
  const norm = (pieceCategory || "FRONT").trim().toUpperCase();
  if (CONSTRUCTIVE_ROLES_REGISTRY[norm]) {
    return CONSTRUCTIVE_ROLES_REGISTRY[norm].requiresNotches;
  }
  return isPrimaryPanelRole(pieceCategory, metadata);
}
