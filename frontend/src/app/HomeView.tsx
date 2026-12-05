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
  Layers,
  Ruler,
  Sparkles,
  Box,
  BookOpen,
  SlidersHorizontal,
  Shirt,
  FileCheck,
} from "lucide-react";

const FALLBACK_PRODUCTS: Product[] = [
  {
    id: "eea36d83-a7b8-4466-a855-699b7455aeae",
    title: "Пальто оверсайз «Чолпон» (Лимитированная серия)",
    slug: "palto-oversayz-cholpon",
    description:
      "Двубортное пальто свободного кроя с цельнокроеным воротником, спущенной линией плеча и глубокими карманами в швах. Лекала включают припуски 1 см и подробный гид по дублированию шерстяных тканей.",
    basePrice: 550,
    currentPrice: 550,
    bundlePrice: 1400,
    isNew: true,
    isBestseller: true,
    difficulty: "INTERMEDIATE",
    category: {
      id: "c-1",
      name: "Жакеты и верхняя одежда",
      title: "Жакеты и пальто",
      slug: "zhakety-verkhnyaya-odezhda",
    } as any,
    coverImage: "/images/products/palto-oversayz-cholpon-cover.jpg",
    images: [
      "/images/products/palto-oversayz-cholpon-cover.jpg",
      "/images/products/palto-oversayz-cholpon-detail.jpg",
      "/images/products/palto-oversayz-cholpon-tech.jpg",
    ],
  },
  {
    id: "6bcf552c-626b-47fc-8202-b11932739a74",
    title: "Рубашка оверсайз «Basic»",
    slug: "rubashka-oversajz-basic",
    description:
      "Универсальная хлопковая рубашка свободного силуэта со спущенным плечом, классическим воротником на стойке и удлиненной спинкой.",
    basePrice: 400,
    currentPrice: 400,
    bundlePrice: 1100,
    isNew: true,
    difficulty: "BEGINNER",
    category: {
      id: "c-2",
      name: "Блузы и топы",
      title: "Блузки и топы",
      slug: "bluzy",
    } as any,
    coverImage: "/images/products/rubashka-oversajz-basic.jpg",
    images: ["/images/products/rubashka-oversajz-basic.jpg"],
  },
  {
    id: "f52d0cc9-07aa-48ee-bd2d-ce34cd8a413f",
    title: "Блузка с запахом «Шёлк»",
    slug: "bluzka-s-zapakhom-shyolk",
    description:
      "Женственная блуза с V-образным вырезом, мягкими драпировками по талии и удлиненным поясом для завязывания.",
    basePrice: 420,
    currentPrice: 420,
    bundlePrice: 1150,
    isPopular: true,
    difficulty: "INTERMEDIATE",
    category: {
      id: "c-2",
      name: "Блузы и топы",
      title: "Блузки и топы",
      slug: "bluzy",
    } as any,
    coverImage: "/images/products/bluzka-s-zapakhom-shyolk.jpg",
    images: ["/images/products/bluzka-s-zapakhom-shyolk.jpg"],
  },
  {
    id: "3001916a-33c6-4e51-942a-a09a53839033",
    title: "Жакет «Шанель»",
    slug: "zhaket-shanel",
    description:
      "Прямой укороченный жакет из твида с круглым вырезом без воротника, накладными карманами и отделкой тесьмой.",
    basePrice: 500,
    currentPrice: 500,
    bundlePrice: 1300,
    isBestseller: true,
    difficulty: "ADVANCED",
    category: {
      id: "c-1",
      name: "Жакеты и верхняя одежда",
      title: "Жакеты и пальто",
      slug: "zhakety-verkhnyaya-odezhda",
    } as any,
    coverImage: "/images/products/zhaket-shanel.jpg",
    images: ["/images/products/zhaket-shanel.jpg"],
  },
  {
    id: "3cbd43fb-389a-4042-a6ff-799bac0c7c09",
    title: "Домашнее платье «Нежность»",
    slug: "domashnee-plate-nezhnost",
    description:
      "Лаконичное платье в бельевом стиле на тонких регулируемых бретелях. Идеальный крой по косой обеспечивает мягкое облегание фигуры.",
    basePrice: 380,
    currentPrice: 380,
    bundlePrice: 950,
    isNew: true,
    difficulty: "BEGINNER",
    category: {
      id: "c-3",
      name: "Платья и сарафаны",
      title: "Платья и сарафаны",
      slug: "platya",
    } as any,
    coverImage: "/images/products/domashnee-plate-nezhnost.jpg",
    images: ["/images/products/domashnee-plate-nezhnost.jpg"],
  },
  {
    id: "0519553a-6fe1-47f4-91f3-73ffd02701e1",
    title: "Тренч «Классик»",
    slug: "trench-klassik",
    description:
      "Двубортный плащ с отлетной кокеткой, погонами, поясом с пряжкой и глубокими карманами с листочкой.",
    basePrice: 580,
    currentPrice: 580,
    bundlePrice: 1500,
    isBestseller: true,
    difficulty: "ADVANCED",
    category: {
      id: "c-1",
      name: "Жакеты и верхняя одежда",
      title: "Жакеты и пальто",
      slug: "zhakety-verkhnyaya-odezhda",
    } as any,
    coverImage: "/images/products/trench-klassik.jpg",
    images: ["/images/products/trench-klassik.jpg"],
  },
  {
    id: "d43bf382-9871-4617-8b5a-40135bd65980",
    title: "Пижамный комплект «Комфорт»",
    slug: "pizhamnyj-komplekt-komfort",
    description:
      "Уютный комплект из рубашки свободного силуэта на пуговицах с контрастным кантом и прямых брюк на эластичном поясе.",
    basePrice: 450,
    currentPrice: 450,
    bundlePrice: 1200,
    isPopular: true,
    difficulty: "BEGINNER",
    category: {
      id: "c-4",
      name: "Домашняя и спортивная одежда",
      title: "Домашняя одежда",
      slug: "domashnyaya-sportivnaya-odezhda",
    } as any,
    coverImage: "/images/products/pizhamnyj-komplekt-komfort.jpg",
    images: ["/images/products/pizhamnyj-komplekt-komfort.jpg"],
  },
  {
    id: "e96e6550-6f1d-4894-b192-6198a826c92c",
    title: "Спортивный костюм «Active»",
    slug: "sportivnyj-kostyum-active",
    description:
      "Костюм из плотного трикотажа: худи свободного кроя с двойным капюшоном и карманом-кенгуру, джоггеры с высокой посадкой.",
    basePrice: 480,
    currentPrice: 480,
    bundlePrice: 1250,
    isNew: true,
    difficulty: "BEGINNER",
    category: {
      id: "c-4",
      name: "Домашняя и спортивная одежда",
      title: "Спортивная одежда",
      slug: "domashnyaya-sportivnaya-odezhda",
    } as any,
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

const CATEGORIES_SHOWCASE = [
  { title: "Платья и сарафаны", subtitle: "Базовые и вечерние силуэты", slug: "platya" },
  { title: "Юбки", subtitle: "Прямые, трапеция, с запахом", slug: "yubki" },
  { title: "Брюки и шорты", subtitle: "Точная посадка по талии", slug: "bryuki-shorty" },
  { title: "Блузки и топы", subtitle: "Шёлк, хлопок и лён", slug: "bluzy" },
  { title: "Жакеты и пальто", subtitle: "Верхняя одежда с подкладкой", slug: "zhakety-verkhnyaya-odezhda" },
  { title: "Дом и спорт", subtitle: "Комфортные капсульные комплекты", slug: "domashnyaya-sportivnaya-odezhda" },
];

const JOURNEY_STEPS = [
  {
    step: "01",
    title: "Выберите категорию",
    desc: "Платья, юбки, брюки, блузы, жакеты и верхняя одежда.",
  },
  {
    step: "02",
    title: "Подберите модель",
    desc: "Изучите фото посадки, техрисунок и рекомендации по тканям.",
  },
  {
    step: "03",
    title: "Укажите размер или мерки",
    desc: "Выберите нужный размер и рост или используйте индивидуальные параметры.",
  },
  {
    step: "04",
    title: "Проверьте детали и посадку",
    desc: "Точные линии кроя, припуски 1 см, 2D-чертежи и 3D-примерка.",
  },
  {
    step: "05",
    title: "Получите готовый файл",
    desc: "Мгновенная загрузка PDF A4, плоттера или DXF в личной библиотеке.",
  },
];

const PLATFORM_CAPABILITIES = [
  {
    icon: Ruler,
    title: "Индивидуальные мерки",
    desc: "Учёт точных параметров фигуры и ростовых групп для аккуратной посадки без сложных подгонок.",
  },
  {
    icon: Sparkles,
    title: "Автоматическое построение",
    desc: "Конструкторская база рассчитывает геометрию деталей по проверенным методикам кроя.",
  },
  {
    icon: SlidersHorizontal,
    title: "2D-редактор и техрисунки",
    desc: "Чёткие контуры, контрольные метки, долевая нить, вытачки и припуски на швы.",
  },
  {
    icon: Box,
    title: "3D-примерка на манекене",
    desc: "Визуальная оценка силуэта, объёмов и пропорций модели до раскроя ткани.",
  },
  {
    icon: Printer,
    title: "Экспорт PDF A4, плоттер и DXF",
    desc: "Масштаб 1:1 с тестовым квадратом — для домашнего принтера, типографии или САПР.",
  },
  {
    icon: BookOpen,
    title: "Личная библиотека выкроек",
    desc: "Все купленные модели, версии файлов и инструкции по пошиву всегда под рукой в кабинете.",
  },
];

export function HomeView() {
  const [products, setProducts] = useState<Product[]>(FALLBACK_PRODUCTS);
  const [homepageConfig, setHomepageConfig] = useState<HomepageConfigState | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "dresses" | "bottoms" | "new">("all");
  const [heroImgError, setHeroImgError] = useState(false);

  useEffect(() => {
    async function loadData() {
      try {
        const [prodRes, homeRes] = await Promise.allSettled([
          api.get<{ success: boolean; data: Product[] }>("/api/v1/catalog/products?limit=24"),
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
        if (homeRes.status === "fulfilled" && homeRes.value.data) {
          setHomepageConfig(homeRes.value.data);
        }
      } catch (err) {
        console.warn("Using verified local fallback products:", err);
      }
    }

    loadData();
  }, []);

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
            p.title.toLowerCase().includes("юбк") ||
            p.title.toLowerCase().includes("брюк")
          );
        })
        .slice(0, 8);
    }
    if (activeTab === "new") {
      return list.filter((p) => p.isNew).slice(0, 8);
    }
    return list.slice(0, 8);
  }, [products, activeTab]);

  // Featured hero product: only use homepageConfig.heroFeatured if its linked product actually exists;
  // otherwise pick the first real product with a cover image so the hero never links to a 404 or broken image.
  const heroFeatured = homepageConfig?.heroFeatured;
  const hasValidHeroConfig = Boolean(heroFeatured?.isEnabled && heroFeatured?.product?.slug);
  const firstProductWithCover =
    products.find((p) => Boolean(p.coverImage)) || products[0] || FALLBACK_PRODUCTS[0];
  const featuredProduct = hasValidHeroConfig ? heroFeatured!.product! : firstProductWithCover;

  const heroImageUrl = hasValidHeroConfig
    ? heroFeatured?.imageUrl || featuredProduct?.coverImage || ""
    : featuredProduct?.coverImage ||
      (Array.isArray(featuredProduct?.images) && featuredProduct.images.length > 0
        ? typeof featuredProduct.images[0] === "string"
          ? featuredProduct.images[0]
          : (featuredProduct.images[0] as any)?.imageUrl
        : "");
  const heroProductLink = hasValidHeroConfig
    ? heroFeatured?.buttonLink || `/catalog/${featuredProduct.slug}`
    : featuredProduct?.slug
    ? `/catalog/${featuredProduct.slug}`
    : "/catalog";
  const heroProductTitle = hasValidHeroConfig
    ? heroFeatured?.title || featuredProduct?.title || "Выбор редакции"
    : featuredProduct?.title || "Каталог выкроек";
  const heroProductPrice = hasValidHeroConfig
    ? heroFeatured?.basePrice ?? featuredProduct?.currentPrice ?? featuredProduct?.basePrice ?? 0
    : featuredProduct?.currentPrice ?? featuredProduct?.basePrice ?? 0;

  return (
    <div className="bg-white">
      {/* 1. EDITORIAL HERO SECTION */}
      <section className="relative bg-[#FAF8F5] border-b border-[#EAE4DC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white border border-[#E6DFD6] text-xs text-brand-chocolate">
                <Sparkles className="w-3.5 h-3.5 text-brand-rose" />
                <span>Цифровые выкройки и онлайн-конструирование</span>
              </div>

              <h1
                className="font-serif text-3xl sm:text-4xl lg:text-[46px] font-normal text-brand-chocolate leading-[1.14] tracking-tight"
                style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
              >
                Выкройки одежды с точной посадкой и готовыми файлами для пошива
              </h1>

              <p className="text-sm sm:text-base text-brand-graphite/80 leading-relaxed max-w-xl">
                Выбирайте современные модели из каталога или создавайте лекала с учётом индивидуальных параметров. Каждая выкройка включает припуски на швы, понятную инструкцию и форматы для печати A4, плоттера и DXF.
              </p>

              {/* Primary CTAs */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <Link href="/catalog" className="w-full sm:w-auto">
                  <Button size="lg" className="w-full sm:w-auto">
                    <span>Перейти в каталог</span>
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </Link>
                <a href="#how-it-works" className="w-full sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto bg-white/70">
                    Как это работает
                  </Button>
                </a>
              </div>

              {/* Clean Trust Row */}
              <div className="pt-4 border-t border-[#E8E1D8] grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs text-brand-graphite/80">
                <div className="flex items-center space-x-2">
                  <Check className="w-4 h-4 text-brand-rose shrink-0" />
                  <span>Размеры 40–60 и 3 ростовки</span>
                </div>
                <div className="flex items-center space-x-2">
                  <Check className="w-4 h-4 text-brand-rose shrink-0" />
                  <span>Печать A4, плоттер и DXF</span>
                </div>
                <div className="flex items-center space-x-2 col-span-2 sm:col-span-1">
                  <Check className="w-4 h-4 text-brand-rose shrink-0" />
                  <span>Доступ сразу после оплаты</span>
                </div>
              </div>
            </div>

            {/* Right Editorial Featured Card */}
            <div className="lg:col-span-5">
              <Link
                href={heroProductLink}
                className="group block bg-white rounded-xl border border-[#EAE4DC] p-3 sm:p-4 shadow-sm hover:shadow-md transition-all duration-300"
              >
                <div className="relative aspect-[4/5] rounded-lg overflow-hidden bg-[#F5EFE7]">
                  {heroImageUrl && !heroImgError ? (
                    <img
                      src={heroImageUrl}
                      alt={heroProductTitle}
                      onError={() => setHeroImgError(true)}
                      className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#A58E80]">
                      <Scissors className="w-10 h-10 stroke-[1.2]" />
                    </div>
                  )}
                  <div className="absolute top-3 left-3">
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-medium bg-white/95 text-brand-chocolate border border-[#EAE4DC] shadow-2xs">
                      {heroFeatured?.badge || "Выбор редакции"}
                    </span>
                  </div>
                </div>

                <div className="pt-3.5 px-1 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#8C7E75] uppercase tracking-wider">
                      Готовая PDF-выкройка
                    </p>
                    <h2 className="text-sm sm:text-base font-medium text-brand-chocolate truncate mt-0.5">
                      {heroProductTitle}
                    </h2>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-sm sm:text-base font-semibold text-brand-chocolate block">
                      {Number(heroProductPrice).toLocaleString("ru-RU")} KGS
                    </span>
                    <span className="text-[11px] text-brand-rose font-medium group-hover:underline">
                      Открыть →
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. CATEGORIES QUICK NAVIGATION */}
      <section className="py-12 sm:py-16 bg-white border-b border-[#EFECE6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-8">
            <div>
              <span className="text-xs uppercase tracking-widest text-brand-rose font-medium">
                Навигация по гардеробу
              </span>
              <h2
                className="font-serif text-2xl sm:text-3xl font-normal text-brand-chocolate mt-1"
                style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
              >
                Категории выкроек
              </h2>
            </div>
            <Link
              href="/catalog"
              className="text-xs sm:text-sm font-medium text-brand-chocolate hover:text-brand-rose inline-flex items-center space-x-1 transition-colors"
            >
              <span>Смотреть весь каталог</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
            {CATEGORIES_SHOWCASE.map((cat) => (
              <Link
                key={cat.slug}
                href={`/catalog?categorySlug=${cat.slug}`}
                className="group p-4 sm:p-5 rounded-lg bg-[#FAF8F5] border border-[#EFEAE3] hover:border-brand-rose/60 hover:bg-white hover:shadow-xs transition-all flex flex-col justify-between min-h-[112px]"
              >
                <div className="w-8 h-8 rounded-full bg-white border border-[#EAE4DC] flex items-center justify-center mb-3 group-hover:border-brand-rose/40 transition-colors">
                  <Shirt className="w-4 h-4 text-brand-rose stroke-[1.6]" />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-brand-chocolate group-hover:text-brand-rose transition-colors leading-snug">
                    {cat.title}
                  </h3>
                  <p className="text-[11px] text-[#8C7E75] mt-1 leading-snug">
                    {cat.subtitle}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 3. POPULAR PATTERNS SHOWCASE */}
      <section className="py-14 sm:py-18 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <span className="text-xs uppercase tracking-widest text-brand-rose font-medium">
                Коллекция моделей
              </span>
              <h2
                className="font-serif text-2xl sm:text-3xl font-normal text-brand-chocolate mt-1"
                style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
              >
                Популярные выкройки
              </h2>
            </div>

            {/* Clean Pill Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              {[
                { key: "all", label: "Все модели" },
                { key: "dresses", label: "Платья" },
                { key: "bottoms", label: "Юбки и брюки" },
                { key: "new", label: "Новинки" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key as any)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all border ${
                    activeTab === tab.key
                      ? "bg-brand-chocolate text-white border-brand-chocolate"
                      : "bg-[#FAF8F5] text-brand-graphite border-[#EAE4DC] hover:border-brand-chocolate/50"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {tabProducts.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {tabProducts.map((product, index) => (
                <ProductCard key={product.id} product={product} priority={index < 4} />
              ))}
            </div>
          ) : (
            <div className="bg-[#FAF8F5] border border-[#EAE4DC] rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-brand-chocolate">
                В этой подборке пока нет опубликованных моделей
              </p>
              <p className="text-xs text-[#8C7E75] mt-1">
                Посмотрите все доступные модели в общем каталоге.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className="mt-4 inline-flex items-center px-4 py-2 rounded-md text-xs font-medium bg-brand-chocolate text-white hover:bg-brand-chocolateHover transition-colors"
              >
                Показать все модели
              </button>
            </div>
          )}

          <div className="mt-10 text-center">
            <Link href="/catalog">
              <Button variant="outline" size="lg">
                <span>Открыть все выкройки в каталоге</span>
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* 4. HOW IT WORKS: 5-STEP INDIVIDUAL CONSTRUCTION JOURNEY */}
      <section
        id="how-it-works"
        className="py-14 sm:py-20 bg-[#FAF8F5] border-y border-[#EAE4DC]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10 sm:mb-12">
            <span className="text-xs uppercase tracking-widest text-brand-rose font-medium">
              Простой и понятный процесс
            </span>
            <h2
              className="font-serif text-2xl sm:text-3xl font-normal text-brand-chocolate mt-1"
              style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
            >
              От выбора модели до готовой выкройки за 5 шагов
            </h2>
            <p className="text-sm text-brand-graphite/75 mt-2 leading-relaxed">
              Мы объединили удобство интернет-магазина выкроек и точность современного конструирования одежды.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {JOURNEY_STEPS.map((item) => (
              <div
                key={item.step}
                className="bg-white rounded-lg border border-[#EAE4DC] p-5 flex flex-col justify-between"
              >
                <div>
                  <span
                    className="font-serif text-2xl text-brand-rose/80 block mb-3"
                    style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
                  >
                    {item.step}
                  </span>
                  <h3 className="text-sm font-semibold text-brand-chocolate leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-brand-graphite/75 mt-2 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Link href="/cabinet/measurements" className="w-full sm:w-auto">
              <Button size="md" className="w-full sm:w-auto">
                <Ruler className="w-4 h-4 mr-2" />
                <span>Внести свои мерки</span>
              </Button>
            </Link>
            <Link href="/catalog" className="w-full sm:w-auto">
              <Button variant="outline" size="md" className="w-full sm:w-auto bg-white">
                Выбрать модель в каталоге
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* 5. PLATFORM CAPABILITIES (CLEAN, NON-TECHNICAL) */}
      <section className="py-14 sm:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10 sm:mb-12">
            <span className="text-xs uppercase tracking-widest text-brand-rose font-medium">
              Почему LEKALO ZHIIDE
            </span>
            <h2
              className="font-serif text-2xl sm:text-3xl font-normal text-brand-chocolate mt-1"
              style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
            >
              Всё для уверенного и аккуратного пошива
            </h2>
            <p className="text-sm text-brand-graphite/75 mt-2 leading-relaxed">
              Профессиональная конструкторская основа скрыта за простым и понятным интерфейсом — вы получаете выверенный результат с первого раза.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {PLATFORM_CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="p-6 rounded-lg bg-[#FAF8F5]/70 border border-[#EFEAE3] hover:border-[#DCD3C7] hover:bg-white transition-all"
                >
                  <div className="w-10 h-10 rounded-full bg-white border border-[#EAE4DC] flex items-center justify-center mb-4">
                    <Icon className="w-4 h-4 text-brand-rose stroke-[1.6]" />
                  </div>
                  <h3 className="text-base font-medium text-brand-chocolate">
                    {cap.title}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-brand-graphite/75 mt-2 leading-relaxed">
                    {cap.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. BOTTOM EDITORIAL CTA */}
      <section className="pb-16 sm:pb-20 px-4 sm:px-6 lg:px-8 bg-white">
        <div className="max-w-7xl mx-auto bg-[#FAF8F5] border border-[#EAE4DC] rounded-xl px-6 py-10 sm:px-12 sm:py-14 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <div className="inline-flex items-center space-x-2 text-xs text-brand-rose font-medium mb-2">
              <FileCheck className="w-4 h-4" />
              <span>Личная библиотека выкроек</span>
            </div>
            <h2
              className="font-serif text-2xl sm:text-3xl font-normal text-brand-chocolate"
              style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
            >
              Начните шить изделие своей мечты уже сегодня
            </h2>
            <p className="text-sm text-brand-graphite/75 mt-2 leading-relaxed">
              Создайте бесплатный аккаунт, чтобы сохранять купленные выкройки, получать обновления версий и скачивать PDF-файлы в любой момент.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto shrink-0">
            <Link href="/catalog" className="w-full sm:w-auto">
              <Button size="lg" className="w-full sm:w-auto">
                Выбрать выкройку
              </Button>
            </Link>
            <Link href="/register" className="w-full sm:w-auto">
              <Button variant="outline" size="lg" className="w-full sm:w-auto bg-white">
                Создать аккаунт
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
