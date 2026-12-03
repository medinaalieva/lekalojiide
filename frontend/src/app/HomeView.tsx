"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { Product, Category } from "../types";
import { api } from "../lib/api";
import { ProductCard } from "../components/catalog/ProductCard";
import { Button } from "../components/ui/Button";
import {
  ArrowRight,
  Scissors,
  Printer,
  Check,
  Download,
  Layers,
  Ruler,
  Sparkles,
  ShieldCheck,
  Shirt,
} from "lucide-react";

// Real genuine fallback products for offline/development mode
const FALLBACK_PRODUCTS: Product[] = [
  {
    id: "eea36d83-a7b8-4466-a855-699b7455aeae",
    title: "Пальто оверсайз «Чолпон» (Лимитированная серия)",
    slug: "palto-oversayz-cholpon",
    description: "Двубортное пальто свободного кроя с цельнокроеным воротником, спущенной линией плеча и глубокими карманами в швах. Лекала включают припуски 1 см и подробный гид по дублированию шерстяных тканей.",
    basePrice: 550,
    currentPrice: 550,
    bundlePrice: 1400,
    isNew: true,
    isBestseller: true,
    difficulty: "INTERMEDIATE",
    category: { id: "c-1", name: "Жакеты и верхняя одежда", title: "Жакеты и пальто", slug: "zhakety-verkhnyaya-odezhda" } as any,
    coverImage: "/images/products/palto-oversayz-cholpon-cover.jpg",
    images: ["/images/products/palto-oversayz-cholpon-cover.jpg", "/images/products/palto-oversayz-cholpon-detail.jpg", "/images/products/palto-oversayz-cholpon-tech.jpg"],
  },
  {
    id: "6bcf552c-626b-47fc-8202-b11932739a74",
    title: "Рубашка оверсайз «Basic»",
    slug: "rubashka-oversajz-basic",
    description: "Универсальная хлопковая рубашка свободного силуэта со спущенным плечом, классическим воротником на стойке и удлиненной спинкой.",
    basePrice: 400,
    currentPrice: 400,
    bundlePrice: 1100,
    isNew: true,
    difficulty: "BEGINNER",
    category: { id: "c-2", name: "Блузы и топы", title: "Блузки и топы", slug: "bluzy" } as any,
    coverImage: "/images/products/rubashka-oversajz-basic.jpg",
    images: ["/images/products/rubashka-oversajz-basic.jpg"],
  },
  {
    id: "f52d0cc9-07aa-48ee-bd2d-ce34cd8a413f",
    title: "Блузка с запахом «Шёлк»",
    slug: "bluzka-s-zapakhom-shyolk",
    description: "Женственная блуза с V-образным вырезом, мягкими драпировками по талии и удлиненным поясом для завязывания.",
    basePrice: 420,
    currentPrice: 420,
    bundlePrice: 1150,
    isPopular: true,
    difficulty: "INTERMEDIATE",
    category: { id: "c-2", name: "Блузы и топы", title: "Блузки и топы", slug: "bluzy" } as any,
    coverImage: "/images/products/bluzka-s-zapakhom-shyolk.jpg",
    images: ["/images/products/bluzka-s-zapakhom-shyolk.jpg"],
  },
  {
    id: "3001916a-33c6-4e51-942a-a09a53839033",
    title: "Жакет «Шанель»",
    slug: "zhaket-shanel",
    description: "Прямой укороченный жакет из твида с круглым вырезом без воротника, накладными карманами и отделкой тесьмой.",
    basePrice: 500,
    currentPrice: 500,
    bundlePrice: 1300,
    isBestseller: true,
    difficulty: "ADVANCED",
    category: { id: "c-1", name: "Жакеты и верхняя одежда", title: "Жакеты и пальто", slug: "zhakety-verkhnyaya-odezhda" } as any,
    coverImage: "/images/products/zhaket-shanel.jpg",
    images: ["/images/products/zhaket-shanel.jpg"],
  },
  {
    id: "3cbd43fb-389a-4042-a6ff-799bac0c7c09",
    title: "Домашнее платье «Нежность»",
    slug: "domashnee-plate-nezhnost",
    description: "Лаконичное платье в бельевом стиле на тонких регулируемых бретелях. Идеальный крой по косой обеспечивает мягкое облегание фигуры.",
    basePrice: 380,
    currentPrice: 380,
    bundlePrice: 950,
    isNew: true,
    difficulty: "BEGINNER",
    category: { id: "c-3", name: "Платья и сарафаны", title: "Платья и сарафаны", slug: "platya" } as any,
    coverImage: "/images/products/domashnee-plate-nezhnost.jpg",
    images: ["/images/products/domashnee-plate-nezhnost.jpg"],
  },
  {
    id: "0519553a-6fe1-47f4-91f3-73ffd02701e1",
    title: "Тренч «Классик»",
    slug: "trench-klassik",
    description: "Двубортный плащ с отлетной кокеткой, погонами, поясом с пряжкой и глубокими карманами с листочкой.",
    basePrice: 580,
    currentPrice: 580,
    bundlePrice: 1500,
    isBestseller: true,
    difficulty: "ADVANCED",
    category: { id: "c-1", name: "Жакеты и верхняя одежда", title: "Жакеты и пальто", slug: "zhakety-verkhnyaya-odezhda" } as any,
    coverImage: "/images/products/trench-klassik.jpg",
    images: ["/images/products/trench-klassik.jpg"],
  },
  {
    id: "d43bf382-9871-4617-8b5a-40135bd65980",
    title: "Пижамный комплект «Комфорт»",
    slug: "pizhamnyj-komplekt-komfort",
    description: "Уютный комплект из рубашки свободного силуэта на пуговицах с контрастным кантом и прямых брюк на эластичном поясе.",
    basePrice: 450,
    currentPrice: 450,
    bundlePrice: 1200,
    isPopular: true,
    difficulty: "BEGINNER",
    category: { id: "c-4", name: "Домашняя и спортивная одежда", title: "Домашняя одежда", slug: "domashnyaya-sportivnaya-odezhda" } as any,
    coverImage: "/images/products/pizhamnyj-komplekt-komfort.jpg",
    images: ["/images/products/pizhamnyj-komplekt-komfort.jpg"],
  },
  {
    id: "e96e6550-6f1d-4894-b192-6198a826c92c",
    title: "Спортивный костюм «Active»",
    slug: "sportivnyj-kostyum-active",
    description: "Костюм из плотного трикотажа: худи свободного кроя с двойным капюшоном и карманом-кенгуру, джоггеры с высокой посадкой.",
    basePrice: 480,
    currentPrice: 480,
    bundlePrice: 1250,
    isNew: true,
    difficulty: "BEGINNER",
    category: { id: "c-4", name: "Домашняя и спортивная одежда", title: "Спортивная одежда", slug: "domashnyaya-sportivnaya-odezhda" } as any,
    coverImage: "/images/products/sportivnyj-kostyum-active.jpg",
    images: ["/images/products/sportivnyj-kostyum-active.jpg"],
  },
];

interface HomepageConfigState {
  heroFeatured?: {
    isEnabled: boolean;
    isVisible: boolean;
    productId?: string | null;
    badge?: string;
    title?: string;
    subtitle?: string;
    description?: string;
    imageUrl?: string;
    buttonText?: string;
    buttonLink?: string;
    basePrice?: number;
    bundlePrice?: number | null;
    product?: {
      id?: string;
      title?: string;
      slug?: string;
      basePrice?: number;
      currentPrice?: number;
      bundlePrice?: number | null;
      coverImage?: string | null;
      images?: string[];
      categoryTitle?: string;
    } | null;
  };
  newArrivals?: {
    isEnabled: boolean;
    title?: string;
    subtitle?: string;
  };
  bestsellers?: {
    isEnabled: boolean;
    title?: string;
    subtitle?: string;
  };
}

export function HomeView() {
  const [products, setProducts] = useState<Product[]>(FALLBACK_PRODUCTS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [homepageConfig, setHomepageConfig] = useState<HomepageConfigState | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "dresses" | "bottoms" | "new">("all");
  const [heroImgError, setHeroImgError] = useState(false);

  useEffect(() => {
    async function loadData() {
      try {
        const [prodRes, catRes, homeRes] = await Promise.allSettled([
          api.get<{ success: boolean; data: Product[] }>("/api/v1/catalog/products?limit=24"),
          api.get<{ success: boolean; data: Category[] }>("/api/v1/catalog/categories"),
          api.get<{ success: boolean; data: HomepageConfigState }>("/api/v1/catalog/homepage"),
        ]);

        if (prodRes.status === "fulfilled" && prodRes.value) {
          const rawProds: Product[] = Array.isArray(prodRes.value.data)
            ? prodRes.value.data
            : Array.isArray((prodRes.value as any)?.items)
            ? (prodRes.value as any).items
            : Array.isArray(prodRes.value)
            ? (prodRes.value as any)
            : [];
          if (rawProds.length > 0) {
            setProducts(rawProds);
          }
        }
        if (catRes.status === "fulfilled" && catRes.value.data) {
          setCategories(catRes.value.data);
        }
        if (homeRes.status === "fulfilled" && homeRes.value.data) {
          setHomepageConfig(homeRes.value.data);
        }
      } catch (err) {
        console.warn("Using verified local fallback products:", err);
      }
    }

    loadData();
  }, []);

  // Filter products by active tab
  const tabProducts = useMemo(() => {
    const list = products.length ? products : FALLBACK_PRODUCTS;
    if (activeTab === "dresses") {
      return list
        .filter((p) => {
          const cat = (p.category as any)?.slug || (p.category as any)?.title || "";
          return (
            cat.toLowerCase().includes("plat") ||
            p.title.toLowerCase().includes("платье") ||
            p.title.toLowerCase().includes("сарафан")
          );
        })
        .slice(0, 8);
    }
    if (activeTab === "bottoms") {
      return list
        .filter((p) => {
          const cat = (p.category as any)?.slug || (p.category as any)?.title || "";
          return (
            cat.toLowerCase().includes("yubk") ||
            cat.toLowerCase().includes("bryuk") ||
            p.title.toLowerCase().includes("юбка") ||
            p.title.toLowerCase().includes("брюки") ||
            p.title.toLowerCase().includes("шорты")
          );
        })
        .slice(0, 8);
    }
    if (activeTab === "new") {
      return list
        .filter((p) => p.isNew || p.isDiscountActive || p.isBestseller)
        .slice(0, 8);
    }
    return list.slice(0, 8);
  }, [products, activeTab]);

  // Featured flagship item (guard against deprecated unreachable supabase.co URLs)
  const rawHeroImage =
    homepageConfig?.heroFeatured?.product?.coverImage ||
    homepageConfig?.heroFeatured?.imageUrl ||
    "/images/products/palto-oversayz-cholpon-cover.jpg";
  const currentHeroImage =
    rawHeroImage.includes("storage.supabase.co")
      ? "/images/products/palto-oversayz-cholpon-cover.jpg"
      : rawHeroImage;
  const currentHeroTitle =
    homepageConfig?.heroFeatured?.product?.title ||
    homepageConfig?.heroFeatured?.title ||
    "Пальто оверсайз «Чолпон»";
  const currentHeroButtonLink =
    homepageConfig?.heroFeatured?.product?.slug
      ? `/catalog/${homepageConfig.heroFeatured.product.slug}`
      : "/catalog/palto-oversayz-cholpon";
  const currentHeroBasePrice =
    homepageConfig?.heroFeatured?.product?.currentPrice ??
    homepageConfig?.heroFeatured?.basePrice ??
    550;

  // Pre-mapped standard category groups
  const categoryHighlights = [
    {
      title: "Платья и сарафаны",
      slug: "platya",
      desc: "Миди, макси и футляры",
      count: "8 моделей",
    },
    {
      title: "Юбки",
      slug: "yubki",
      desc: "Карандаш, складки и трапеции",
      count: "3 модели",
    },
    {
      title: "Брюки и шорты",
      slug: "bryuki-shorty",
      desc: "Палаццо, классика и бермуды",
      count: "4 модели",
    },
    {
      title: "Блузки и топы",
      slug: "bluzy",
      desc: "Рубашки оверсайз и топы",
      count: "3 модели",
    },
    {
      title: "Жакеты и пальто",
      slug: "zhakety-verkhnyaya-odezhda",
      desc: "Тренчи, жакеты и пальто",
      count: "4 модели",
    },
    {
      title: "Домашняя одежда",
      slug: "domashnyaya-sportivnaya-odezhda",
      desc: "Пижамы и костюмы",
      count: "3 модели",
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-white">
      {/* =================================================================== */}
      {/* 1. HERO SECTION (Clean Minimalist Editorial)                        */}
      {/* =================================================================== */}
      <section className="py-12 sm:py-16 lg:py-20 border-b border-[#EFECE6] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            {/* Left text column - 7 cols */}
            <div className="lg:col-span-7 space-y-6">
              <span className="text-xs text-[#8C7E75] uppercase tracking-wider font-medium block">
                Онлайн-магазин цифровых выкроек
              </span>

              <h1
                className="font-serif text-2xl sm:text-4xl lg:text-[42px] font-normal text-brand-chocolate tracking-tight leading-[1.2] break-words"
                style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
              >
                Выкройки для вашего гардероба
              </h1>

              <p className="text-base text-brand-graphite/85 max-w-xl leading-relaxed">
                Выбирайте модели, скачивайте PDF и создавайте одежду своими руками. Точные лекала с припусками на швы 1 см, европейская размерная сетка 40–60 и пошаговые инструкции.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link href="/catalog">
                  <Button variant="primary" size="lg" className="px-8 shadow-xs">
                    <span>Смотреть каталог</span>
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </Link>
                <Link
                  href="/catalog?categorySlug=platya"
                  className="text-sm font-medium text-brand-chocolate hover:text-brand-rose transition-colors py-2 px-1"
                >
                  Платья и сарафаны →
                </Link>
              </div>

              {/* Quiet features row */}
              <div className="pt-8 border-t border-[#EFECE6] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#6B655F]">
                <div className="flex items-center space-x-1.5">
                  <Check className="w-3.5 h-3.5 text-brand-rose stroke-[2]" />
                  <span>Печать A4 и плоттер</span>
                </div>
                <div className="flex items-center space-x-1.5">
                  <Check className="w-3.5 h-3.5 text-brand-rose stroke-[2]" />
                  <span>Припуски 1 см заложены</span>
                </div>
                <div className="flex items-center space-x-1.5">
                  <Check className="w-3.5 h-3.5 text-brand-rose stroke-[2]" />
                  <span>Мгновенный доступ к PDF</span>
                </div>
              </div>
            </div>

            {/* Right showcase column - 5 cols (Clean fashion photo) */}
            <div className="lg:col-span-5">
              <div className="max-w-md mx-auto">
                <Link href={currentHeroButtonLink} className="group block">
                  <div className="relative aspect-[3/4] bg-[#F7F5F2] rounded-xs overflow-hidden">
                    <img
                      src={currentHeroImage}
                      alt={`${currentHeroTitle} — LEKALOZHIYDE`}
                      className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-500 ease-out"
                      onError={() => setHeroImgError(true)}
                    />
                  </div>
                  <div className="mt-3 flex items-baseline justify-between text-xs text-[#8C7E75]">
                    <span className="font-medium text-brand-chocolate group-hover:text-brand-rose transition-colors">
                      {currentHeroTitle}
                    </span>
                    <span>от {currentHeroBasePrice} KGS</span>
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 2. CATEGORIES SECTION (Light, Clean Grid)                           */}
      {/* =================================================================== */}
      <section className="py-14 sm:py-16 bg-white border-b border-[#EFECE6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-baseline justify-between mb-8">
            <h2
              className="font-serif text-2xl sm:text-[26px] font-normal text-brand-chocolate"
              style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
            >
              Категории выкроек
            </h2>
            <Link
              href="/catalog"
              className="text-xs sm:text-sm text-[#8C7E75] hover:text-brand-chocolate transition-colors"
            >
              Весь каталог →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
            {categoryHighlights.map((cat) => (
              <Link
                key={cat.slug}
                href={`/catalog?categorySlug=${cat.slug}`}
                className="p-4 sm:p-5 bg-[#FAF8F5] hover:bg-[#F3EFE9] rounded-xs transition-colors group flex flex-col justify-between"
              >
                <div>
                  <h3 className="text-sm font-medium text-brand-chocolate group-hover:text-brand-rose transition-colors leading-snug">
                    {cat.title}
                  </h3>
                  <p className="text-xs text-[#8C7E75] mt-1 line-clamp-1">
                    {cat.desc}
                  </p>
                </div>
                <span className="text-[11px] text-[#A58E80] mt-4 block">
                  {cat.count}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 3. POPULAR PATTERNS (Tabs + Clean Product Grid)                     */}
      {/* =================================================================== */}
      <section className="py-14 sm:py-16 bg-white border-b border-[#EFECE6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between mb-8 gap-4">
            <div>
              <h2
                className="font-serif text-2xl sm:text-[26px] font-normal text-brand-chocolate"
                style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
              >
                Популярные выкройки
              </h2>
            </div>

            {/* Quiet, minimalist category tabs */}
            <div className="flex items-center space-x-4 sm:space-x-6 text-xs sm:text-sm border-b sm:border-none border-[#EFECE6] pb-2 sm:pb-0 overflow-x-auto">
              <button
                onClick={() => setActiveTab("all")}
                className={`transition-colors pb-0.5 whitespace-nowrap ${
                  activeTab === "all"
                    ? "text-brand-chocolate font-medium border-b border-brand-chocolate"
                    : "text-[#8C7E75] hover:text-brand-chocolate"
                }`}
              >
                Все модели
              </button>
              <button
                onClick={() => setActiveTab("dresses")}
                className={`transition-colors pb-0.5 whitespace-nowrap ${
                  activeTab === "dresses"
                    ? "text-brand-chocolate font-medium border-b border-brand-chocolate"
                    : "text-[#8C7E75] hover:text-brand-chocolate"
                }`}
              >
                Платья
              </button>
              <button
                onClick={() => setActiveTab("bottoms")}
                className={`transition-colors pb-0.5 whitespace-nowrap ${
                  activeTab === "bottoms"
                    ? "text-brand-chocolate font-medium border-b border-brand-chocolate"
                    : "text-[#8C7E75] hover:text-brand-chocolate"
                }`}
              >
                Юбки и брюки
              </button>
              <button
                onClick={() => setActiveTab("new")}
                className={`transition-colors pb-0.5 whitespace-nowrap ${
                  activeTab === "new"
                    ? "text-brand-chocolate font-medium border-b border-brand-chocolate"
                    : "text-[#8C7E75] hover:text-brand-chocolate"
                }`}
              >
                Новинки
              </button>
            </div>
          </div>

          {/* Product Cards Grid - Clean, generous spacing */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10">
            {tabProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>

          <div className="mt-12 text-center">
            <Link href="/catalog">
              <Button variant="outline" size="md" className="px-8 border-[#D8C4B3]">
                <span>Смотреть весь каталог ({products.length || 23})</span>
                <ArrowRight className="w-3.5 h-3.5 ml-2" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 4. HOW IT WORKS (Minimal 4 Steps)                                   */}
      {/* =================================================================== */}
      <section className="py-14 sm:py-16 bg-[#FAF8F5] border-b border-[#EFECE6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-10 text-center max-w-xl mx-auto">
            <h2
              className="font-serif text-2xl sm:text-[26px] font-normal text-brand-chocolate"
              style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
            >
              Как сшить изделие по выкройке
            </h2>
            <p className="text-xs sm:text-sm text-brand-graphite/75 mt-2">
              Простой и понятный процесс от выбора модели до готового изделия
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="space-y-2">
              <span className="font-serif text-xl sm:text-2xl text-brand-rose/60 block">01</span>
              <h3 className="text-sm font-medium text-brand-chocolate">Выберите размер</h3>
              <p className="text-xs text-brand-graphite/75 leading-relaxed">
                Сверьтесь с таблицей измерений (ОГ, ОТ, ОБ) и выберите нужный размер либо комплект ALL.
              </p>
            </div>

            <div className="space-y-2">
              <span className="font-serif text-xl sm:text-2xl text-brand-rose/60 block">02</span>
              <h3 className="text-sm font-medium text-brand-chocolate">Распечатайте PDF</h3>
              <p className="text-xs text-brand-graphite/75 leading-relaxed">
                Файлы на листах A4 с контрольным квадратом для домашнего принтера или рулонный плоттер.
              </p>
            </div>

            <div className="space-y-2">
              <span className="font-serif text-xl sm:text-2xl text-brand-rose/60 block">03</span>
              <h3 className="text-sm font-medium text-brand-chocolate">Раскроите ткань</h3>
              <p className="text-xs text-brand-graphite/75 leading-relaxed">
                Припуски на швы 1 см уже заложены в лекалах. Сэкономьте время на разметке ткани.
              </p>
            </div>

            <div className="space-y-2">
              <span className="font-serif text-xl sm:text-2xl text-brand-rose/60 block">04</span>
              <h3 className="text-sm font-medium text-brand-chocolate">Сшейте по инструкции</h3>
              <p className="text-xs text-brand-graphite/75 leading-relaxed">
                Подробная иллюстрированная инструкция сопровождает каждый этап пошива изделия.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 5. ABOUT THE BRAND (Editorial Story)                                */}
      {/* =================================================================== */}
      <section className="py-16 sm:py-20 bg-white border-b border-[#EFECE6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
            <div className="lg:col-span-5">
              <div className="relative aspect-[4/5] bg-[#F7F5F2] rounded-xs overflow-hidden max-w-md mx-auto">
                <img
                  src="/images/products/palto-oversayz-cholpon-tech.jpg"
                  alt="Технические лекала LEKALOZHIYDE"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>

            <div className="lg:col-span-7 space-y-5">
              <span className="text-xs text-[#8C7E75] uppercase tracking-wider font-medium block">
                О бренде LEKALOZHIYDE
              </span>

              <h2
                className="font-serif text-2xl sm:text-3xl font-normal text-brand-chocolate leading-tight"
                style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
              >
                Точность кроя и эстетика деталей
              </h2>

              <p className="text-sm sm:text-base text-brand-graphite/85 leading-relaxed">
                LEKALOZHIYDE помогает создавать одежду с удовольствием. Мы разрабатываем аккуратные выкройки с выверенной посадкой, припусками на швы и понятными схемами сборки.
              </p>

              <div className="space-y-3 pt-2 text-xs sm:text-sm text-brand-graphite/80">
                <div className="flex items-start space-x-3">
                  <Check className="w-4 h-4 text-brand-rose shrink-0 mt-0.5 stroke-[2]" />
                  <span>Европейская размерная сетка 40–60 с анатомическими прибавками</span>
                </div>
                <div className="flex items-start space-x-3">
                  <Check className="w-4 h-4 text-brand-rose shrink-0 mt-0.5 stroke-[2]" />
                  <span>Припуски 1 см включены во все детали выкроек</span>
                </div>
                <div className="flex items-start space-x-3">
                  <Check className="w-4 h-4 text-brand-rose shrink-0 mt-0.5 stroke-[2]" />
                  <span>Контрольный квадрат 10×10 см для точной проверки масштаба печати</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 6. CALL TO ACTION (Calm Transition)                                 */}
      {/* =================================================================== */}
      <section className="py-16 sm:py-20 bg-[#FAF8F5]">
        <div className="max-w-2xl mx-auto px-4 text-center space-y-4">
          <h2
            className="font-serif text-2xl sm:text-3xl font-normal text-brand-chocolate"
            style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
          >
            Твоя идея. Твоя форма.
          </h2>

          <p className="text-sm text-brand-graphite/75 leading-relaxed">
            Создайте свой идеальный гардероб. Выбирайте понравившуюся модель и скачивайте PDF-выкройку прямо сейчас.
          </p>

          <div className="pt-2">
            <Link href="/catalog">
              <Button variant="primary" size="lg" className="px-8 shadow-xs">
                <span>Перейти в каталог</span>
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
