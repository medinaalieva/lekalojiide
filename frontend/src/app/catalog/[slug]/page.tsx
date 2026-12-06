import { Metadata } from "next";
import { notFound } from "next/navigation";
import ProductDetailView from "./ProductDetailView";
import { Product } from "../../../types";
import { LEGAL_CONFIG } from "../../../config/legal";

interface PageProps {
  params: { slug: string };
}

// Fallback verified products with complete details for offline/preview mode
const FALLBACK_PRODUCT_DETAILS: Record<string, any> = {
  "palto-oversayz-cholpon": {
    id: "eea36d83-a7b8-4466-a855-699b7455aeae",
    title: "Пальто оверсайз «Чолпон» (Лимитированная серия)",
    slug: "palto-oversayz-cholpon",
    description: "Двубортное пальто прямого свободного силуэта со спущенной линией плеча и классическим воротником с лацканами. Карманы прорезные с широкой листочкой в боковых швах. В комплект лекал включены припуски на швы 1 см, контрольные метки сопряжения швов и подробная инструкция по дублированию и влажно-тепловой обработке шерстяного полотна.",
    basePrice: 550,
    currentPrice: 550,
    bundlePrice: 1400,
    isNew: true,
    isBestseller: true,
    difficulty: "INTERMEDIATE",
    category: { id: "c-1", name: "Жакеты и верхняя одежда", title: "Жакеты и пальто", slug: "zhakety-verkhnyaya-odezhda" } as any,
    coverImage: "/images/products/palto-oversayz-cholpon-cover.jpg",
    images: [
      "/images/products/palto-oversayz-cholpon-cover.jpg",
      "/images/products/palto-oversayz-cholpon-detail.jpg",
      "/images/products/palto-oversayz-cholpon-tech.jpg",
    ],
    technicalDrawingUrl: "/images/products/palto-oversayz-cholpon-tech.jpg",
    technicalDrawings: [
      {
        id: "td-palto-1",
        title: "Вид спереди (CAD)",
        viewType: "FRONT",
        imageUrl: "/images/products/palto-oversayz-cholpon-tech.jpg",
        description: "Конструктивный CAD-чертеж переда: рельефы, двубортная застежка, листочки карманов и английский воротник.",
        displayOrder: 1,
      },
      {
        id: "td-palto-2",
        title: "Вид сзади (CAD)",
        viewType: "BACK",
        imageUrl: "/images/products/palto-oversayz-cholpon-cover.jpg",
        description: "Конструкция спинки: средний шов со шлицей, реглан/спущенное плечо, посадка рукава.",
        displayOrder: 2,
      },
      {
        id: "td-palto-3",
        title: "Узлы и обработка",
        viewType: "DETAIL",
        imageUrl: "/images/products/palto-oversayz-cholpon-detail.jpg",
        description: "Схема дублирования клеевой кромкой, прорезной карман с листочкой и обработка лацканов.",
        displayOrder: 3,
      },
    ],
    models3d: [
      {
        id: "model-palto-1",
        title: "[ДЕМО-ОБРАЗЕЦ] Тест 3D-рендера",
        modelUrl: "/models/palto-cholpon-sample.glb",
        posterUrl: "/images/products/palto-oversayz-cholpon-cover.jpg",
        sampleSize: "44 / 170 см",
        colorName: "Терракот",
        fileSizeBytes: 992,
        format: "GLB",
        isPublished: true,
        version: 1,
        displayOrder: 1,
        description: "Инженерный тестовый образец для проверки работы 3D-движка в браузере. Финальная симуляция посадки из САПР CLO3D ожидается от конструктора.",
      },
    ],
    modelParameters: "Рост модели на фото 172 см, параметры 86-62-92, на модели надет размер 44, ростовая группа 170–176 см.",
    variants: [
      { id: "v1", size: { code: "42", label: "42 (ОГ 84, ОБ 90)" }, height: { code: "164-170", label: "164-170 см" }, format: { code: "A4", label: "А4 (принтер)" }, price: 550, isAvailable: true } as any,
      { id: "v2", size: { code: "44", label: "44 (ОГ 88, ОБ 94)" }, height: { code: "170-176", label: "170-176 см" }, format: { code: "A4", label: "А4 (принтер)" }, price: 550, isAvailable: true } as any,
      { id: "v3", size: { code: "46", label: "46 (ОГ 92, ОБ 98)" }, height: { code: "170-176", label: "170-176 см" }, format: { code: "PLOTTER_900", label: "Плоттер 900 мм" }, price: 550, isAvailable: true } as any,
      { id: "v4", size: { code: "48", label: "48 (ОГ 96, ОБ 102)" }, height: { code: "164-170", label: "164-170 см" }, format: { code: "A4", label: "А4 (принтер)" }, price: 550, isAvailable: true } as any,
      { id: "v-all", size: "ALL", height: "164-176", format: "A4 + PLOTTER", price: 1400, isAvailable: true } as any,
    ],
  },
  "rubashka-oversajz-basic": {
    id: "6bcf552c-626b-47fc-8202-b11932739a74",
    title: "Рубашка оверсайз «Basic»",
    slug: "rubashka-oversajz-basic",
    description: "Базовая рубашка свободного силуэта со спущенным плечом, классическим воротником на отрезной стойке и застёжкой на пуговицы по центру переда. На спинке кокетка со встречной складкой. Рукав рубашечный с манжетой на пуговицах.",
    basePrice: 400,
    currentPrice: 400,
    bundlePrice: 1100,
    isNew: true,
    difficulty: "BEGINNER",
    category: { id: "c-2", name: "Блузы и топы", title: "Блузки и топы", slug: "bluzy" } as any,
    coverImage: "/images/products/rubashka-oversajz-basic.jpg",
    images: ["/images/products/rubashka-oversajz-basic.jpg"],
    variants: [
      { id: "v-b1", size: { code: "44", label: "44 (ОГ 88, ОБ 94)" }, height: { code: "164-170", label: "164-170 см" }, format: { code: "A4", label: "А4 (принтер)" }, price: 400, isAvailable: true } as any,
      { id: "v-b2", size: { code: "46", label: "46 (ОГ 92, ОБ 98)" }, height: { code: "164-170", label: "164-170 см" }, format: { code: "A4", label: "А4 (принтер)" }, price: 400, isAvailable: true } as any,
    ],
  },
  "bluzka-s-zapakhom-shyolk": {
    id: "f52d0cc9-07aa-48ee-bd2d-ce34cd8a413f",
    title: "Блузка с запахом «Шёлк»",
    slug: "bluzka-s-zapakhom-shyolk",
    description: "Элегантная блуза с V-образным запахом и драпировкой по талии. Идеально сочетается с брюками палаццо и юбками миди.",
    basePrice: 420,
    currentPrice: 420,
    bundlePrice: 1150,
    isPopular: true,
    difficulty: "INTERMEDIATE",
    category: { id: "c-2", name: "Блузы и топы", title: "Блузки и топы", slug: "bluzy" } as any,
    coverImage: "/images/products/bluzka-s-zapakhom-shyolk.jpg",
    images: ["/images/products/bluzka-s-zapakhom-shyolk.jpg"],
  },
  "zhaket-shanel": {
    id: "3001916a-33c6-4e51-942a-a09a53839033",
    title: "Жакет «Шанель»",
    slug: "zhaket-shanel",
    description: "Классический укороченный твидовый жакет прямого силуэта без воротника с отделкой декоративной тесьмой и металлическими пуговицами.",
    basePrice: 500,
    currentPrice: 500,
    bundlePrice: 1300,
    isBestseller: true,
    difficulty: "ADVANCED",
    category: { id: "c-1", name: "Жакеты и верхняя одежда", title: "Жакеты и пальто", slug: "zhakety-verkhnyaya-odezhda" } as any,
    coverImage: "/images/products/zhaket-shanel.jpg",
    images: ["/images/products/zhaket-shanel.jpg"],
  },
};

type ProductFetchResult =
  | { kind: "success"; product: Product }
  | { kind: "not_found" }
  | { kind: "error"; error: string; status?: number };

async function getProduct(slug: string): Promise<ProductFetchResult> {
  const baseUrl =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:4000";

  try {
    const res = await fetch(`${baseUrl}/api/v1/catalog/products/${slug}`, {
      next: { revalidate: 60 },
    });

    if (res.status === 404) {
      if (FALLBACK_PRODUCT_DETAILS[slug]) {
        return { kind: "success", product: FALLBACK_PRODUCT_DETAILS[slug] as Product };
      }
      return { kind: "not_found" };
    }

    if (!res.ok) {
      if (FALLBACK_PRODUCT_DETAILS[slug]) {
        return { kind: "success", product: FALLBACK_PRODUCT_DETAILS[slug] as Product };
      }
      return {
        kind: "error",
        error: `Ошибка API каталога (${res.status})`,
        status: res.status,
      };
    }

    const json = await res.json();
    if (json.success && json.data) {
      return { kind: "success", product: json.data };
    }

    if (FALLBACK_PRODUCT_DETAILS[slug]) {
      return { kind: "success", product: FALLBACK_PRODUCT_DETAILS[slug] as Product };
    }

    return {
      kind: "error",
      error: json.error?.message || "Не удалось получить данные выкройки",
    };
  } catch (err: any) {
    if (FALLBACK_PRODUCT_DETAILS[slug]) {
      return { kind: "success", product: FALLBACK_PRODUCT_DETAILS[slug] as Product };
    }
    return {
      kind: "error",
      error: err.message || "Сервер временно недоступен",
    };
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "https://lekalojiide.vercel.app");

  const result = await getProduct(params.slug);

  if (result.kind === "success") {
    const product = result.product;
    const title = `${product.title} — Выкройка PDF`;
    const description =
      product.shortDescription ||
      product.description?.slice(0, 160) ||
      `Электронная выкройка одежды в формате PDF для печати на бытовом принтере и плоттере от профессионального конструктора ${LEGAL_CONFIG.brandName}.`;

    return {
      title,
      description,
      alternates: {
        canonical: `/catalog/${params.slug}`,
      },
      openGraph: {
        title,
        description,
        url: `${siteUrl}/catalog/${params.slug}`,
        siteName: LEGAL_CONFIG.brandName,
        locale: "ru_RU",
        type: "website",
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
      },
    };
  }

  return {
    title: "Каталог выкроек",
    description: "Электронные выкройки одежды в PDF для самостоятельного пошива.",
  };
}

export default async function ProductPage({ params }: PageProps) {
  const result = await getProduct(params.slug);

  if (result.kind === "not_found") {
    notFound();
  }

  if (result.kind === "error") {
    return (
      <ProductDetailView
        key={params.slug}
        slug={params.slug}
        initialProduct={null}
        initialError={result.error}
      />
    );
  }

  return (
    <ProductDetailView
      key={params.slug}
      slug={params.slug}
      initialProduct={result.product}
    />
  );
}
