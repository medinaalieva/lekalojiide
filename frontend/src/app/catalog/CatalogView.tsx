"use client";

import React, { useEffect, useState, useCallback, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Product, Category, CatalogFilters as FiltersType } from "../../types";
import { api } from "../../lib/api";
import { ProductCard } from "../../components/catalog/ProductCard";
import { CatalogFilters } from "../../components/catalog/CatalogFilters";
import {
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  X,
  RotateCcw,
  Sparkles,
  Flame,
  Tag,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

// Real genuine fallback products for offline/dev preview
const FALLBACK_PRODUCTS: Product[] = [
  {
    id: "eea36d83-a7b8-4466-a855-699b7455aeae",
    title: "Пальто оверсайз «Чолпон» (Лимитированная серия)",
    slug: "palto-oversayz-cholpon",
    description: "Двубортное пальто свободного кроя с цельнокроеным воротником, спущенной линией плеча и глубокими карманами в швах. Лекала включают припуски 1 см.",
    basePrice: 550,
    currentPrice: 550,
    bundlePrice: 1400,
    isNew: true,
    isBestseller: true,
    difficulty: "INTERMEDIATE",
    category: { id: "c-1", name: "Жакеты и верхняя одежда", title: "Жакеты и пальто", slug: "zhakety-verkhnyaya-odezhda" } as any,
    coverImage: "/images/products/palto-oversayz-cholpon-cover.jpg",
    images: ["/images/products/palto-oversayz-cholpon-cover.jpg"],
  },
  {
    id: "6bcf552c-626b-47fc-8202-b11932739a74",
    title: "Рубашка оверсайз «Basic»",
    slug: "rubashka-oversajz-basic",
    description: "Универсальная хлопковая рубашка свободного силуэта со спущенным плечом и классическим воротником на стойке.",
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
    description: "Лаконичное платье в бельевом стиле на тонких регулируемых бретелях. Идеальный крой по косой.",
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

const DIFFICULTY_LABELS: Record<string, string> = {
  BEGINNER: "Для начинающих",
  INTERMEDIATE: "Средняя сложность",
  ADVANCED: "Продвинутый",
};

function CatalogContent() {
  const searchParams = useSearchParams();

  // State
  const [products, setProducts] = useState<Product[]>(FALLBACK_PRODUCTS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filterMeta, setFilterMeta] = useState<FiltersType | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Search input with debounce
  const [searchInput, setSearchInput] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Filters state
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>("");
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [selectedHeights, setSelectedHeights] = useState<string[]>([]);
  const [selectedFormats, setSelectedFormats] = useState<string[]>([]);
  const [selectedDifficulties, setSelectedDifficulties] = useState<string[]>([]);
  const [isNewOnly, setIsNewOnly] = useState<boolean>(false);
  const [isBestsellerOnly, setIsBestsellerOnly] = useState<boolean>(false);
  const [hasDiscountOnly, setHasDiscountOnly] = useState<boolean>(false);

  // Sorting and pagination
  const [sort, setSort] = useState<string>("newest");
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(FALLBACK_PRODUCTS.length);

  // Mobile drawer state
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  // Track last synchronized query string
  const lastSyncedQsRef = useRef<string | null>(null);

  // Synchronize URL searchParams
  useEffect(() => {
    const currentQs = searchParams?.toString() || "";
    if (lastSyncedQsRef.current === currentQs) {
      return;
    }
    lastSyncedQsRef.current = currentQs;

    const qSearch = searchParams?.get("search") || "";
    const qCat = searchParams?.get("categorySlug") || searchParams?.get("category") || "";
    const qSizes = searchParams?.get("sizes") || searchParams?.get("size") || "";
    const qHeights = searchParams?.get("heights") || searchParams?.get("height") || "";
    const qFormats = searchParams?.get("formats") || searchParams?.get("format") || "";
    const qDifficulty = searchParams?.get("difficulty") || "";
    const qIsNew = searchParams?.get("isNew") === "true";
    const qIsBestseller = searchParams?.get("isBestseller") === "true";
    const qHasDiscount = searchParams?.get("hasDiscount") === "true";
    const qSort = searchParams?.get("sort") || "newest";
    const qPage = parseInt(searchParams?.get("page") || "1", 10);

    setSearchInput(qSearch);
    setSearchQuery(qSearch);
    setSelectedCategorySlug(qCat);
    setSelectedSizes(qSizes ? qSizes.split(",").map((s) => s.trim()).filter(Boolean) : []);
    setSelectedHeights(qHeights ? qHeights.split(",").map((h) => h.trim()).filter(Boolean) : []);
    setSelectedFormats(qFormats ? qFormats.split(",").map((f) => f.trim()).filter(Boolean) : []);
    setSelectedDifficulties(qDifficulty ? qDifficulty.split(",").map((d) => d.trim()).filter(Boolean) : []);
    setIsNewOnly(qIsNew);
    setIsBestsellerOnly(qIsBestseller);
    setHasDiscountOnly(qHasDiscount);
    setSort(qSort);
    setPage(!isNaN(qPage) && qPage > 0 ? qPage : 1);
  }, [searchParams]);

  // Load categories and filter dictionaries
  useEffect(() => {
    async function loadMeta() {
      try {
        const [catsRes, filtersRes] = await Promise.allSettled([
          api.get<{ success: boolean; data: Category[] }>("/api/v1/catalog/categories"),
          api.get<{ success: boolean; data: FiltersType }>("/api/v1/catalog/filters"),
        ]);

        if (catsRes.status === "fulfilled" && catsRes.value?.data) {
          setCategories(catsRes.value.data);
        }
        if (filtersRes.status === "fulfilled" && filtersRes.value?.data) {
          setFilterMeta(filtersRes.value.data);
        }
      } catch (err) {
        console.warn("Using default catalog meta:", err);
      }
    }

    loadMeta();
  }, []);

  // Debounce search input (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== searchQuery) {
        setSearchQuery(searchInput);
        setPage(1);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput, searchQuery]);

  // Bi-directional URL synchronization
  useEffect(() => {
    if (typeof window === "undefined") return;

    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set("search", searchQuery.trim());
    if (selectedCategorySlug) params.set("categorySlug", selectedCategorySlug);
    if (selectedSizes.length > 0) params.set("sizes", selectedSizes.join(","));
    if (selectedHeights.length > 0) params.set("heights", selectedHeights.join(","));
    if (selectedFormats.length > 0) params.set("formats", selectedFormats.join(","));
    if (selectedDifficulties.length > 0) params.set("difficulty", selectedDifficulties.join(","));
    if (isNewOnly) params.set("isNew", "true");
    if (isBestsellerOnly) params.set("isBestseller", "true");
    if (hasDiscountOnly) params.set("hasDiscount", "true");
    if (sort && sort !== "newest") params.set("sort", sort);
    if (page > 1) params.set("page", String(page));

    const qs = params.toString();
    const windowQs = window.location.search.replace(/^\?/, "");

    if (qs !== windowQs) {
      lastSyncedQsRef.current = qs;
      const newUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
      window.history.replaceState(null, "", newUrl);
    }
  }, [
    searchQuery,
    selectedCategorySlug,
    selectedSizes,
    selectedHeights,
    selectedFormats,
    selectedDifficulties,
    isNewOnly,
    isBestsellerOnly,
    hasDiscountOnly,
    sort,
    page,
  ]);

  // Handle browser popstate
  useEffect(() => {
    function handlePopState() {
      const sp = new URLSearchParams(window.location.search);
      const qSearch = sp.get("search") || "";
      const qCat = sp.get("categorySlug") || sp.get("category") || "";
      const qSizes = sp.get("sizes") || sp.get("size") || "";
      const qHeights = sp.get("heights") || sp.get("height") || "";
      const qFormats = sp.get("formats") || sp.get("format") || "";
      const qDifficulty = sp.get("difficulty") || "";
      const qIsNew = sp.get("isNew") === "true";
      const qIsBestseller = sp.get("isBestseller") === "true";
      const qHasDiscount = sp.get("hasDiscount") === "true";
      const qSort = sp.get("sort") || "newest";
      const qPage = parseInt(sp.get("page") || "1", 10);

      setSearchInput(qSearch);
      setSearchQuery(qSearch);
      setSelectedCategorySlug(qCat);
      setSelectedSizes(qSizes ? qSizes.split(",").map((s) => s.trim()).filter(Boolean) : []);
      setSelectedHeights(qHeights ? qHeights.split(",").map((h) => h.trim()).filter(Boolean) : []);
      setSelectedFormats(qFormats ? qFormats.split(",").map((f) => f.trim()).filter(Boolean) : []);
      setSelectedDifficulties(qDifficulty ? qDifficulty.split(",").map((d) => d.trim()).filter(Boolean) : []);
      setIsNewOnly(qIsNew);
      setIsBestsellerOnly(qIsBestseller);
      setHasDiscountOnly(qHasDiscount);
      setSort(qSort);
      setPage(!isNaN(qPage) && qPage > 0 ? qPage : 1);
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Fetch products from backend or local fallback
  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.append("page", page.toString());
      params.append("limit", "12");

      if (selectedCategorySlug) params.append("categorySlug", selectedCategorySlug);
      if (selectedSizes.length > 0) params.append("sizes", selectedSizes.join(","));
      if (selectedHeights.length > 0) params.append("heights", selectedHeights.join(","));
      if (selectedFormats.length > 0) params.append("formats", selectedFormats.join(","));
      if (selectedDifficulties.length > 0) params.append("difficulty", selectedDifficulties.join(","));
      if (isNewOnly) params.append("isNew", "true");
      if (isBestsellerOnly) params.append("isBestseller", "true");
      if (hasDiscountOnly) params.append("hasDiscount", "true");
      if (searchQuery.trim()) params.append("search", searchQuery.trim());
      if (sort) params.append("sort", sort);

      const res = await api.get<{
        success: boolean;
        data: Product[];
        pagination?: {
          page: number;
          limit: number;
          totalItems: number;
          totalPages: number;
        };
      }>(`/api/v1/catalog/products?${params.toString()}`);

      if (res.success && Array.isArray(res.data)) {
        setProducts(res.data);
        setTotalPages(res.pagination?.totalPages || 1);
        setTotalCount(res.pagination?.totalItems ?? res.data.length);
      } else {
        setProducts([]);
        setTotalCount(0);
        setTotalPages(1);
      }
    } catch (err: any) {
      console.warn("Backend offline, presenting verified local product collection:", err);
      let filtered = [...FALLBACK_PRODUCTS];
      if (selectedCategorySlug) {
        filtered = filtered.filter((p) => {
          const cat = (p.category as any)?.slug || "";
          return cat.includes(selectedCategorySlug) || selectedCategorySlug.includes(cat);
        });
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        filtered = filtered.filter((p) => p.title.toLowerCase().includes(q));
      }
      setProducts(filtered);
      setTotalCount(filtered.length);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [
    page,
    selectedCategorySlug,
    selectedSizes,
    selectedHeights,
    selectedFormats,
    selectedDifficulties,
    isNewOnly,
    isBestsellerOnly,
    hasDiscountOnly,
    searchQuery,
    sort,
  ]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  // Toggle helpers
  const handleToggleSize = (code: string) => {
    setSelectedSizes((prev) =>
      prev.includes(code) ? prev.filter((s) => s !== code) : [...prev, code]
    );
    setPage(1);
  };

  const handleToggleHeight = (code: string) => {
    setSelectedHeights((prev) =>
      prev.includes(code) ? prev.filter((h) => h !== code) : [...prev, code]
    );
    setPage(1);
  };

  const handleToggleFormat = (code: string) => {
    setSelectedFormats((prev) =>
      prev.includes(code) ? prev.filter((f) => f !== code) : [...prev, code]
    );
    setPage(1);
  };

  const handleToggleDifficulty = (level: string) => {
    setSelectedDifficulties((prev) =>
      prev.includes(level) ? prev.filter((d) => d !== level) : [...prev, level]
    );
    setPage(1);
  };

  const handleSelectCategorySlug = (slug: string) => {
    setSelectedCategorySlug(slug);
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setSearchQuery("");
    setSelectedCategorySlug("");
    setSelectedSizes([]);
    setSelectedHeights([]);
    setSelectedFormats([]);
    setSelectedDifficulties([]);
    setIsNewOnly(false);
    setIsBestsellerOnly(false);
    setHasDiscountOnly(false);
    setSort("newest");
    setPage(1);
  };

  // Active filter count
  const activeCount =
    (searchQuery ? 1 : 0) +
    (selectedCategorySlug ? 1 : 0) +
    selectedSizes.length +
    selectedHeights.length +
    selectedFormats.length +
    selectedDifficulties.length +
    (isNewOnly ? 1 : 0) +
    (isBestsellerOnly ? 1 : 0) +
    (hasDiscountOnly ? 1 : 0);

  // Active category display name
  const activeCategory = categories.find((c) => c.slug === selectedCategorySlug);

  return (
    <div className="bg-white min-h-screen py-8 lg:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="border-b border-[#EAE4DC] pb-5 mb-5">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <h1
              className="font-serif text-2xl sm:text-3xl font-normal text-brand-chocolate tracking-tight"
              style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
            >
              {activeCategory ? activeCategory.title || activeCategory.name : "Каталог выкроек"}
            </h1>
            <span className="text-xs text-[#8C7E75]">
              Найдено моделей: <strong className="font-semibold text-brand-chocolate">{totalCount}</strong>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-brand-graphite/75 mt-1.5 max-w-2xl">
            Готовые цифровые выкройки с припусками 1 см, инструкцией по пошиву и форматами A4, плоттер и DXF.
          </p>

          {/* Quick Category Pills Bar (1-click browsing) */}
          <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => handleSelectCategorySlug("")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all border ${
                !selectedCategorySlug
                  ? "bg-brand-chocolate text-white border-brand-chocolate"
                  : "bg-[#FAF8F5] text-brand-graphite border-[#EAE4DC] hover:border-brand-chocolate/50"
              }`}
            >
              Все модели
            </button>
            {categories.map((cat) => {
              const isSelected = selectedCategorySlug === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategorySlug(isSelected ? "" : cat.slug)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all border ${
                    isSelected
                      ? "bg-brand-chocolate text-white border-brand-chocolate"
                      : "bg-[#FAF8F5] text-brand-graphite border-[#EAE4DC] hover:border-brand-chocolate/50"
                  }`}
                >
                  {cat.title || cat.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search & Mobile Filter Controls */}
        <div className="bg-[#FAF8F5] border border-[#EAE4DC] rounded-lg p-3 mb-6">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C7E75] stroke-[1.6]" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Поиск по названию выкройки..."
                className="w-full min-h-[44px] pl-10 pr-8 py-2.5 text-sm border border-[#DFD8CE] rounded-md bg-white text-brand-chocolate placeholder-[#A58E80] focus:outline-none focus:border-brand-chocolate focus:ring-2 focus:ring-brand-chocolate/10 transition-all"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setSearchQuery("");
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8C7E75] hover:text-brand-chocolate"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Mobile Actions: Filter + Sort */}
            <div className="flex items-center justify-between sm:justify-end gap-2">
              {/* Mobile Filters Toggle Button */}
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(true)}
                className="lg:hidden flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center space-x-2 px-3.5 py-2.5 border border-[#DFD8CE] bg-white rounded-md text-xs font-medium text-brand-chocolate hover:bg-[#F5EFE6] transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Фильтры</span>
                {activeCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-brand-rose text-white text-[10px] flex items-center justify-center font-mono">
                    {activeCount}
                  </span>
                )}
              </button>

              {/* Sort Dropdown */}
              <div className="flex-1 sm:flex-initial flex items-center space-x-1.5">
                <select
                  id="catalog-sort"
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value);
                    setPage(1);
                  }}
                  className="w-full min-h-[44px] text-xs sm:text-sm border border-[#DFD8CE] rounded-md px-3 py-2.5 bg-white text-brand-chocolate focus:outline-none focus:border-brand-chocolate cursor-pointer"
                >
                  <option value="newest">Сначала новые</option>
                  <option value="price_asc">Сначала дешевле</option>
                  <option value="price_desc">Сначала дороже</option>
                  <option value="title_asc">По названию (А-Я)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Active Filter Chips / Tags Bar */}
        {activeCount > 0 && (
          <div className="bg-white border border-brand-beige/80 rounded-xs p-3 mb-6 flex flex-wrap items-center gap-2 text-xs shadow-2xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-taupe mr-1">
              Активные фильтры:
            </span>

            {searchQuery && (
              <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-brand-ivory text-brand-chocolate border border-brand-beige rounded-xs text-xs">
                <span>Поиск: &laquo;{searchQuery}&raquo;</span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setSearchQuery("");
                    setPage(1);
                  }}
                  className="hover:text-brand-rose transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {activeCategory && (
              <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-brand-beige/50 text-brand-chocolate border border-brand-beige rounded-xs text-xs font-medium">
                <span>Категория: {activeCategory.title || activeCategory.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategorySlug("");
                    setPage(1);
                  }}
                  className="hover:text-brand-rose transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {selectedDifficulties.map((level) => (
              <span
                key={level}
                className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-brand-ivory text-brand-chocolate border border-brand-beige rounded-xs text-xs"
              >
                <span>Сложность: {DIFFICULTY_LABELS[level] || level}</span>
                <button
                  type="button"
                  onClick={() => handleToggleDifficulty(level)}
                  className="hover:text-brand-rose transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            {selectedSizes.map((code) => (
              <span
                key={code}
                className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-brand-ivory text-brand-chocolate border border-brand-beige rounded-xs text-xs font-mono"
              >
                <span>Размер: {code}</span>
                <button
                  type="button"
                  onClick={() => handleToggleSize(code)}
                  className="hover:text-brand-rose transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            {selectedHeights.map((code) => (
              <span
                key={code}
                className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-brand-ivory text-brand-chocolate border border-brand-beige rounded-xs text-xs"
              >
                <span>Рост: {code} см</span>
                <button
                  type="button"
                  onClick={() => handleToggleHeight(code)}
                  className="hover:text-brand-rose transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            {selectedFormats.map((code) => (
              <span
                key={code}
                className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-brand-ivory text-brand-chocolate border border-brand-beige rounded-xs text-xs"
              >
                <span>Формат: {code}</span>
                <button
                  type="button"
                  onClick={() => handleToggleFormat(code)}
                  className="hover:text-brand-rose transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            {isNewOnly && (
              <span className="inline-flex items-center space-x-1 px-2.5 py-1 bg-brand-chocolate text-white rounded-xs text-xs">
                <Sparkles className="w-3 h-3 text-brand-beige" />
                <span>Новинки</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsNewOnly(false);
                    setPage(1);
                  }}
                  className="hover:text-brand-beige transition-colors ml-1"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {isBestsellerOnly && (
              <span className="inline-flex items-center space-x-1 px-2.5 py-1 bg-brand-rose text-white rounded-xs text-xs">
                <Flame className="w-3 h-3 text-white" />
                <span>Хиты продаж</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsBestsellerOnly(false);
                    setPage(1);
                  }}
                  className="hover:text-white/80 transition-colors ml-1"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {hasDiscountOnly && (
              <span className="inline-flex items-center space-x-1 px-2.5 py-1 bg-brand-rose text-white rounded-xs text-xs">
                <Tag className="w-3 h-3 text-white" />
                <span>Со скидкой</span>
                <button
                  type="button"
                  onClick={() => {
                    setHasDiscountOnly(false);
                    setPage(1);
                  }}
                  className="hover:text-white/80 transition-colors ml-1"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            <button
              type="button"
              onClick={handleResetFilters}
              className="ml-auto inline-flex items-center space-x-1 text-xs text-brand-rose hover:text-brand-chocolate font-semibold px-2 py-1 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Сбросить все</span>
            </button>
          </div>
        )}

        {/* Layout with Sidebar Filters and Product Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
          {/* Filters Sidebar */}
          <div className="lg:col-span-1">
            <CatalogFilters
              categories={categories}
              selectedCategorySlug={selectedCategorySlug}
              onSelectCategorySlug={handleSelectCategorySlug}
              selectedSizes={selectedSizes}
              onToggleSize={handleToggleSize}
              selectedHeights={selectedHeights}
              onToggleHeight={handleToggleHeight}
              selectedFormats={selectedFormats}
              onToggleFormat={handleToggleFormat}
              selectedDifficulties={selectedDifficulties}
              onToggleDifficulty={handleToggleDifficulty}
              isNewOnly={isNewOnly}
              onToggleNewOnly={() => {
                setIsNewOnly((p) => !p);
                setPage(1);
              }}
              isBestsellerOnly={isBestsellerOnly}
              onToggleBestsellerOnly={() => {
                setIsBestsellerOnly((p) => !p);
                setPage(1);
              }}
              hasDiscountOnly={hasDiscountOnly}
              onToggleDiscountOnly={() => {
                setHasDiscountOnly((p) => !p);
                setPage(1);
              }}
              availableSizes={filterMeta?.sizes}
              availableHeights={filterMeta?.heights}
              availableFormats={filterMeta?.formats}
              activeCount={activeCount}
              onReset={handleResetFilters}
              isMobileDrawerOpen={isMobileDrawerOpen}
              onCloseMobileDrawer={() => setIsMobileDrawerOpen(false)}
            />
          </div>

          {/* Product Grid - 3 cols on desktop */}
          <div className="lg:col-span-3">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="bg-white border border-brand-beige rounded-xs overflow-hidden p-4 space-y-3 animate-pulse">
                    <div className="aspect-[3/4] bg-brand-ivory/60 rounded-xs" />
                    <div className="h-4 bg-brand-ivory w-3/4 rounded-xs" />
                    <div className="h-4 bg-brand-ivory w-1/2 rounded-xs" />
                  </div>
                ))}
              </div>
            ) : products.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            ) : (
              <div className="bg-white border border-brand-beige rounded-xs p-12 text-center shadow-2xs">
                <AlertCircle className="w-10 h-10 text-brand-taupe mx-auto mb-3 stroke-[1.6]" />
                <h3 className="font-serif text-lg font-bold text-brand-chocolate">
                  Ничего не найдено
                </h3>
                <p className="text-xs text-brand-graphite mt-1 max-w-sm mx-auto">
                  По заданным параметрам моделей не найдено. Попробуйте сбросить некоторые фильтры или изменить поисковый запрос.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-4 px-4 py-2 bg-brand-rose text-white text-xs font-semibold uppercase tracking-wider rounded-xs hover:bg-brand-roseHover transition-colors"
                >
                  Сбросить фильтры
                </button>
              </div>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="mt-10 flex items-center justify-center space-x-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-2 border border-brand-beige rounded-xs text-brand-chocolate disabled:opacity-30 disabled:pointer-events-none hover:bg-brand-ivory/50"
                  aria-label="Предыдущая страница"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {Array.from({ length: totalPages }).map((_, idx) => {
                  const pNum = idx + 1;
                  return (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => setPage(pNum)}
                      className={`w-9 h-9 text-xs font-medium rounded-xs border transition-colors ${
                        page === pNum
                          ? "bg-brand-chocolate text-white border-brand-chocolate font-bold shadow-2xs"
                          : "border-brand-beige bg-white text-brand-chocolate hover:bg-brand-ivory/50"
                      }`}
                    >
                      {pNum}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-2 border border-brand-beige rounded-xs text-brand-chocolate disabled:opacity-30 disabled:pointer-events-none hover:bg-brand-ivory/50"
                  aria-label="Следующая страница"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CatalogView() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FDFBF8]" />}>
      <CatalogContent />
    </Suspense>
  );
}
