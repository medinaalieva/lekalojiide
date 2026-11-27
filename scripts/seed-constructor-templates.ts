import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function seedConstructor() {
  console.log("Seeding Constructor Templates, Materials and Avatars...");

  // 1. Fabric Materials
  const materials = [
    {
      name: "Шерстяное сукно (Пальто)",
      composition: "80% шерсть, 20% кашемир",
      gsm: 450.0,
      thicknessMm: 2.2,
      warpStretch: 1200.0,
      weftStretch: 850.0,
      bendingRigidity: 45.0,
      shearStiffness: 320.0,
      friction: 0.65,
      colorHex: "#B77D78",
      isSystem: true,
    },
    {
      name: "Плательный шелк / вискоза",
      composition: "100% вискоза",
      gsm: 130.0,
      thicknessMm: 0.35,
      warpStretch: 350.0,
      weftStretch: 280.0,
      bendingRigidity: 3.5,
      shearStiffness: 60.0,
      friction: 0.35,
      colorHex: "#D8C4B3",
      isSystem: true,
    },
    {
      name: "Костюмный твил / хлопок",
      composition: "97% хлопок, 3% эластан",
      gsm: 280.0,
      thicknessMm: 0.85,
      warpStretch: 650.0,
      weftStretch: 450.0,
      bendingRigidity: 18.0,
      shearStiffness: 150.0,
      friction: 0.5,
      colorHex: "#383838",
      isSystem: true,
    },
    {
      name: "Подкладочный шелк",
      composition: "55% полиэстер, 45% вискоза",
      gsm: 85.0,
      thicknessMm: 0.2,
      warpStretch: 250.0,
      weftStretch: 200.0,
      bendingRigidity: 1.5,
      shearStiffness: 40.0,
      friction: 0.2,
      colorHex: "#F5E9DD",
      isSystem: true,
    },
  ];

  for (const mat of materials) {
    await prisma.fabricMaterial.upsert({
      where: { name: mat.name },
      update: mat,
      create: mat,
    });
  }
  console.log(`✓ Seeded ${materials.length} fabric materials.`);

  // 2. Avatar Profiles
  const avatars = [
    {
      name: "Женский стандартный (44 / 170-176)",
      gender: "FEMALE",
      heightMm: 1720.0,
      bustMm: 880.0,
      waistMm: 680.0,
      hipsMm: 960.0,
      shoulderWidthMm: 380.0,
      backLengthMm: 410.0,
      sleeveLengthMm: 590.0,
      isDefault: true,
    },
    {
      name: "Женский Petite (42 / 164-170)",
      gender: "FEMALE",
      heightMm: 1660.0,
      bustMm: 840.0,
      waistMm: 640.0,
      hipsMm: 920.0,
      shoulderWidthMm: 370.0,
      backLengthMm: 395.0,
      sleeveLengthMm: 570.0,
      isDefault: false,
    },
    {
      name: "Женский Plus Size (50 / 170-176)",
      gender: "FEMALE",
      heightMm: 1720.0,
      bustMm: 1000.0,
      waistMm: 820.0,
      hipsMm: 1080.0,
      shoulderWidthMm: 405.0,
      backLengthMm: 425.0,
      sleeveLengthMm: 600.0,
      isDefault: false,
    },
    {
      name: "Мужской стандартный (48 / 176-182)",
      gender: "MALE",
      heightMm: 1800.0,
      bustMm: 960.0,
      waistMm: 840.0,
      hipsMm: 1020.0,
      shoulderWidthMm: 430.0,
      backLengthMm: 450.0,
      sleeveLengthMm: 640.0,
      isDefault: false,
    },
  ];

  for (const av of avatars) {
    const existing = await prisma.avatarProfile.findFirst({ where: { name: av.name } });
    if (!existing) {
      await prisma.avatarProfile.create({ data: av });
    }
  }
  console.log(`✓ Seeded ${avatars.length} avatar profiles.`);

  // 3. Base Templates Library
  const templates = [
    {
      title: "Пальто прямого силуэта / Оверсайз («Чолпон»)",
      category: "WOMENS_COAT",
      constructionType: "BASE_CONSTRUCTION",
      description: "Базовая основа пальто со спущенным плечом, английским воротником и накладными карманами.",
      baseDataJson: {
        category: "WOMENS_COAT",
        pieces: [
          {
            name: "Полочка (Передняя деталь)",
            category: "FRONT",
            quantity: 2,
            isSymmetric: true,
            material: "Шерстяное сукно (Пальто)",
            points: [
              { id: "p1", x: 0, y: 0, type: "CORNER" },
              { id: "p2", x: 320, y: 0, type: "CORNER" },
              { id: "p3", x: 310, y: 720, type: "CORNER" },
              { id: "p4", x: 280, y: 920, type: "SMOOTH" },
              { id: "p5", x: 190, y: 1080, type: "CORNER" },
              { id: "p6", x: 0, y: 1080, type: "CORNER" },
            ],
            seamAllowanceMm: 15,
            grainline: { x1: 50, y1: 100, x2: 50, y2: 950 },
            notches: [{ x: 315, y: 450, type: "SINGLE", name: "Линия талии" }],
          },
          {
            name: "Спинка со средним швом",
            category: "BACK",
            quantity: 2,
            isSymmetric: true,
            material: "Шерстяное сукно (Пальто)",
            points: [
              { id: "b1", x: 0, y: 0, type: "CORNER" },
              { id: "b2", x: 300, y: 0, type: "CORNER" },
              { id: "b3", x: 290, y: 720, type: "CORNER" },
              { id: "b4", x: 260, y: 920, type: "SMOOTH" },
              { id: "b5", x: 170, y: 1090, type: "CORNER" },
              { id: "b6", x: 0, y: 1100, type: "CORNER" },
            ],
            seamAllowanceMm: 15,
            grainline: { x1: 50, y1: 100, x2: 50, y2: 950 },
            notches: [{ x: 295, y: 450, type: "DOUBLE", name: "Линия талии" }],
          },
          {
            name: "Рукав рубашечного кроя",
            category: "SLEEVE",
            quantity: 2,
            isSymmetric: true,
            material: "Шерстяное сукно (Пальто)",
            points: [
              { id: "s1", x: 0, y: 0, type: "CORNER" },
              { id: "s2", x: 180, y: 0, type: "CORNER" },
              { id: "s3", x: 220, y: 560, type: "SMOOTH" },
              { id: "s4", x: 110, y: 640, type: "SMOOTH" },
              { id: "s5", x: 0, y: 560, type: "SMOOTH" },
            ],
            seamAllowanceMm: 15,
            grainline: { x1: 110, y1: 50, x2: 110, y2: 600 },
            notches: [{ x: 110, y: 640, type: "SINGLE", name: "Вершина оката" }],
          },
          {
            name: "Воротник отложной со стойкой",
            category: "COLLAR",
            quantity: 2,
            isSymmetric: false,
            material: "Шерстяное сукно (Пальто)",
            points: [
              { id: "c1", x: 0, y: 0, type: "CORNER" },
              { id: "c2", x: 240, y: 0, type: "CORNER" },
              { id: "c3", x: 260, y: 85, type: "CORNER" },
              { id: "c4", x: 0, y: 85, type: "CORNER" },
            ],
            seamAllowanceMm: 10,
            grainline: { x1: 120, y1: 10, x2: 120, y2: 75 },
          },
        ],
        seams: [
          { name: "Боковой шов", pieceAIndex: 0, segmentAIndex: 1, pieceBIndex: 1, segmentBIndex: 1 },
          { name: "Плечевой шов", pieceAIndex: 0, segmentAIndex: 3, pieceBIndex: 1, segmentBIndex: 3 },
          { name: "Шов втачивания оката рукава", pieceAIndex: 0, segmentAIndex: 2, pieceBIndex: 2, segmentBIndex: 2 },
        ],
      },
    },
    {
      title: "Платье классическое прилегающее (Футляр)",
      category: "WOMENS_DRESS",
      constructionType: "BASE_CONSTRUCTION",
      description: "Базовая основа платья с нагрудными и талиевыми вытачками и втачным рукавом.",
      baseDataJson: {
        category: "WOMENS_DRESS",
        pieces: [
          {
            name: "Перед платья с вытачками",
            category: "FRONT",
            quantity: 1,
            isSymmetric: true,
            material: "Плательный шелк / вискоза",
            points: [
              { id: "dp1", x: 0, y: 0, type: "CORNER" },
              { id: "dp2", x: 260, y: 0, type: "CORNER" },
              { id: "dp3", x: 230, y: 600, type: "CORNER" },
              { id: "dp4", x: 245, y: 820, type: "SMOOTH" },
              { id: "dp5", x: 130, y: 980, type: "CORNER" },
              { id: "dp6", x: 0, y: 980, type: "CORNER" },
            ],
            seamAllowanceMm: 12,
            grainline: { x1: 50, y1: 50, x2: 50, y2: 900 },
          },
          {
            name: "Спинка платья с талиевой вытачкой",
            category: "BACK",
            quantity: 2,
            isSymmetric: true,
            material: "Плательный шелк / вискоза",
            points: [
              { id: "db1", x: 0, y: 0, type: "CORNER" },
              { id: "db2", x: 250, y: 0, type: "CORNER" },
              { id: "db3", x: 220, y: 600, type: "CORNER" },
              { id: "db4", x: 235, y: 820, type: "SMOOTH" },
              { id: "db5", x: 120, y: 990, type: "CORNER" },
              { id: "db6", x: 0, y: 1000, type: "CORNER" },
            ],
            seamAllowanceMm: 12,
            grainline: { x1: 50, y1: 50, x2: 50, y2: 900 },
          },
          {
            name: "Втачной одношовный рукав",
            category: "SLEEVE",
            quantity: 2,
            isSymmetric: true,
            material: "Плательный шелк / вискоза",
            points: [
              { id: "ds1", x: 0, y: 0, type: "CORNER" },
              { id: "ds2", x: 150, y: 0, type: "CORNER" },
              { id: "ds3", x: 180, y: 480, type: "SMOOTH" },
              { id: "ds4", x: 90, y: 580, type: "SMOOTH" },
              { id: "ds5", x: 0, y: 480, type: "SMOOTH" },
            ],
            seamAllowanceMm: 12,
            grainline: { x1: 90, y1: 50, x2: 90, y2: 540 },
          },
        ],
      },
    },
    {
      title: "Брюки прямые со стрелками",
      category: "WOMENS_PANTS",
      constructionType: "BASE_CONSTRUCTION",
      description: "Базовые женские/мужские прямые брюки со стрелками и боковыми карманами.",
      baseDataJson: {
        category: "WOMENS_PANTS",
        pieces: [
          {
            name: "Передняя половинка брюк (ППБ)",
            category: "FRONT",
            quantity: 2,
            isSymmetric: true,
            material: "Костюмный твил / хлопок",
            points: [
              { id: "pt1", x: 0, y: 0, type: "CORNER" },
              { id: "pt2", x: 240, y: 0, type: "CORNER" },
              { id: "pt3", x: 250, y: 700, type: "CORNER" },
              { id: "pt4", x: 270, y: 780, type: "SMOOTH" },
              { id: "pt5", x: 220, y: 1020, type: "CORNER" },
              { id: "pt6", x: 20, y: 1020, type: "CORNER" },
              { id: "pt7", x: 0, y: 740, type: "SMOOTH" },
            ],
            seamAllowanceMm: 15,
            grainline: { x1: 120, y1: 50, x2: 120, y2: 980 },
          },
          {
            name: "Задняя половинка брюк (ЗПБ)",
            category: "BACK",
            quantity: 2,
            isSymmetric: true,
            material: "Костюмный твил / хлопок",
            points: [
              { id: "pb1", x: 0, y: 0, type: "CORNER" },
              { id: "pb2", x: 260, y: 0, type: "CORNER" },
              { id: "pb3", x: 270, y: 700, type: "CORNER" },
              { id: "pb4", x: 310, y: 790, type: "SMOOTH" },
              { id: "pb5", x: 240, y: 1040, type: "CORNER" },
              { id: "pb6", x: 40, y: 1040, type: "CORNER" },
              { id: "pb7", x: -20, y: 750, type: "SMOOTH" },
            ],
            seamAllowanceMm: 15,
            grainline: { x1: 130, y1: 50, x2: 130, y2: 1000 },
          },
          {
            name: "Пояс притачной",
            category: "WAISTBAND",
            quantity: 1,
            isSymmetric: false,
            material: "Костюмный твил / хлопок",
            points: [
              { id: "pw1", x: 0, y: 0, type: "CORNER" },
              { id: "pw2", x: 740, y: 0, type: "CORNER" },
              { id: "pw3", x: 740, y: 70, type: "CORNER" },
              { id: "pw4", x: 0, y: 70, type: "CORNER" },
            ],
            seamAllowanceMm: 10,
            grainline: { x1: 100, y1: 35, x2: 640, y2: 35 },
          },
        ],
      },
    },
    {
      title: "Юбка А-силуэта (Трапеция)",
      category: "WOMENS_SKIRT",
      constructionType: "BASE_CONSTRUCTION",
      description: "Базовая юбка трапециевидного кроя с талиевыми вытачками и поясом.",
      baseDataJson: {
        category: "WOMENS_SKIRT",
        pieces: [
          {
            name: "Переднее полотнище (со сгибом)",
            category: "FRONT",
            quantity: 1,
            isSymmetric: true,
            material: "Костюмный твил / хлопок",
            points: [
              { id: "sk1", x: 0, y: 0, type: "CORNER" },
              { id: "sk2", x: 320, y: 0, type: "CORNER" },
              { id: "sk3", x: 240, y: 650, type: "SMOOTH" },
              { id: "sk4", x: 0, y: 660, type: "CORNER" },
            ],
            seamAllowanceMm: 15,
            grainline: { x1: 20, y1: 50, x2: 20, y2: 600 },
          },
          {
            name: "Заднее полотнище со средним швом",
            category: "BACK",
            quantity: 2,
            isSymmetric: true,
            material: "Костюмный твил / хлопок",
            points: [
              { id: "skb1", x: 0, y: 0, type: "CORNER" },
              { id: "skb2", x: 320, y: 0, type: "CORNER" },
              { id: "skb3", x: 240, y: 650, type: "SMOOTH" },
              { id: "skb4", x: 0, y: 660, type: "CORNER" },
            ],
            seamAllowanceMm: 15,
            grainline: { x1: 20, y1: 50, x2: 20, y2: 600 },
          },
        ],
      },
    },
  ];

  for (const tpl of templates) {
    const existing = await prisma.patternTemplate.findFirst({ where: { title: tpl.title } });
    if (!existing) {
      await prisma.patternTemplate.create({ data: tpl as any });
    }
  }
  console.log(`✓ Seeded ${templates.length} base pattern templates.`);

  // 4. Create Pilot Projects for 4 Categories
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" } });
  const cholponProduct = await prisma.product.findFirst({ where: { slug: "palto-oversayz-cholpon" } });

  const pilotProjects = [
    {
      title: "Пальто оверсайз «Чолпон» (Лимитированная серия)",
      slug: "project-palto-cholpon",
      category: "WOMENS_COAT",
      constructionType: "BASE_CONSTRUCTION",
      status: "APPROVED" as any,
      baseSize: "44",
      baseHeight: "170-176",
      productId: cholponProduct?.id,
      authorId: admin?.id,
      description: "Официальный инженерный CAD-проект выкроек пальто Чолпон со всеми деталями, швами и градацией 42-48.",
      templateIndex: 0,
    },
    {
      title: "Платье-футляр вечернее «Айпери»",
      slug: "project-dress-ayperi",
      category: "WOMENS_DRESS",
      constructionType: "DERIVED_MODELING",
      status: "IN_PROGRESS" as any,
      baseSize: "44",
      baseHeight: "164-170",
      authorId: admin?.id,
      description: "Конструкция платья с фигурным вырезом каре, нагрудными вытачками и застежкой-молнией в среднем шве спинки.",
      templateIndex: 1,
    },
    {
      title: "Брюки классические зауженные «Ала-Тоо»",
      slug: "project-pants-alatoo",
      category: "WOMENS_PANTS",
      constructionType: "BASE_CONSTRUCTION",
      status: "IN_PROGRESS" as any,
      baseSize: "44",
      baseHeight: "170-176",
      authorId: admin?.id,
      description: "Базовые брюки со стрелками, карманами с отрезным бочком и гульфиком.",
      templateIndex: 2,
    },
    {
      title: "Юбка-трапеция миди «Жийде»",
      slug: "project-skirt-jiyde",
      category: "WOMENS_SKIRT",
      constructionType: "BASE_CONSTRUCTION",
      status: "APPROVED" as any,
      baseSize: "44",
      baseHeight: "164-170",
      authorId: admin?.id,
      description: "Элегантная юбка миди А-силуэта с декоративной отстрочкой и поясом.",
      templateIndex: 3,
    },
  ];

  for (const prj of pilotProjects) {
    const existing = await prisma.garmentProject.findUnique({ where: { slug: prj.slug } });
    if (!existing) {
      const tpl = templates[prj.templateIndex];
      const created = await prisma.garmentProject.create({
        data: {
          title: prj.title,
          slug: prj.slug,
          category: prj.category,
          constructionType: prj.constructionType,
          status: prj.status,
          baseSize: prj.baseSize,
          baseHeight: prj.baseHeight,
          productId: prj.productId,
          authorId: prj.authorId,
          description: prj.description,
        },
      });

      // Populate pieces from template
      const basePieces = (tpl.baseDataJson as any).pieces || [];
      const createdPieceIds: string[] = [];

      for (let i = 0; i < basePieces.length; i++) {
        const bp = basePieces[i];
        const piece = await prisma.patternPiece.create({
          data: {
            projectId: created.id,
            name: bp.name,
            pieceCategory: bp.category,
            quantity: bp.quantity || 1,
            isSymmetric: bp.isSymmetric || false,
            materialName: bp.material,
            displayOrder: i + 1,
            colorHex: i === 0 ? "#B77D78" : i === 1 ? "#A58E80" : "#D8C4B3",
            geometryJson: {
              points: bp.points,
              seamAllowanceMm: bp.seamAllowanceMm || 10,
              grainline: bp.grainline,
              notches: bp.notches || [],
              internalLines: [],
            },
            areaMm2: 150000.0,
            perimeterMm: 2400.0,
          },
        });
        createdPieceIds.push(piece.id);
      }

      // Populate basic seams if present
      const baseSeams = (tpl.baseDataJson as any).seams || [];
      for (const bs of baseSeams) {
        if (createdPieceIds[bs.pieceAIndex] && createdPieceIds[bs.pieceBIndex]) {
          await prisma.seamConnection.create({
            data: {
              projectId: created.id,
              name: bs.name,
              pieceAId: createdPieceIds[bs.pieceAIndex],
              segmentAIndex: bs.segmentAIndex,
              pieceBId: createdPieceIds[bs.pieceBIndex],
              segmentBIndex: bs.segmentBIndex,
              direction: "SAME",
              seamType: "STANDARD",
              lengthMm: 450.0,
              mismatchMm: 2.0,
              status: "VALID",
            },
          });
        }
      }

      // Add audit log
      await prisma.constructorAuditLog.create({
        data: {
          projectId: created.id,
          userId: admin?.id,
          action: "PROJECT_CREATED",
          detailsJson: { source: "SEED_TEMPLATE", title: prj.title },
        },
      });
    }
  }

  console.log(`✓ Seeded ${pilotProjects.length} pilot garment projects across 4 categories.`);
  await prisma.$disconnect();
}

seedConstructor().catch((e) => {
  console.error("Seed error:", e);
  process.exit(1);
});
