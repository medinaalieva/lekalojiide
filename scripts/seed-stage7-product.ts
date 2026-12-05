import { PrismaClient, DifficultyLevel } from "@prisma/client";
import { assertTestEnvironmentSafe } from "../src/utils/test-data-guard";

const prisma = new PrismaClient();

async function main() {
  assertTestEnvironmentSafe("scripts/seed-stage7-product.ts");
  console.log("=== Seeding Stage 7 Pilot Product: Palto Cholpon ===");

  // 1. Category
  const category = await prisma.category.upsert({
    where: { slug: "zhakety-verkhnyaya-odezhda" },
    update: {
      title: "Жакеты и пальто",
      description: "Выкройки пальто, жакетов, тренчей и верхней одежды",
      isActive: true,
      displayOrder: 1,
    },
    create: {
      title: "Жакеты и пальто",
      slug: "zhakety-verkhnyaya-odezhda",
      description: "Выкройки пальто, жакетов, тренчей и верхней одежды",
      isActive: true,
      displayOrder: 1,
    },
  });
  console.log("Category created/updated:", category.id);

  // 2. Product
  const productId = "eea36d83-a7b8-4466-a855-699b7455aeae";
  const product = await prisma.product.upsert({
    where: { id: productId },
    update: {
      title: "Пальто оверсайз «Чолпон» (Лимитированная серия)",
      slug: "palto-oversayz-cholpon",
      description:
        "Двубортное пальто прямого свободного силуэта со спущенной линией плеча и классическим воротником с лацканами. Карманы прорезные с широкой листочкой в боковых швах. В комплект лекал включены припуски на швы 1 см, контрольные метки сопряжения швов и подробная инструкция по дублированию и влажно-тепловой обработке шерстяного полотна.",
      shortDescription: "Пальто свободного кроя с классическим английским воротником",
      basePrice: 550,
      bundlePrice: 1400,
      hasBundleOption: true,
      isNew: true,
      isBestseller: true,
      isPopular: true,
      isActive: true,
      difficultyLevel: DifficultyLevel.INTERMEDIATE,
      technicalDrawingUrl: "/images/products/palto-oversayz-cholpon-tech.jpg",
      categoryId: category.id,
      fabricDetails: {
        recommendation: "Пальтовые шерстяные и полушерстяные ткани, драп, сукно, букле, кашемир плотностью 380–520 г/м².",
        consumption: "При ширине ткани 140–150 см: для размеров 40–46 — 2.80–3.00 м; для размеров 48–54 — 3.20–3.50 м.",
        notions: "Подкладочная ткань (вискоза 100%) 2.20–2.60 м; дублерин на тканой основе 1.80 м; клеевая кромка 10 м; пуговицы диаметром 2.5–3.0 см — 4 шт; подплечники реглан — 1 пара.",
        measurements: "Длина изделия по спинке: 118 см. Прибавка по груди (Пг): +22 см к мерке обхвата груди (оверсайз).",
      },
    },
    create: {
      id: productId,
      title: "Пальто оверсайз «Чолпон» (Лимитированная серия)",
      slug: "palto-oversayz-cholpon",
      description:
        "Двубортное пальто прямого свободного силуэта со спущенной линией плеча и классическим воротником с лацканами. Карманы прорезные с широкой листочкой в боковых швах. В комплект лекал включены припуски на швы 1 см, контрольные метки сопряжения швов и подробная инструкция по дублированию и влажно-тепловой обработке шерстяного полотна.",
      shortDescription: "Пальто свободного кроя с классическим английским воротником",
      basePrice: 550,
      bundlePrice: 1400,
      hasBundleOption: true,
      isNew: true,
      isBestseller: true,
      isPopular: true,
      isActive: true,
      difficultyLevel: DifficultyLevel.INTERMEDIATE,
      technicalDrawingUrl: "/images/products/palto-oversayz-cholpon-tech.jpg",
      categoryId: category.id,
      fabricDetails: {
        recommendation: "Пальтовые шерстяные и полушерстяные ткани, драп, сукно, букле, кашемир плотностью 380–520 г/м².",
        consumption: "При ширине ткани 140–150 см: для размеров 40–46 — 2.80–3.00 м; для размеров 48–54 — 3.20–3.50 м.",
        notions: "Подкладочная ткань (вискоза 100%) 2.20–2.60 м; дублерин на тканой основе 1.80 м; клеевая кромка 10 м; пуговицы диаметром 2.5–3.0 см — 4 шт; подплечники реглан — 1 пара.",
        measurements: "Длина изделия по спинке: 118 см. Прибавка по груди (Пг): +22 см к мерке обхвата груди (оверсайз).",
      },
    },
  });
  console.log("Product created/updated:", product.id);

  // 3. Images
  await prisma.productImage.deleteMany({ where: { productId } });
  const images = [
    {
      imageUrl: "/images/products/palto-oversayz-cholpon-cover.jpg",
      altText: "Пальто оверсайз Чолпон — Главный образ",
      displayOrder: 1,
      isCover: true,
    },
    {
      imageUrl: "/images/products/palto-oversayz-cholpon-detail.jpg",
      altText: "Пальто оверсайз Чолпон — Детали кроя и карманы",
      displayOrder: 2,
      isCover: false,
    },
    {
      imageUrl: "/images/products/palto-oversayz-cholpon-tech.jpg",
      altText: "Пальто оверсайз Чолпон — Конструктивный CAD-чертеж",
      displayOrder: 3,
      isCover: false,
    },
  ];
  for (const img of images) {
    await prisma.productImage.create({
      data: {
        productId,
        imageUrl: img.imageUrl,
        altText: img.altText,
        displayOrder: img.displayOrder,
        isCover: img.isCover,
      },
    });
  }
  console.log("Images created:", images.length);

  // 4. Variants
  const sizes = await prisma.size.findMany();
  const heights = await prisma.height.findMany();
  const formats = await prisma.format.findMany();

  // Create variants for selected key sizes
  const sampleSizes = sizes.filter((s) => ["42", "44", "46", "48"].includes(s.code));
  const sampleHeights = heights.filter((h) => ["164-170", "170-176"].includes(h.code));
  const sampleFormats = formats.filter((f) => ["A4", "PLOTTER_900"].includes(f.code));

  let variantCount = 0;
  for (const s of sampleSizes) {
    for (const h of sampleHeights) {
      for (const f of sampleFormats) {
        const sku = `CHOLPON-${s.code}-${h.code}-${f.code}`;
        await prisma.productVariant.upsert({
          where: { sku },
          update: {
            isActive: true,
          },
          create: {
            productId,
            sizeId: s.id,
            heightId: h.id,
            formatId: f.id,
            sku,
            isActive: true,
          },
        });
        variantCount++;
      }
    }
  }
  console.log(`Variants created/verified: ${variantCount}`);

  // Find 44 / 170-176 / A4 variant for 3D model linking
  const sampleVariant = await prisma.productVariant.findFirst({
    where: {
      productId,
      size: { code: "44" },
      height: { code: "170-176" },
      format: { code: "A4" },
    },
  });

  // 5. Technical Drawings (Multi-View CAD)
  await prisma.productTechnicalDrawing.deleteMany({ where: { productId } });
  const drawingsData = [
    {
      title: "Вид спереди (CAD)",
      viewType: "FRONT",
      imageUrl: "/images/products/palto-oversayz-cholpon-tech.jpg",
      description: "Конструктивный CAD-чертеж переда: рельефы, двубортная застежка, листочки карманов и английский воротник с лацканами.",
      displayOrder: 1,
    },
    {
      title: "Вид сзади (CAD)",
      viewType: "BACK",
      imageUrl: "/images/products/palto-oversayz-cholpon-cover.jpg",
      description: "Конструкция спинки: средний шов со шлицей, реглан/спущенное плечо, посадка рукава.",
      displayOrder: 2,
    },
    {
      title: "Конструктивные узлы и детали",
      viewType: "DETAIL",
      imageUrl: "/images/products/palto-oversayz-cholpon-detail.jpg",
      description: "Схема дублирования клеевой кромкой, прорезной карман с широкой листочкой и обработка лацканов.",
      displayOrder: 3,
    },
  ];

  for (const d of drawingsData) {
    await prisma.productTechnicalDrawing.create({
      data: {
        productId,
        title: d.title,
        viewType: d.viewType,
        imageUrl: d.imageUrl,
        description: d.description,
        displayOrder: d.displayOrder,
      },
    });
  }
  console.log("Technical drawings created:", drawingsData.length);

  // 6. 3D Model
  await prisma.productModel3D.deleteMany({ where: { productId } });
  const model3d = await prisma.productModel3D.create({
    data: {
      productId,
      variantId: sampleVariant?.id || null,
      title: "3D-примерка пальто «Чолпон» (Терракот)",
      description: "Интерактивная 3D-модель посадки изделия, экспортированная из САПР CLO3D для базового размера 44 / 170–176 см.",
      s3Bucket: "product-models-3d",
      s3Key: `models3d/${productId}/palto-cholpon-sample.glb`,
      modelUrl: "/models/palto-cholpon-sample.glb",
      posterUrl: "/images/products/palto-oversayz-cholpon-cover.jpg",
      fileSizeBytes: BigInt(992),
      checksumSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      format: "GLB",
      sampleSize: "44 / 170–176 см",
      colorName: "Терракот",
      isPublished: true,
      version: 1,
      displayOrder: 1,
    },
  });
  console.log("3D Model created:", model3d.id, "Title:", model3d.title);

  console.log("=== Seed Completed Successfully ===");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
