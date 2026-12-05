"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { api } from "../../../lib/api";
import { Category } from "../../../types";
import { Button } from "../../../components/ui/Button";
import { Badge } from "../../../components/ui/Badge";
import {
  Package,
  PlusCircle,
  Search,
  Filter,
  RefreshCw,
  AlertCircle,
  Eye,
  CheckCircle,
  XCircle,
  FileText,
  Edit2,
  Sparkles,
  Flame,
  Tag,
  ShieldCheck,
  ShieldAlert,
  FlaskConical,
  FolderOpen,
  X,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Box,
} from "lucide-react";

interface PurchaseGuardInfo {
  status: "READY" | "BLOCKED";
  availableVariantsCount: number;
  totalVariantsCount: number;
  a4VariantsCount: number;
  a4ReadyCount: number;
  plotterVariantsCount: number;
  plotterReadyCount: number;
  instructionsCount: number;
  reasons: string[];
  unavailableReasons: string[];
}

interface AssetsSummary {
  imagesCount: number;
  images: Array<{ id: string; imageUrl: string; isCover: boolean }>;
  digitalFilesCount: number;
  digitalFiles: Array<{
    id: string;
    variantSku: string;
    sizeCode: string;
    heightCode: string;
    formatCode: string;
    versionsCount: number;
    latestFileName: string | null;
  }>;
  instructionsCount: number;
  instructions: Array<{ id: string; title: string; fileName?: string; fileUrl?: string }>;
  models3dCount: number;
  models3d: Array<{ id: string; title: string; modelUrl: string; fileSizeBytes: number; isActive: boolean }>;
}

interface AdminProductItem {
  id: string;
  title: string;
  slug: string;
  isActive: boolean;
  difficultyLevel?: string;
  basePrice: number;
  currentPrice: number;
  discountPrice: number | null;
  discountPercent: number | null;
  isDiscountActive: boolean;
  bundlePrice: number | null;
  hasBundleOption: boolean;
  isNew: boolean;
  isBestseller: boolean;
  isPopular: boolean;
  category?: { id: string; title?: string; name?: string; slug: string; isActive?: boolean } | null;
  coverImage: string | null;
  purchaseGuard: PurchaseGuardInfo;
  isTestCandidate: boolean;
  testCandidateReasons: string[];
  assetsSummary: AssetsSummary;
}

interface AdminProductsSummary {
  totalAll: number;
  publishedCount: number;
  draftCount: number;
  readyCount: number;
  blockedCount: number;
  testCount: number;
  realCount: number;
}

const REASON_LABELS: Record<string, { label: string; className: string }> = {
  MISSING_A4: { label: "MISSING A4", className: "bg-red-50 text-red-700 border-red-200" },
  MISSING_PLOTTER: { label: "MISSING PLOTTER", className: "bg-amber-50 text-amber-800 border-amber-200" },
  MISSING_INSTRUCTIONS: { label: "MISSING INSTRUCTIONS", className: "bg-orange-50 text-orange-800 border-orange-200" },
  TEST_STUB_ONLY: { label: "TEST STUB", className: "bg-purple-50 text-purple-800 border-purple-200" },
  NO_VARIANTS: { label: "NO VARIANTS", className: "bg-red-50 text-red-700 border-red-200" },
  UNPUBLISHED: { label: "UNPUBLISHED", className: "bg-neutral-100 text-neutral-700 border-neutral-300" },
  MISSING_COVER: { label: "NO COVER", className: "bg-neutral-100 text-neutral-700 border-neutral-300" },
  DEMO_3D: { label: "DEMO 3D", className: "bg-amber-50 text-amber-800 border-amber-200" },
};

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProductItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [summary, setSummary] = useState<AdminProductsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Pagination
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [selectedReadiness, setSelectedReadiness] = useState<string>("ALL");
  const [selectedClassification, setSelectedClassification] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Safe cleanup candidates selection (read-only preview, ZERO deletion)
  const [cleanupIds, setCleanupIds] = useState<string[]>([]);
  const [copiedCleanupList, setCopiedCleanupList] = useState(false);

  // Related assets modal
  const [inspectProduct, setInspectProduct] = useState<AdminProductItem | null>(null);

  // Escape key dismissal for Related Assets modal
  useEffect(() => {
    if (!inspectProduct) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInspectProduct(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [inspectProduct]);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput !== search) {
        setSearch(searchInput);
        setPage(1);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput, search]);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", String(limit));
      if (search.trim()) params.set("search", search.trim());
      if (selectedCategory !== "ALL") params.set("categorySlug", selectedCategory);
      if (selectedStatus !== "ALL") params.set("status", selectedStatus);
      if (selectedReadiness !== "ALL") params.set("readiness", selectedReadiness);
      if (selectedClassification !== "ALL") params.set("classification", selectedClassification);

      const [prodRes, catRes] = await Promise.all([
        api.get<{
          success: boolean;
          data: AdminProductItem[];
          summary?: AdminProductsSummary;
          pagination?: { page: number; limit: number; totalItems: number; totalPages: number };
        }>(`/api/v1/admin/products?${params.toString()}`),
        api.get<{ success: boolean; data: Category[] }>("/api/v1/admin/categories"),
      ]);

      if (prodRes.success && Array.isArray(prodRes.data)) {
        setProducts(prodRes.data);
        if (prodRes.summary) setSummary(prodRes.summary);
        if (prodRes.pagination) {
          setTotalPages(prodRes.pagination.totalPages || 1);
          setTotalItems(prodRes.pagination.totalItems ?? prodRes.data.length);
        } else {
          setTotalPages(1);
          setTotalItems(prodRes.data.length);
        }
      }

      if (catRes.success && Array.isArray(catRes.data)) {
        setCategories(catRes.data);
      }
    } catch (err: any) {
      setError(err?.message || "Не удалось загрузить административный список выкроек");
    } finally {
      setIsLoading(false);
    }
  }, [page, limit, search, selectedCategory, selectedStatus, selectedReadiness, selectedClassification]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleToggleStatus = async (productId: string, currentActive: boolean) => {
    setActionLoadingId(productId);
    try {
      await api.patch(`/api/v1/admin/products/${productId}/status`, {
        isActive: !currentActive,
      });
      await fetchData();
    } catch (err: any) {
      alert(`Ошибка смены статуса: ${err?.message || "Действие отклонено"}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const toggleCleanupCandidate = (id: string) => {
    setCleanupIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllTestCandidatesOnPage = () => {
    const testIds = products.filter((p) => p.isTestCandidate).map((p) => p.id);
    setCleanupIds((prev) => Array.from(new Set([...prev, ...testIds])));
  };

  const selectedCleanupProducts = useMemo(() => {
    return products.filter((p) => cleanupIds.includes(p.id));
  }, [products, cleanupIds]);

  const handleCopyCleanupManifest = async () => {
    const manifest = selectedCleanupProducts.map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      category: p.category?.slug || null,
      isTestCandidate: p.isTestCandidate,
      reasons: p.testCandidateReasons,
      digitalFilesCount: p.assetsSummary.digitalFilesCount,
      imagesCount: p.assetsSummary.imagesCount,
    }));
    try {
      await navigator.clipboard.writeText(JSON.stringify(manifest, null, 2));
      setCopiedCleanupList(true);
      setTimeout(() => setCopiedCleanupList(false), 3000);
    } catch {
      alert("Не удалось скопировать в буфер обмена");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-atelier-border pb-6">
        <div>
          <span className="text-[10px] uppercase tracking-[0.25em] text-brand-700 font-semibold">
            Каталог ателье (Admin API)
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-950 mt-1">
            Управление выкройками
          </h1>
          <p className="text-xs text-atelier-muted mt-1">
            Показаны все модели, включая черновики и снятые с публикации, со статусом Purchase Guard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={isLoading}
            className="min-h-[44px] sm:min-h-0 sm:h-9 px-4 sm:px-3 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`} />
            Обновить
          </Button>

          <Link href="/admin/products/new">
            <Button
              size="sm"
              className="min-h-[44px] sm:min-h-0 sm:h-9 px-4 sm:px-3 text-xs bg-brand-900 hover:bg-brand-950 text-white font-medium shadow-sm"
            >
              <PlusCircle className="w-3.5 h-3.5 mr-1.5" />
              Добавить выкройку
            </Button>
          </Link>
        </div>
      </div>

      {/* Summary KPI Strip */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white border border-atelier-border rounded-sm p-3.5">
            <div className="text-[10px] uppercase tracking-wider text-atelier-muted">Всего в БД</div>
            <div className="text-xl font-bold text-brand-950 font-mono mt-0.5">{summary.totalAll}</div>
          </div>
          <div className="bg-white border border-atelier-border rounded-sm p-3.5">
            <div className="text-[10px] uppercase tracking-wider text-atelier-muted">Опубликовано</div>
            <div className="text-xl font-bold text-emerald-700 font-mono mt-0.5">{summary.publishedCount}</div>
          </div>
          <div className="bg-white border border-atelier-border rounded-sm p-3.5">
            <div className="text-[10px] uppercase tracking-wider text-atelier-muted">Черновики</div>
            <div className="text-xl font-bold text-amber-700 font-mono mt-0.5">{summary.draftCount}</div>
          </div>
          <div className="bg-white border border-emerald-200 rounded-sm p-3.5">
            <div className="text-[10px] uppercase tracking-wider text-emerald-700">Guard: READY</div>
            <div className="text-xl font-bold text-emerald-700 font-mono mt-0.5">{summary.readyCount}</div>
          </div>
          <div className="bg-white border border-red-200 rounded-sm p-3.5">
            <div className="text-[10px] uppercase tracking-wider text-red-700">Guard: BLOCKED</div>
            <div className="text-xl font-bold text-red-700 font-mono mt-0.5">{summary.blockedCount}</div>
          </div>
          <div className="bg-white border border-purple-200 rounded-sm p-3.5">
            <div className="text-[10px] uppercase tracking-wider text-purple-700">Тестовые (E2E)</div>
            <div className="text-xl font-bold text-purple-700 font-mono mt-0.5">{summary.testCount}</div>
          </div>
        </div>
      )}

      {/* Safe Cleanup Candidates Banner (Read-only preview, no delete action) */}
      <div className="bg-purple-50/70 border border-purple-200 rounded-sm p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start space-x-3">
          <FlaskConical className="w-5 h-5 text-purple-700 shrink-0 mt-0.5" />
          <div className="text-xs text-purple-950">
            <p className="font-semibold">
              Предварительный список кандидатов на очистку (безопасный режим — удаление отключено)
            </p>
            <p className="text-purple-800/90 mt-0.5">
              Отмечено кандидатов: <strong>{cleanupIds.length}</strong>. Вы можете выбрать тестовые товары,
              проверить их связанные файлы/фото и скопировать список для согласования очистки.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={selectAllTestCandidatesOnPage}
            className="min-h-[40px] sm:min-h-0 text-xs bg-white border-purple-300 text-purple-900 hover:bg-purple-100"
          >
            Выбрать все тестовые
          </Button>
          {cleanupIds.length > 0 && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopyCleanupManifest}
                className="min-h-[40px] sm:min-h-0 text-xs bg-white border-purple-300 text-purple-900 hover:bg-purple-100"
              >
                {copiedCleanupList ? (
                  <>
                    <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                    Скопировано
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 mr-1" />
                    Копировать список ({cleanupIds.length})
                  </>
                )}
              </Button>
              <button
                type="button"
                onClick={() => setCleanupIds([])}
                className="text-xs text-purple-700 hover:text-purple-950 underline px-2 py-1"
              >
                Снять выбор
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-sm text-xs text-red-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            className="min-h-[44px] sm:min-h-0 px-4 text-xs"
          >
            Повторить
          </Button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 border border-atelier-border rounded-sm shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3 justify-between">
          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-atelier-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Поиск по названию, slug или категории..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-9 pr-3 py-2 min-h-[44px] text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2.5">
            {/* Category Filter */}
            <div className="flex items-center space-x-1.5 text-xs">
              <Filter className="w-3.5 h-3.5 text-atelier-muted shrink-0 hidden sm:block" />
              <select
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-auto px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-2 text-xs border border-atelier-border rounded-sm bg-white focus:outline-none focus:border-brand-900"
              >
                <option value="ALL">Все категории</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.title || c.name || c.slug}
                    {c.isActive === false ? " (скрыта)" : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Publication Status Filter */}
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-2 text-xs border border-atelier-border rounded-sm bg-white focus:outline-none focus:border-brand-900"
            >
              <option value="ALL">Все статусы публикации</option>
              <option value="ACTIVE">Опубликованы</option>
              <option value="INACTIVE">Черновики / Сняты</option>
            </select>

            {/* Purchase Guard Readiness Filter */}
            <select
              value={selectedReadiness}
              onChange={(e) => {
                setSelectedReadiness(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-2 text-xs border border-atelier-border rounded-sm bg-white focus:outline-none focus:border-brand-900"
            >
              <option value="ALL">Purchase Guard: Все</option>
              <option value="READY">READY (готовы к продаже)</option>
              <option value="BLOCKED">BLOCKED (заблокированы)</option>
            </select>

            {/* Real vs Test Classification Filter */}
            <select
              value={selectedClassification}
              onChange={(e) => {
                setSelectedClassification(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-2 text-xs border border-atelier-border rounded-sm bg-white focus:outline-none focus:border-brand-900"
            >
              <option value="ALL">Тип: Все товары</option>
              <option value="REAL">Только реальные</option>
              <option value="TEST">Только тестовые (E2E)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white border border-atelier-border rounded-sm shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="p-12 text-center text-xs text-atelier-muted">
              Загрузка административного списка выкроек...
            </div>
          ) : products.length === 0 ? (
            <div className="p-12 text-center text-xs text-atelier-muted space-y-3">
              <Package className="w-8 h-8 mx-auto text-atelier-muted stroke-1" />
              <p>По выбранным фильтрам выкройки не найдены</p>
              <Button
                size="sm"
                variant="outline"
                className="text-xs"
                onClick={() => {
                  setSearchInput("");
                  setSearch("");
                  setSelectedCategory("ALL");
                  setSelectedStatus("ALL");
                  setSelectedReadiness("ALL");
                  setSelectedClassification("ALL");
                  setPage(1);
                }}
              >
                Сбросить фильтры
              </Button>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-atelier-surface text-atelier-muted uppercase tracking-wider text-[10px] border-b border-atelier-border">
                <tr>
                  <th className="py-3 px-3 w-10 text-center" title="Кандидат на очистку">
                    #
                  </th>
                  <th className="py-3 px-4">Выкройка и тип</th>
                  <th className="py-3 px-4">Категория</th>
                  <th className="py-3 px-4">Цена (KGS)</th>
                  <th className="py-3 px-4">Purchase Guard</th>
                  <th className="py-3 px-4">Публикация</th>
                  <th className="py-3 px-4 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-atelier-border">
                {products.map((p) => {
                  const isActive = p.isActive !== false;
                  const isActionLoading = actionLoadingId === p.id;
                  const hasDiscount = p.isDiscountActive && p.discountPrice && p.discountPrice < p.basePrice;
                  const isSelectedForCleanup = cleanupIds.includes(p.id);
                  const pg = p.purchaseGuard;

                  return (
                    <tr
                      key={p.id}
                      className={`transition-colors ${
                        isSelectedForCleanup
                          ? "bg-purple-50/50"
                          : p.isTestCandidate
                          ? "bg-amber-50/20 hover:bg-amber-50/40"
                          : "hover:bg-atelier-subtle"
                      }`}
                    >
                      {/* Safe cleanup checkbox */}
                      <td className="py-3 px-3 text-center align-top pt-4">
                        <input
                          type="checkbox"
                          checked={isSelectedForCleanup}
                          onChange={() => toggleCleanupCandidate(p.id)}
                          aria-label={`Отметить ${p.title} как кандидата на очистку`}
                          className="w-4 h-4 rounded border-atelier-border text-purple-700 focus:ring-purple-500 cursor-pointer"
                        />
                      </td>

                      {/* Product info + Real/Test badge */}
                      <td className="py-3 px-4">
                        <div className="flex items-start space-x-3">
                          <div className="w-12 h-14 bg-atelier-surface border border-atelier-border rounded-sm overflow-hidden shrink-0 flex items-center justify-center">
                            {p.coverImage ? (
                              <img
                                src={p.coverImage}
                                alt={p.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package className="w-5 h-5 text-atelier-muted stroke-1" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                              {p.isTestCandidate ? (
                                <span
                                  className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200"
                                  title={p.testCandidateReasons.join(", ")}
                                >
                                  <FlaskConical className="w-2.5 h-2.5 mr-0.5" />
                                  ТЕСТОВЫЙ
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  РЕАЛЬНЫЙ
                                </span>
                              )}
                              {p.isNew && (
                                <span className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded">
                                  <Sparkles className="w-2.5 h-2.5 mr-0.5" />
                                  Новинка
                                </span>
                              )}
                              {p.isBestseller && (
                                <span className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded">
                                  <Flame className="w-2.5 h-2.5 mr-0.5" />
                                  Хит
                                </span>
                              )}
                              {hasDiscount && (
                                <span className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded">
                                  <Tag className="w-2.5 h-2.5 mr-0.5" />-{p.discountPercent || ""}%
                                </span>
                              )}
                            </div>

                            <div className="font-semibold text-brand-950 hover:text-brand-700">
                              <Link href={`/admin/products/${p.id}/edit`}>{p.title}</Link>
                            </div>
                            <div className="text-[11px] text-atelier-muted font-mono flex flex-wrap items-center gap-x-2">
                              <span>/{p.slug}</span>
                              <span>•</span>
                              <span>
                                Фото: {p.assetsSummary.imagesCount} · Файлы: {p.assetsSummary.digitalFilesCount}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3 px-4 text-atelier-charcoal align-top">
                        <div>{p.category?.title || p.category?.name || p.category?.slug || "—"}</div>
                        {p.category?.isActive === false && (
                          <span className="text-[10px] text-amber-700">(категория скрыта)</span>
                        )}
                      </td>

                      {/* Prices */}
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        {hasDiscount ? (
                          <div className="flex items-baseline space-x-1.5">
                            <span className="font-bold text-rose-700 font-mono">
                              {Number(p.discountPrice).toLocaleString("ru-RU")} KGS
                            </span>
                            <span className="text-[11px] text-atelier-muted line-through font-mono">
                              {Number(p.basePrice).toLocaleString("ru-RU")}
                            </span>
                          </div>
                        ) : (
                          <div className="font-semibold text-brand-950 font-mono">
                            {Number(p.basePrice || 0).toLocaleString("ru-RU")} KGS
                          </div>
                        )}
                        {p.bundlePrice ? (
                          <div className="text-[10px] text-brand-800 font-medium mt-0.5">
                            ALL: <span className="font-mono font-bold">{Number(p.bundlePrice).toLocaleString("ru-RU")} KGS</span>
                          </div>
                        ) : (
                          <div className="text-[10px] text-atelier-muted">Без комплекта</div>
                        )}
                      </td>

                      {/* Purchase Guard Status & Reasons */}
                      <td className="py-3 px-4 align-top">
                        <div className="space-y-1.5">
                          <div className="flex items-center space-x-1.5">
                            {pg.status === "READY" ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                <ShieldCheck className="w-3 h-3 mr-1" />
                                READY ({pg.availableVariantsCount}/{pg.totalVariantsCount})
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-800 border border-red-300">
                                <ShieldAlert className="w-3 h-3 mr-1" />
                                BLOCKED ({pg.availableVariantsCount}/{pg.totalVariantsCount})
                              </span>
                            )}
                          </div>

                          {pg.reasons.length > 0 && (
                            <div className="flex flex-wrap gap-1 max-w-[230px]">
                              {pg.reasons.map((code) => {
                                const conf = REASON_LABELS[code] || {
                                  label: code,
                                  className: "bg-neutral-100 text-neutral-700 border-neutral-300",
                                };
                                return (
                                  <span
                                    key={code}
                                    className={`inline-block px-1.5 py-0.5 text-[9px] font-mono font-semibold border rounded ${conf.className}`}
                                  >
                                    {conf.label}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Publication Status */}
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <Badge variant={isActive ? "success" : "neutral"}>
                          {isActive ? "Опубликована" : "Черновик / Скрыта"}
                        </Badge>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right align-top">
                        <div className="inline-flex flex-wrap sm:flex-nowrap items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setInspectProduct(p)}
                            className="min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 text-xs sm:text-[11px] text-purple-800 hover:bg-purple-50"
                            title="Просмотреть связанные DigitalFile и изображения"
                          >
                            <FolderOpen className="w-3.5 h-3.5 mr-1" />
                            Связи
                          </Button>

                          <Link href={`/admin/products/${p.id}/edit`} title="Редактировать">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 text-xs sm:text-[11px] text-atelier-charcoal hover:text-brand-950"
                            >
                              <Edit2 className="w-3.5 h-3.5 mr-1" />
                              Изменить
                            </Button>
                          </Link>

                          <Link href={`/admin/products/${p.id}/files`} title="Управление фото и матрицей PDF">
                            <Button
                              variant="outline"
                              size="sm"
                              className="min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 text-xs sm:text-[11px] text-brand-900 border-brand-300 hover:bg-brand-50"
                            >
                              <FileText className="w-3.5 h-3.5 mr-1 text-brand-700" />
                              Файлы
                            </Button>
                          </Link>

                          <Link href={`/catalog/${p.slug}`} target="_blank" title="Открыть на сайте">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 p-2 flex items-center justify-center"
                            >
                              <Eye className="w-3.5 h-3.5 text-atelier-muted hover:text-brand-900" />
                            </Button>
                          </Link>

                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isActionLoading}
                            onClick={() => handleToggleStatus(p.id, isActive)}
                            className="min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 text-xs sm:text-[11px]"
                            title={isActive ? "Снять с публикации" : "Опубликовать"}
                          >
                            {isActive ? (
                              <>
                                <XCircle className="w-3.5 h-3.5 mr-1 text-amber-600" />
                                В черновик
                              </>
                            ) : (
                              <>
                                <CheckCircle className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                                Опубликовать
                              </>
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-atelier-border bg-atelier-surface/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-atelier-muted">
          <span>
            Показано <strong>{products.length}</strong> из <strong>{totalItems}</strong> моделей (страница{" "}
            {page} из {totalPages})
          </span>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[40px] sm:min-h-0 sm:h-8 px-3 text-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5 mr-1" />
              Назад
            </Button>
            <span className="px-2 font-mono text-brand-950 font-semibold">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[40px] sm:min-h-0 sm:h-8 px-3 text-xs"
            >
              Вперёд
              <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </div>
        </div>
      </div>

      {/* Related DigitalFiles & Images Inspector Modal (Read-only) */}
      {inspectProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Связанные файлы и изображения"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspectProduct(null)}
        >
          <div
            className="bg-white max-w-2xl w-full rounded-md border border-atelier-border shadow-2xl max-h-[85vh] overflow-y-auto p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-atelier-border pb-3">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-brand-700">
                    Связанные медиа и DigitalFile (только просмотр)
                  </span>
                  {inspectProduct.isTestCandidate && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold bg-purple-100 text-purple-800 rounded">
                      ТЕСТОВЫЙ КАНДИДАТ
                    </span>
                  )}
                </div>
                <h2 className="font-serif text-lg font-bold text-brand-950 mt-0.5">
                  {inspectProduct.title}
                </h2>
                <p className="text-[11px] font-mono text-atelier-muted">
                  ID: {inspectProduct.id} · /{inspectProduct.slug}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectProduct(null)}
                className="p-1.5 text-atelier-muted hover:text-brand-950 rounded"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Images */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-950 flex items-center space-x-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-brand-700" />
                <span>Изображения ({inspectProduct.assetsSummary.imagesCount})</span>
              </h3>
              {inspectProduct.assetsSummary.images.length === 0 ? (
                <p className="text-xs text-atelier-muted">Изображения отсутствуют.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {inspectProduct.assetsSummary.images.map((img) => (
                    <div
                      key={img.id}
                      className="flex items-center space-x-2.5 p-2 border border-atelier-border rounded bg-atelier-surface/40"
                    >
                      <img
                        src={img.imageUrl}
                        alt=""
                        className="w-10 h-12 object-cover rounded border border-atelier-border shrink-0"
                      />
                      <div className="min-w-0 flex-1 text-[11px]">
                        <p className="font-mono truncate text-brand-950">{img.imageUrl}</p>
                        {img.isCover && (
                          <span className="text-[10px] font-semibold text-emerald-700">Обложка</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Digital Files */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-950 flex items-center space-x-1.5">
                <FileText className="w-3.5 h-3.5 text-brand-700" />
                <span>Связанные DigitalFile ({inspectProduct.assetsSummary.digitalFilesCount})</span>
              </h3>
              {inspectProduct.assetsSummary.digitalFiles.length === 0 ? (
                <p className="text-xs text-atelier-muted">
                  Записи DigitalFile отсутствуют (вариантов: {inspectProduct.purchaseGuard.totalVariantsCount}).
                </p>
              ) : (
                <div className="border border-atelier-border rounded overflow-hidden">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-atelier-surface text-atelier-muted border-b border-atelier-border">
                      <tr>
                        <th className="py-1.5 px-2.5">SKU варианта</th>
                        <th className="py-1.5 px-2.5">Формат</th>
                        <th className="py-1.5 px-2.5">Версий</th>
                        <th className="py-1.5 px-2.5">Файл</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-atelier-border">
                      {inspectProduct.assetsSummary.digitalFiles.map((df) => (
                        <tr key={df.id}>
                          <td className="py-1.5 px-2.5 font-mono">{df.variantSku}</td>
                          <td className="py-1.5 px-2.5">{df.formatCode}</td>
                          <td className="py-1.5 px-2.5 font-mono">{df.versionsCount}</td>
                          <td className="py-1.5 px-2.5 truncate max-w-[180px]">
                            {df.latestFileName || "— (нет версий)"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 3D Models */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-950 flex items-center space-x-1.5">
                <Box className="w-3.5 h-3.5 text-brand-700" />
                <span>3D-модели ({inspectProduct.assetsSummary.models3dCount})</span>
              </h3>
              {inspectProduct.assetsSummary.models3d.length === 0 ? (
                <p className="text-xs text-atelier-muted">3D-модели отсутствуют.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {inspectProduct.assetsSummary.models3d.map((m) => (
                    <li
                      key={m.id}
                      className="p-2 border border-atelier-border rounded bg-atelier-surface/40 flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{m.title}</span>
                      <span className="font-mono text-[11px] text-atelier-muted shrink-0">
                        {m.fileSizeBytes} B
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pt-3 border-t border-atelier-border flex items-center justify-between">
              <Link href={`/admin/products/${inspectProduct.id}/files`}>
                <Button size="sm" variant="outline" className="text-xs">
                  Открыть матрицу файлов →
                </Button>
              </Link>
              <Button size="sm" onClick={() => setInspectProduct(null)} className="text-xs">
                Закрыть
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
