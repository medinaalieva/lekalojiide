"use client";

import React from "react";
import { Category, FilterItem } from "../../types";
import { Filter, RotateCcw, X, Check, Sparkles, Flame, Tag } from "lucide-react";

export interface CatalogFiltersProps {
  categories: Category[];
  selectedCategorySlug: string;
  onSelectCategorySlug: (slug: string) => void;
  selectedSizes: string[];
  onToggleSize: (code: string) => void;
  selectedHeights: string[];
  onToggleHeight: (code: string) => void;
  selectedFormats: string[];
  onToggleFormat: (code: string) => void;
  selectedDifficulties: string[];
  onToggleDifficulty: (level: string) => void;
  isNewOnly: boolean;
  onToggleNewOnly: () => void;
  isBestsellerOnly: boolean;
  onToggleBestsellerOnly: () => void;
  hasDiscountOnly: boolean;
  onToggleDiscountOnly: () => void;
  availableSizes?: Array<FilterItem | string>;
  availableHeights?: Array<FilterItem | string>;
  availableFormats?: Array<FilterItem | string>;
  availableDifficulties?: string[];
  activeCount: number;
  onReset: () => void;
  isMobileDrawerOpen?: boolean;
  onCloseMobileDrawer?: () => void;
}

const getFilterCode = (item: any): string =>
  typeof item === "object" ? item?.code || item?.id || "" : String(item);

const getFilterLabel = (item: any): string =>
  typeof item === "object" ? item?.label || item?.code || "" : String(item);

// Filter out legacy seed codes like C44-187144, C170-187144, CA4-187144
const isLegacySeedCode = (code: string): boolean => /^C[0-9A-Z]+-\d+$/i.test(code);

const DIFFICULTY_MAP: Record<string, { label: string; activeClass: string }> = {
  BEGINNER: {
    label: "Для начинающих",
    activeClass: "bg-brand-chocolate text-white border-brand-chocolate",
  },
  INTERMEDIATE: {
    label: "Средняя сложность",
    activeClass: "bg-brand-chocolate text-white border-brand-chocolate",
  },
  ADVANCED: {
    label: "Продвинутый",
    activeClass: "bg-brand-chocolate text-white border-brand-chocolate",
  },
};

export function CatalogFilters({
  categories,
  selectedCategorySlug,
  onSelectCategorySlug,
  selectedSizes,
  onToggleSize,
  selectedHeights,
  onToggleHeight,
  selectedFormats,
  onToggleFormat,
  selectedDifficulties,
  onToggleDifficulty,
  isNewOnly,
  onToggleNewOnly,
  isBestsellerOnly,
  onToggleBestsellerOnly,
  hasDiscountOnly,
  onToggleDiscountOnly,
  availableSizes = ["40", "42", "44", "46", "48", "50", "52", "54", "56", "58", "60", "ALL"],
  availableHeights = ["158-164", "164-170", "170-176"],
  availableFormats = ["A4", "PLOTTER_900", "LETTER"],
  availableDifficulties = ["BEGINNER", "INTERMEDIATE", "ADVANCED"],
  activeCount,
  onReset,
  isMobileDrawerOpen = false,
  onCloseMobileDrawer,
}: CatalogFiltersProps) {
  // Deduplicate and clean sizes
  const cleanSizes = React.useMemo(() => {
    const seen = new Set<string>();
    const result: { code: string; label: string }[] = [];
    for (const item of availableSizes) {
      const code = getFilterCode(item);
      if (!code || isLegacySeedCode(code) || seen.has(code)) continue;
      seen.add(code);
      result.push({ code, label: getFilterLabel(item) });
    }
    return result.length > 0
      ? result
      : ["40", "42", "44", "46", "48", "50", "52", "54", "56", "58", "60", "ALL"].map((c) => ({
          code: c,
          label: c,
        }));
  }, [availableSizes]);

  // Deduplicate and clean heights
  const cleanHeights = React.useMemo(() => {
    const seen = new Set<string>();
    const result: { code: string; label: string }[] = [];
    for (const item of availableHeights) {
      const code = getFilterCode(item);
      if (!code || isLegacySeedCode(code) || seen.has(code)) continue;
      seen.add(code);
      result.push({ code, label: getFilterLabel(item) });
    }
    return result.length > 0
      ? result
      : ["158-164", "164-170", "170-176"].map((c) => ({
          code: c,
          label: `${c} см`,
        }));
  }, [availableHeights]);

  // Deduplicate and clean formats
  const cleanFormats = React.useMemo(() => {
    const seen = new Set<string>();
    const result: { code: string; label: string }[] = [];
    for (const item of availableFormats) {
      const code = getFilterCode(item);
      if (!code || isLegacySeedCode(code) || seen.has(code)) continue;
      seen.add(code);
      result.push({ code, label: getFilterLabel(item) });
    }
    return result.length > 0
      ? result
      : [
          { code: "A4", label: "А4 (принтер)" },
          { code: "PLOTTER_900", label: "Плоттер 900 мм" },
          { code: "LETTER", label: "US Letter" },
        ];
  }, [availableFormats]);

  // Shared Filter Sections
  const renderFilterSections = () => (
    <div className="space-y-6">
      {/* Quick Special Badges */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-taupe mb-2.5">
          Специальные подборки
        </h3>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={onToggleNewOnly}
            className={`inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium rounded-full border transition-all ${
              isNewOnly
                ? "bg-brand-chocolate text-white border-brand-chocolate shadow-2xs font-semibold"
                : "bg-white text-brand-chocolate border-[#EAE4DC] hover:border-brand-taupe"
            }`}
          >
            <Sparkles className={`w-3 h-3 ${isNewOnly ? "text-brand-beige" : "text-brand-rose"}`} />
            <span>Новинки</span>
          </button>

          <button
            type="button"
            onClick={onToggleBestsellerOnly}
            className={`inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium rounded-full border transition-all ${
              isBestsellerOnly
                ? "bg-brand-rose text-white border-brand-rose shadow-2xs font-semibold"
                : "bg-white text-brand-chocolate border-[#EAE4DC] hover:border-brand-taupe"
            }`}
          >
            <Flame className={`w-3 h-3 ${isBestsellerOnly ? "text-white" : "text-brand-rose"}`} />
            <span>Хиты продаж</span>
          </button>

          <button
            type="button"
            onClick={onToggleDiscountOnly}
            className={`inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium rounded-full border transition-all ${
              hasDiscountOnly
                ? "bg-brand-rose text-white border-brand-rose shadow-2xs font-semibold"
                : "bg-white text-brand-chocolate border-[#EAE4DC] hover:border-brand-taupe"
            }`}
          >
            <Tag className={`w-3 h-3 ${hasDiscountOnly ? "text-white" : "text-brand-rose"}`} />
            <span>Со скидкой</span>
          </button>
        </div>
      </div>

      {/* Categories */}
      <div className="pt-4 border-t border-brand-beige/60">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-taupe mb-2.5">
          Категории
        </h3>
        <ul className="space-y-1 text-sm">
          <li>
            <button
              type="button"
              onClick={() => onSelectCategorySlug("")}
              className={`w-full text-left px-2.5 py-1.5 rounded-xs transition-colors text-xs flex items-center justify-between ${
                !selectedCategorySlug
                  ? "bg-brand-chocolate font-semibold text-white"
                  : "text-brand-graphite hover:bg-brand-ivory/60"
              }`}
            >
              <span>Все категории</span>
              {!selectedCategorySlug && <Check className="w-3.5 h-3.5 text-brand-beige" />}
            </button>
          </li>
          {categories.map((cat) => {
            const catLabel = cat.title || cat.name || "Категория";
            const isDressSlug = (s: string) => s === "platya" || s === "plate";
            const isParentSelected =
              selectedCategorySlug === cat.slug ||
              (isDressSlug(selectedCategorySlug) &&
                (isDressSlug(cat.slug) || (cat.title || "").toLowerCase().includes("плать")));

            const hasChildren = Boolean(cat.children && cat.children.length > 0);
            const hasSelectedChild = Boolean(
              hasChildren &&
                cat.children!.some(
                  (ch) =>
                    selectedCategorySlug === ch.slug ||
                    (isDressSlug(selectedCategorySlug) &&
                      (isDressSlug(ch.slug) || (ch.title || "").toLowerCase().includes("плать")))
                )
            );

            return (
              <li key={cat.id} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => onSelectCategorySlug(isParentSelected ? "" : cat.slug)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-xs transition-colors text-xs flex items-center justify-between ${
                    isParentSelected
                      ? "bg-brand-chocolate font-semibold text-white"
                      : hasSelectedChild
                      ? "bg-brand-ivory text-brand-chocolate font-semibold"
                      : "text-brand-graphite hover:bg-brand-ivory/60 font-medium"
                  }`}
                >
                  <span className="truncate pr-2">{catLabel}</span>
                  {isParentSelected && <Check className="w-3.5 h-3.5 shrink-0 text-brand-beige" />}
                </button>

                {hasChildren && (
                  <ul className="pl-3.5 border-l-2 border-brand-beige my-1 space-y-0.5">
                    {cat.children!.map((child) => {
                      const childLabel = child.title || child.name || child.slug;
                      const isChildSelected =
                        selectedCategorySlug === child.slug ||
                        (isDressSlug(selectedCategorySlug) &&
                          (isDressSlug(child.slug) ||
                            (child.title || "").toLowerCase().includes("плать")));

                      return (
                        <li key={child.id}>
                          <button
                            type="button"
                            onClick={() =>
                              onSelectCategorySlug(isChildSelected ? "" : child.slug)
                            }
                            className={`w-full text-left px-2 py-1 rounded-xs transition-colors text-[11px] flex items-center justify-between ${
                              isChildSelected
                                ? "bg-brand-chocolate font-semibold text-white"
                                : "text-brand-taupe hover:text-brand-chocolate hover:bg-brand-ivory/60"
                            }`}
                          >
                            <span className="truncate pr-1">{childLabel}</span>
                            {isChildSelected && <Check className="w-3 h-3 shrink-0 text-brand-beige" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Sewing Difficulty Level */}
      <div className="pt-4 border-t border-brand-beige/60">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-taupe mb-2.5">
          Уровень сложности
        </h3>
        <div className="space-y-1.5">
          {availableDifficulties.map((level) => {
            const isSelected = selectedDifficulties.includes(level);
            const conf = DIFFICULTY_MAP[level] || {
              label: level,
              activeClass: "bg-brand-chocolate text-white border-brand-chocolate",
            };
            return (
              <button
                key={level}
                type="button"
                onClick={() => onToggleDifficulty(level)}
                className={`w-full text-left px-2.5 py-1.5 text-xs rounded-xs border transition-all flex items-center justify-between ${
                  isSelected
                    ? `${conf.activeClass} font-semibold shadow-2xs`
                    : "border-brand-beige bg-white text-brand-graphite hover:bg-brand-ivory/60"
                }`}
              >
                <span>{conf.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-brand-beige" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sizes (RU) */}
      <div className="pt-4 border-t border-brand-beige/60">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-taupe">
            Размер (RU)
          </h3>
          {selectedSizes.length > 0 && (
            <span className="text-[10px] text-brand-rose font-mono font-bold">
              Выбрано: {selectedSizes.length}
            </span>
          )}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {cleanSizes.map(({ code, label }) => {
            const isSelected = selectedSizes.includes(code);
            return (
              <button
                key={code}
                type="button"
                onClick={() => onToggleSize(code)}
                className={`h-8 px-1 text-xs font-medium border rounded-xs transition-all truncate text-center ${
                  isSelected
                    ? "bg-brand-chocolate text-white border-brand-chocolate font-bold shadow-2xs"
                    : "border-brand-beige bg-white text-brand-graphite hover:border-brand-taupe"
                }`}
                title={label}
              >
                {code}
              </button>
            );
          })}
        </div>
      </div>

      {/* Heights */}
      <div className="pt-4 border-t border-brand-beige/60">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-taupe">
            Ростовая группа
          </h3>
          {selectedHeights.length > 0 && (
            <span className="text-[10px] text-brand-rose font-mono font-bold">
              {selectedHeights.length}
            </span>
          )}
        </div>
        <div className="space-y-1.5">
          {cleanHeights.map(({ code, label }) => {
            const isSelected = selectedHeights.includes(code);
            const displayLabel = label.includes("см") ? label : `${label} см`;
            return (
              <button
                key={code}
                type="button"
                onClick={() => onToggleHeight(code)}
                className={`w-full text-left px-2.5 py-1.5 text-xs rounded-xs border transition-all flex items-center justify-between ${
                  isSelected
                    ? "bg-brand-chocolate text-white border-brand-chocolate font-semibold shadow-2xs"
                    : "border-brand-beige bg-white text-brand-graphite hover:bg-brand-ivory/60"
                }`}
              >
                <span>{displayLabel}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-brand-beige" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Formats */}
      <div className="pt-4 border-t border-brand-beige/60">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-taupe">
            Формат печати
          </h3>
          {selectedFormats.length > 0 && (
            <span className="text-[10px] text-brand-rose font-mono font-bold">
              {selectedFormats.length}
            </span>
          )}
        </div>
        <div className="space-y-1.5">
          {cleanFormats.map(({ code, label }) => {
            const isSelected = selectedFormats.includes(code);
            return (
              <button
                key={code}
                type="button"
                onClick={() => onToggleFormat(code)}
                className={`w-full text-left px-2.5 py-1.5 text-xs rounded-xs border transition-all flex items-center justify-between ${
                  isSelected
                    ? "bg-brand-chocolate text-white border-brand-chocolate font-semibold shadow-2xs"
                    : "border-brand-beige bg-white text-brand-graphite hover:bg-brand-ivory/60"
                }`}
              >
                <span>{label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-brand-beige" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* DESKTOP SIDEBAR (hidden on mobile < lg) */}
      <aside className="hidden lg:block w-full bg-white p-5 border border-[#EAE4DC] rounded-lg sticky top-24 shadow-2xs">
        <div className="flex items-center justify-between border-b border-brand-beige/60 pb-3.5 mb-5">
          <div className="flex items-center space-x-2">
            <Filter className="w-4 h-4 text-brand-chocolate stroke-[1.6]" />
            <h2 className="text-xs font-bold tracking-widest uppercase text-brand-chocolate">
              Фильтры
            </h2>
            {activeCount > 0 && (
              <span className="px-1.5 py-0.2 text-[10px] font-mono font-bold bg-brand-rose text-white rounded-xs">
                {activeCount}
              </span>
            )}
          </div>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onReset}
              className="text-xs text-brand-rose hover:text-brand-chocolate flex items-center space-x-1 font-medium transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Сбросить</span>
            </button>
          )}
        </div>

        {renderFilterSections()}
      </aside>

      {/* MOBILE DRAWER / SLIDE-OVER (Visible on screens < lg when opened) */}
      {isMobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
            onClick={onCloseMobileDrawer}
            aria-hidden="true"
          />

          {/* Drawer Panel */}
          <div className="fixed inset-y-0 right-0 max-w-full w-full sm:max-w-md bg-white shadow-2xl flex flex-col z-50 transform transition-transform animate-in slide-in-from-right duration-300">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-brand-beige bg-brand-ivory/50 shrink-0">
              <div className="flex items-center space-x-2">
                <Filter className="w-4 h-4 text-brand-chocolate stroke-[1.6]" />
                <h2 className="text-sm font-serif font-bold text-brand-chocolate">
                  Фильтры каталога
                </h2>
                {activeCount > 0 && (
                  <span className="px-2 py-0.5 text-xs font-mono font-bold bg-brand-rose text-white rounded-full">
                    {activeCount}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onCloseMobileDrawer}
                className="p-1.5 text-brand-taupe hover:text-brand-chocolate rounded-xs hover:bg-white transition-colors"
                aria-label="Закрыть фильтры"
              >
                <X className="w-5 h-5 stroke-[1.6]" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-5 pb-24">
              {renderFilterSections()}
            </div>

            {/* Sticky Footer */}
            <div className="p-4 border-t border-brand-beige bg-white flex items-center gap-3 shrink-0">
              {activeCount > 0 && (
                <button
                  type="button"
                  onClick={onReset}
                  className="w-1/3 py-2.5 px-3 border border-brand-beige text-xs font-semibold uppercase tracking-wider text-brand-chocolate hover:bg-brand-ivory/40 rounded-xs transition-colors text-center"
                >
                  Сбросить
                </button>
              )}
              <button
                type="button"
                onClick={onCloseMobileDrawer}
                className={`py-2.5 px-4 bg-brand-rose hover:bg-brand-roseHover text-white text-xs font-semibold uppercase tracking-wider rounded-xs transition-colors shadow-xs text-center ${
                  activeCount > 0 ? "w-2/3" : "w-full"
                }`}
              >
                Применить
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
