"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "../../../../lib/api";
import { validateClientImageUrl } from "../../../../lib/image-url";
import { Category, DifficultyLevel, HeightItem, FormatItem } from "../../../../types";
import { Button } from "../../../../components/ui/Button";
import {
  Package,
  ArrowLeft,
  Save,
  AlertCircle,
  CheckCircle2,
  Layers,
  Upload,
  Image as ImageIcon,
  Sparkles,
  Flame,
  TrendingUp,
  Tag,
  DollarSign,
  Scissors,
  Video,
  FileCheck2,
  Eye,
  Info,
  Star,
  Trash2,
} from "lucide-react";

interface DraftProductImage {
  id: string;
  url: string;
  isCover: boolean;
  fileName?: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      if (typeof result === "string" && result.length > 0) {
        resolve(result);
      } else {
        reject(new Error(`Не удалось прочитать файл "${file.name}"`));
      }
    };
    reader.onerror = () => {
      reject(new Error(`Ошибка чтения файла "${file.name}" с устройства`));
    };
    reader.readAsDataURL(file);
  });
}

interface SizeItem {
  id: string;
  code: string;
  label: string;
  displayOrder: number;
}

export default function AdminNewProductPage() {
  const router = useRouter();

  // Reference data
  const [categories, setCategories] = useState<Category[]>([]);
  const [availableSizes, setAvailableSizes] = useState<SizeItem[]>([]);
  const [availableHeights, setAvailableHeights] = useState<HeightItem[]>([]);
  const [availableFormats, setAvailableFormats] = useState<FormatItem[]>([]);
  const [isLoadingRefs, setIsLoadingRefs] = useState(true);

  // Form State - Основное
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [selectedMainCategoryId, setSelectedMainCategoryId] = useState("");
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [difficultyLevel, setDifficultyLevel] = useState<DifficultyLevel>("INTERMEDIATE");
  const [shortDescription, setShortDescription] = useState("");
  const [description, setDescription] = useState("");

  // Form State - Цены и скидки
  const [basePrice, setBasePrice] = useState("450");
  const [hasBundleOption, setHasBundleOption] = useState(true);
  const [bundlePrice, setBundlePrice] = useState("1200");
  const [hasDiscount, setHasDiscount] = useState(false);
  const [discountPrice, setDiscountPrice] = useState("");
  const [discountFrom, setDiscountFrom] = useState("");
  const [discountUntil, setDiscountUntil] = useState("");

  // Form State - Маркетинговые бейджи
  const [isNew, setIsNew] = useState(true);
  const [isBestseller, setIsBestseller] = useState(false);
  const [isPopular, setIsPopular] = useState(false);

  // Form State - Ткани и мерки
  const [fabricType, setFabricType] = useState("Шелк, плательная вискоза, тенсель, штапель, лен");
  const [notions, setNotions] = useState("Потайная молния 50 см, нитки в тон (2 кат.), дублерин 0.3 м");
  const [consumption, setConsumption] = useState("42–46: 1.8 м; 48–52: 2.1 м; 54–60: 2.5 м при ширине 140 см");
  const [measurements, setMeasurements] = useState("Длина по спинке: 118 см, прибавка по груди: +4 см, по талии: +2 см");

  // Form State - Медиа
  const [productImages, setProductImages] = useState<DraftProductImage[]>([]);
  const [manualImageUrl, setManualImageUrl] = useState("");
  const [technicalDrawingUrl, setTechnicalDrawingUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [partialCreatedProductId, setPartialCreatedProductId] = useState<string | null>(null);

  const activeCoverImage =
    productImages.find((img) => img.isCover) || productImages[0] || null;
  const coverImageUrl = activeCoverImage?.url || "";

  // Matrix Generator State
  const [generateVariants, setGenerateVariants] = useState(true);
  const [selectedSizes, setSelectedSizes] = useState<string[]>(["42", "44", "46", "48", "50"]);
  const [selectedHeights, setSelectedHeights] = useState<string[]>(["164-170"]);
  const [selectedFormats, setSelectedFormats] = useState<string[]>(["A4", "PLOTTER_900"]);

  // UI state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Derived categories hierarchy
  const { mainCategories, subcategoriesByParent } = React.useMemo(() => {
    const mains: Category[] = [];
    const subMap: Record<string, Category[]> = {};

    categories.forEach((cat) => {
      if (!cat.parentId) {
        mains.push(cat);
        if (cat.children && cat.children.length > 0) {
          subMap[cat.id] = [...cat.children];
        }
      } else {
        if (!subMap[cat.parentId]) {
          subMap[cat.parentId] = [];
        }
        if (!subMap[cat.parentId].some((c) => c.id === cat.id)) {
          subMap[cat.parentId].push(cat);
        }
      }
    });

    return {
      mainCategories: mains.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)),
      subcategoriesByParent: subMap,
    };
  }, [categories]);

  const availableSubcategories = React.useMemo(() => {
    return subcategoriesByParent[selectedMainCategoryId] || [];
  }, [subcategoriesByParent, selectedMainCategoryId]);

  // Load Categories, Sizes, Heights & Formats
  useEffect(() => {
    const fetchReferences = async () => {
      try {
        let catData: Category[] = [];
        try {
          const adminCatRes = await api.get<{ success: boolean; data: Category[] }>("/api/v1/admin/categories");
          if (adminCatRes.success && adminCatRes.data && adminCatRes.data.length > 0) {
            catData = adminCatRes.data;
          }
        } catch {
          // ignore
        }

        const [catRes, sizeRes, heightRes, formatRes] = await Promise.all([
          catData.length === 0
            ? api.get<{ success: boolean; data: Category[] }>("/api/v1/catalog/categories")
            : Promise.resolve({ success: true, data: catData }),
          api.get<{ success: boolean; data: SizeItem[] }>("/api/v1/admin/sizes"),
          api.get<{ success: boolean; data: HeightItem[] }>("/api/v1/admin/heights"),
          api.get<{ success: boolean; data: FormatItem[] }>("/api/v1/admin/formats"),
        ]);

        const resolvedCats = catData.length > 0 ? catData : (catRes.data || []);
        if (resolvedCats.length > 0) {
          setCategories(resolvedCats);
          const firstMain = resolvedCats.find((c) => !c.parentId) || resolvedCats[0];
          const mainId = firstMain.id;
          setSelectedMainCategoryId(mainId);

          const children = firstMain.children || resolvedCats.filter((c) => c.parentId === mainId);
          if (children && children.length > 0) {
            setSelectedSubcategoryId(children[0].id);
            setCategoryId(children[0].id);
          } else {
            setSelectedSubcategoryId("");
            setCategoryId(mainId);
          }
        }

        if (sizeRes.success && sizeRes.data && sizeRes.data.length > 0) {
          setAvailableSizes(sizeRes.data);
          const defaultCodes = sizeRes.data
            .map((s) => s.code)
            .filter((c) => ["42", "44", "46", "48", "50"].includes(c));
          if (defaultCodes.length > 0) {
            setSelectedSizes(defaultCodes);
          }
        }

        if (heightRes.success && heightRes.data && heightRes.data.length > 0) {
          const activeH = heightRes.data.filter((h) => h.isActive);
          setAvailableHeights(activeH);
          const defaultHeight = activeH.find((h) => h.code === "164-170")?.code || activeH[0]?.code;
          if (defaultHeight) {
            setSelectedHeights([defaultHeight]);
          }
        }

        if (formatRes.success && formatRes.data && formatRes.data.length > 0) {
          const activeF = formatRes.data.filter((f) => f.isActive);
          setAvailableFormats(activeF);
          const defaultFormats = activeF
            .filter((f) => ["A4", "PLOTTER_900"].includes(f.code))
            .map((f) => f.code);
          if (defaultFormats.length > 0) {
            setSelectedFormats(defaultFormats);
          } else if (activeF.length > 0) {
            setSelectedFormats([activeF[0].code]);
          }
        }
      } catch (err: any) {
        console.warn("Ошибка загрузки справочников:", err);
      } finally {
        setIsLoadingRefs(false);
      }
    };
    fetchReferences();
  }, []);

  // Transliteration helper for slug
  const transliterate = (str: string) => {
    const ru: Record<string, string> = {
      а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh",
      з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o",
      п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts",
      ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
    };
    return str
      .toLowerCase()
      .split("")
      .map((char) => ru[char] || char)
      .join("")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slug || slug === transliterate(title)) {
      setSlug(transliterate(val));
    }
  };

  const handlePhotoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    setPhotoUploadError(null);
    setIsUploadingPhoto(true);

    const uploadedBatch: DraftProductImage[] = [];
    const errors: string[] = [];

    try {
      for (const file of files) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          errors.push(`${file.name}: разрешены только JPG, PNG или WebP`);
          continue;
        }
        if (file.size > 10 * 1024 * 1024) {
          errors.push(`${file.name}: размер превышает 10 МБ`);
          continue;
        }

        try {
          const base64 = await readFileAsDataUrl(file);
          const res = await api.post<{ success: boolean; data: { publicUrl: string } }>(
            "/api/v1/admin/storage/upload-image",
            {
              fileBase64: base64,
              fileName: file.name,
              contentType: file.type,
              isCover: false,
            }
          );

          const urlCheck = validateClientImageUrl(res?.data?.publicUrl || "");
          if (!res.success || !urlCheck.valid || !urlCheck.normalizedUrl) {
            errors.push(
              `${file.name}: ${urlCheck.reason || "сервер вернул некорректный URL изображения"}`
            );
            continue;
          }

          uploadedBatch.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            url: urlCheck.normalizedUrl,
            isCover: false,
            fileName: file.name,
          });
        } catch (err: any) {
          errors.push(`${file.name}: ${err?.message || "ошибка загрузки фото в хранилище"}`);
        }
      }

      if (uploadedBatch.length > 0) {
        setProductImages((prev) => {
          const existingUrls = new Set(prev.map((i) => i.url));
          const uniqueNew = uploadedBatch.filter((i) => !existingUrls.has(i.url));
          const merged = [...prev, ...uniqueNew];
          if (merged.length > 0 && !merged.some((i) => i.isCover)) {
            merged[0] = { ...merged[0], isCover: true };
          }
          return merged;
        });
      }

      if (errors.length > 0) {
        setPhotoUploadError(errors.join("; "));
      }
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleAddManualImageUrl = () => {
    setPhotoUploadError(null);
    const check = validateClientImageUrl(manualImageUrl);
    if (!check.valid || !check.normalizedUrl) {
      setPhotoUploadError(check.reason || "Некорректный URL изображения");
      return;
    }

    const validUrl = check.normalizedUrl;
    setProductImages((prev) => {
      if (prev.some((i) => i.url === validUrl)) {
        return prev;
      }
      return [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          url: validUrl,
          isCover: prev.length === 0,
        },
      ];
    });
    setManualImageUrl("");
  };

  const handleSetDraftCover = (imageId: string) => {
    setProductImages((prev) =>
      prev.map((img) => ({
        ...img,
        isCover: img.id === imageId,
      }))
    );
  };

  const handleRemoveDraftImage = (imageId: string) => {
    setProductImages((prev) => {
      const next = prev.filter((img) => img.id !== imageId);
      if (next.length > 0 && !next.some((i) => i.isCover)) {
        next[0] = { ...next[0], isCover: true };
      }
      return next;
    });
  };

  const toggleSize = (code: string) => {
    setSelectedSizes((prev) =>
      prev.includes(code) ? prev.filter((s) => s !== code) : [...prev, code]
    );
  };

  const toggleHeight = (h: string) => {
    setSelectedHeights((prev) =>
      prev.includes(h) ? prev.filter((x) => x !== h) : [...prev, h]
    );
  };

  const toggleFormat = (f: string) => {
    setSelectedFormats((prev) =>
      prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]
    );
  };

  // Pricing calculations
  const parsedBasePrice = parseFloat(basePrice) || 0;
  const parsedDiscountPrice = hasDiscount && discountPrice ? parseFloat(discountPrice) : null;
  const isDiscountValid =
    parsedDiscountPrice !== null &&
    parsedDiscountPrice > 0 &&
    parsedDiscountPrice < parsedBasePrice;
  const discountPercent = isDiscountValid
    ? Math.round(((parsedBasePrice - parsedDiscountPrice!) / parsedBasePrice) * 100)
    : 0;

  const getDiscountStatus = (): "PLANNED" | "ACTIVE" | "EXPIRED" | "NONE" => {
    if (!hasDiscount || !isDiscountValid) return "NONE";
    const now = new Date();
    const from = discountFrom ? new Date(discountFrom) : null;
    const until = discountUntil ? new Date(discountUntil) : null;
    if (from && now < from) return "PLANNED";
    if (until && now >= until) return "EXPIRED";
    return "ACTIVE";
  };
  const discountStatus = getDiscountStatus();
  const isDiscountActive = discountStatus === "ACTIVE";

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isUploadingPhoto) return;

    setError(null);
    setPhotoUploadError(null);
    setPartialCreatedProductId(null);

    if (!title.trim()) {
      setError("Укажите название выкройки");
      return;
    }
    if (!slug.trim()) {
      setError("Укажите артикул (slug)");
      return;
    }
    if (!categoryId) {
      setError("Выберите категорию");
      return;
    }
    if (parsedBasePrice <= 0) {
      setError("Укажите корректную базовую цену");
      return;
    }

    // Собираем и валидируем все фотографии ДО создания товара в БД
    const imagesToSave: DraftProductImage[] = [...productImages];
    if (manualImageUrl.trim()) {
      const manualCheck = validateClientImageUrl(manualImageUrl);
      if (!manualCheck.valid || !manualCheck.normalizedUrl) {
        setPhotoUploadError(manualCheck.reason || "Некорректный URL изображения");
        setError(manualCheck.reason || "Исправьте некорректную ссылку на фотографию");
        return;
      }
      if (!imagesToSave.some((img) => img.url === manualCheck.normalizedUrl)) {
        imagesToSave.push({
          id: "manual-inline",
          url: manualCheck.normalizedUrl,
          isCover: imagesToSave.length === 0,
        });
      }
    }

    if (imagesToSave.length === 0) {
      setError("Загрузите хотя бы одну фотографию изделия перед сохранением");
      return;
    }

    for (const img of imagesToSave) {
      const check = validateClientImageUrl(img.url);
      if (!check.valid) {
        setError(`Некорректная ссылка на фотографию: ${check.reason}`);
        return;
      }
    }

    if (!imagesToSave.some((img) => img.isCover)) {
      imagesToSave[0] = { ...imagesToSave[0], isCover: true };
    }

    // Обложка всегда первой в порядке displayOrder
    const orderedImages = [
      ...imagesToSave.filter((img) => img.isCover),
      ...imagesToSave.filter((img) => !img.isCover),
    ];

    if (hasDiscount) {
      if (!parsedDiscountPrice || parsedDiscountPrice <= 0) {
        setError("Укажите корректную цену со скидкой (больше 0)");
        return;
      }
      if (parsedDiscountPrice >= parsedBasePrice) {
        setError("Цена со скидкой должна быть меньше базовой цены");
        return;
      }
      if (discountFrom && discountUntil && new Date(discountFrom) > new Date(discountUntil)) {
        setError("Дата начала скидки не может быть позже даты окончания");
        return;
      }
    }

    setIsSubmitting(true);

    try {
      // Подготовка структурированного fabricDetails
      const structuredFabricDetails = {
        summary: fabricType.trim(),
        fabricType: fabricType.trim(),
        notions: notions.trim(),
        consumption: consumption.trim(),
        measurements: measurements.trim(),
      };

      const targetCategoryId = selectedSubcategoryId || selectedMainCategoryId || categoryId;
      if (!targetCategoryId) {
        setError("Пожалуйста, выберите категорию для выкройки");
        setIsSubmitting(false);
        return;
      }

      const payload: any = {
        title: title.trim(),
        slug: slug.trim().toLowerCase(),
        categoryId: targetCategoryId,
        basePrice: parsedBasePrice,
        bundlePrice: hasBundleOption && bundlePrice ? parseFloat(bundlePrice) || null : null,
        hasBundleOption,
        discountPrice: hasDiscount && isDiscountValid ? parsedDiscountPrice : null,
        discountFrom: hasDiscount && isDiscountValid && discountFrom ? new Date(discountFrom).toISOString() : null,
        discountUntil: hasDiscount && isDiscountValid && discountUntil ? new Date(discountUntil).toISOString() : null,
        isNew,
        isBestseller,
        isPopular,
        technicalDrawingUrl: technicalDrawingUrl.trim() || null,
        videoUrl: videoUrl.trim() || null,
        difficultyLevel,
        shortDescription: shortDescription.trim() || undefined,
        description: description.trim() || title.trim(),
        fabricDetails: structuredFabricDetails,
        isActive,
      };

      // 1. Создание выкройки
      const createRes = await api.post<{ success: boolean; data: any }>(
        "/api/v1/admin/products",
        payload
      );

      const createdProduct = createRes.data;
      if (!createdProduct?.id) {
        throw new Error("Сервер не вернул идентификатор созданной выкройки");
      }

      // 2. Обязательное сохранение всех фотографий и обложки (без пустого catch)
      try {
        for (let idx = 0; idx < orderedImages.length; idx++) {
          const img = orderedImages[idx];
          await api.post(`/api/v1/admin/products/${createdProduct.id}/images`, {
            imageUrl: img.url,
            altText: title.trim(),
            displayOrder: idx,
            isCover: img.isCover,
          });
        }
      } catch (imgErr: any) {
        setPartialCreatedProductId(createdProduct.id);
        setError(
          `Выкройка создана, но не удалось прикрепить фотографию: ${
            imgErr?.message || "неизвестная ошибка"
          }. Откройте раздел «Файлы и фото» созданного товара, чтобы завершить загрузку.`
        );
        setIsSubmitting(false);
        return;
      }

      // 3. Пакетная генерация матрицы вариантов
      if (
        generateVariants &&
        selectedSizes.length > 0 &&
        selectedHeights.length > 0 &&
        selectedFormats.length > 0
      ) {
        try {
          await api.post(
            `/api/v1/admin/products/${createdProduct.id}/variants/batch`,
            {
              sizes: selectedSizes,
              heights: selectedHeights,
              formats: selectedFormats,
            }
          );
        } catch (err: any) {
          console.warn("Ошибка генерации матрицы вариантов:", err);
        }
      }

      setSuccess(true);
      setTimeout(() => {
        router.push("/admin/products");
      }, 1200);
    } catch (err: any) {
      setError(err?.message || "Ошибка при сохранении выкройки");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-atelier-border pb-4">
        <div className="flex items-center space-x-3">
          <Link href="/admin/products">
            <Button variant="ghost" size="sm" className="min-h-[44px] px-3 sm:min-h-0 sm:h-8 sm:px-2 text-atelier-muted hover:text-brand-950">
              <ArrowLeft className="w-4 h-4 mr-1" />
              В каталог
            </Button>
          </Link>
          <div>
            <span className="text-[10px] uppercase tracking-[0.25em] text-brand-700 font-semibold">
              Создание модели
            </span>
            <h1 className="font-serif text-2xl font-bold text-brand-950">
              Новая выкройка в каталоге
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/products">
            <Button variant="outline" size="sm" disabled={isSubmitting} className="min-h-[44px] px-4 text-xs sm:h-9 sm:min-h-0 sm:px-3">
              Отмена
            </Button>
          </Link>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={isSubmitting || isUploadingPhoto || success}
            className="bg-brand-900 hover:bg-brand-950 text-white min-h-[44px] px-5 text-xs sm:h-9 sm:min-h-0 sm:px-4 font-medium"
          >
            <Save className="w-4 h-4 mr-1.5" />
            {isUploadingPhoto
              ? "Загрузка фото..."
              : isSubmitting
              ? "Сохранение..."
              : "Опубликовать выкройку"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-sm text-xs text-red-800 flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-sm text-xs text-emerald-800 flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Выкройка успешно создана и добавлена в каталог! Перенаправление...</span>
        </div>
      )}

      {/* Main Grid: Form (left) + Live Preview Card (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* LEFT COLUMN: FORM (2 cols on large screen) */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* БЛОК 1: ОСНОВНАЯ ИНФОРМАЦИЯ */}
            <div className="bg-white p-6 border border-atelier-border rounded-sm shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-atelier-border pb-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-brand-950 flex items-center space-x-2">
                  <Package className="w-4 h-4 text-brand-700" />
                  <span>1. Основные сведения</span>
                </h2>
                {/* Active switch */}
                <label className="inline-flex items-center space-x-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded text-brand-900 focus:ring-brand-900"
                  />
                  <span className={`font-semibold ${isActive ? "text-emerald-700" : "text-atelier-muted"}`}>
                    {isActive ? "✓ Опубликована на сайте" : "В черновиках"}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                    Название модели *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    placeholder="Платье миди «Айпери» с запахом"
                    className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                    Артикул / URL Slug *
                  </label>
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="plate-ayperi-midi"
                    className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm font-mono focus:outline-none focus:border-brand-900"
                  />
                </div>
              </div>

              {/* Двухуровневый выбор категории: Основная -> Подкатегория */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                    Основная категория *
                  </label>
                  <select
                    required
                    value={selectedMainCategoryId}
                    onChange={(e) => {
                      const newMainId = e.target.value;
                      setSelectedMainCategoryId(newMainId);
                      const children = subcategoriesByParent[newMainId] || [];
                      if (children.length > 0) {
                        setSelectedSubcategoryId(children[0].id);
                        setCategoryId(children[0].id);
                      } else {
                        setSelectedSubcategoryId("");
                        setCategoryId(newMainId);
                      }
                    }}
                    disabled={isLoadingRefs}
                    className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm bg-white focus:outline-none focus:border-brand-900"
                  >
                    {mainCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title || c.name || c.slug}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                    Подкатегория {availableSubcategories.length === 0 ? "(нет вложенных)" : "(рекомендуется)"}
                  </label>
                  <select
                    value={selectedSubcategoryId}
                    onChange={(e) => {
                      const newSubId = e.target.value;
                      setSelectedSubcategoryId(newSubId);
                      setCategoryId(newSubId || selectedMainCategoryId);
                    }}
                    disabled={isLoadingRefs || availableSubcategories.length === 0}
                    className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm bg-white focus:outline-none focus:border-brand-900 disabled:bg-gray-50 disabled:text-gray-400"
                  >
                    {availableSubcategories.length > 0 ? (
                      <>
                        <option value="">— Без подкатегории (привязать к основной) —</option>
                        {availableSubcategories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title || c.name || c.slug}
                          </option>
                        ))}
                      </>
                    ) : (
                      <option value="">— Без подкатегорий (выбрана основная) —</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Хлебные крошки выбранной категории и уровень сложности */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="text-[11px] text-atelier-muted bg-atelier-surface/50 px-3 py-2 rounded-sm border border-atelier-border/60 flex items-center space-x-1.5 truncate">
                  <span className="font-medium text-brand-950">Раздел:</span>
                  <span className="text-brand-800 font-semibold truncate">
                    {mainCategories.find((c) => c.id === selectedMainCategoryId)?.title || "Не выбрана"}
                  </span>
                  {selectedSubcategoryId && (
                    <>
                      <span>→</span>
                      <span className="text-brand-900 font-bold truncate">
                        {availableSubcategories.find((c) => c.id === selectedSubcategoryId)?.title ||
                          categories.find((c) => c.id === selectedSubcategoryId)?.title}
                      </span>
                    </>
                  )}
                  {!selectedSubcategoryId && selectedMainCategoryId && (
                    <span className="text-atelier-muted">(основная)</span>
                  )}
                </div>

                <div>
                  <div className="flex items-center space-x-2">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal whitespace-nowrap">
                      Сложность:
                    </label>
                    <select
                      value={difficultyLevel}
                      onChange={(e) => setDifficultyLevel(e.target.value as DifficultyLevel)}
                      className="w-full px-3 py-1.5 text-xs border border-atelier-border rounded-sm bg-white focus:outline-none focus:border-brand-900"
                    >
                      <option value="BEGINNER">Для начинающих (Beginner)</option>
                      <option value="EASY">Простой (Easy)</option>
                      <option value="MEDIUM">Средний (Medium)</option>
                      <option value="INTERMEDIATE">Уверенный (Intermediate)</option>
                      <option value="ADVANCED">Продвинутый (Advanced)</option>
                      <option value="EXPERT">Эксперт / Профи (Expert)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                  Краткое описание (для карточки в каталоге)
                </label>
                <input
                  type="text"
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="Элегантное приталенное платье с поясом и акцентными манжетами"
                  className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                  Полное описание и конструктивные прибавки
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Особенности кроя, рекомендуемые посадки, конструктивные припуски на швы и свободу облегания..."
                  className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900"
                />
              </div>
            </div>

            {/* БЛОК 2: ЦЕНОВАЯ ПОЛИТИКА И АКЦИИ */}
            <div className="bg-white p-6 border border-atelier-border rounded-sm shadow-sm space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-brand-950 border-b border-atelier-border pb-3 flex items-center space-x-2">
                <DollarSign className="w-4 h-4 text-brand-700" />
                <span>2. Ценообразование, комплекты и скидки</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Базовая цена */}
                <div className="p-4 bg-atelier-surface/50 border border-atelier-border rounded-sm space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal">
                    Базовая цена за 1 размер (KGS) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10"
                    required
                    value={basePrice}
                    onChange={(e) => setBasePrice(e.target.value)}
                    className="w-full px-3 py-2 text-base font-bold font-mono border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900 bg-white"
                  />
                  <p className="text-[11px] text-atelier-muted">
                    Стандартная розничная цена одного выбранного размера
                  </p>
                </div>

                {/* Комплект ALL */}
                <div className="p-4 bg-atelier-surface/50 border border-atelier-border rounded-sm space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal">
                      Цена комплекта ALL (KGS)
                    </label>
                    <label className="inline-flex items-center space-x-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasBundleOption}
                        onChange={(e) => setHasBundleOption(e.target.checked)}
                        className="rounded text-brand-900 focus:ring-brand-900"
                      />
                      <span className="text-[11px] font-medium text-brand-900">Включить ALL</span>
                    </label>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    disabled={!hasBundleOption}
                    value={bundlePrice}
                    onChange={(e) => setBundlePrice(e.target.value)}
                    className={`w-full px-3 py-2 text-base font-bold font-mono border rounded-sm focus:outline-none focus:border-brand-900 ${
                      hasBundleOption ? "bg-white border-atelier-border" : "bg-gray-100 text-gray-400"
                    }`}
                  />
                  <p className="text-[11px] text-atelier-muted">
                    {hasBundleOption
                      ? "Покупатель получает доступ ко всем размерам выбранного роста и формата"
                      : "Опция комплекта ALL отключена"}
                  </p>
                </div>
              </div>

              {/* Акционная цена и таймер скидки */}
              <div className="p-4 border border-dashed border-atelier-border rounded-sm space-y-3 bg-amber-50/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <Tag className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-brand-950">
                      Скидочная акция и маркетинг
                    </span>
                    {discountStatus === "ACTIVE" && (
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded-full">
                        ● Активна (-{discountPercent}%)
                      </span>
                    )}
                    {discountStatus === "PLANNED" && (
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-800 rounded-full">
                        🕒 Запланирована (-{discountPercent}%)
                      </span>
                    )}
                    {discountStatus === "EXPIRED" && (
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-gray-100 text-gray-700 rounded-full">
                        ✕ Завершена
                      </span>
                    )}
                    {discountStatus === "NONE" && (
                      <span className="px-2 py-0.5 text-[10px] font-medium bg-gray-100 text-gray-500 rounded-full">
                        Не установлена
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {hasDiscount && (
                      <button
                        type="button"
                        onClick={() => {
                          setHasDiscount(false);
                          setDiscountPrice("");
                          setDiscountFrom("");
                          setDiscountUntil("");
                        }}
                        className="min-h-[44px] inline-flex items-center px-2.5 py-1 text-xs text-rose-700 hover:text-rose-900 font-medium underline"
                      >
                        Отменить скидку
                      </button>
                    )}
                    <label className="inline-flex items-center min-h-[44px] space-x-2 text-xs cursor-pointer px-1">
                      <input
                        type="checkbox"
                        checked={hasDiscount}
                        onChange={(e) => setHasDiscount(e.target.checked)}
                        className="rounded text-amber-600 focus:ring-amber-600 w-4 h-4"
                      />
                      <span className="font-semibold text-amber-800 text-xs">
                        Включить акцию
                      </span>
                    </label>
                  </div>
                </div>

                {hasDiscount && (
                  <div className="space-y-3 pt-2 border-t border-amber-200/50">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                          Акционная цена (KGS) *
                        </label>
                        <input
                          type="number"
                          min="1"
                          step="10"
                          required={hasDiscount}
                          value={discountPrice}
                          onChange={(e) => setDiscountPrice(e.target.value)}
                          placeholder="Например: 350"
                          className="w-full px-3 py-2 text-xs font-mono font-bold border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900 bg-white"
                        />
                        {isDiscountValid && (
                          <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                            Скидка {discountPercent}% (экономия {parsedBasePrice - parsedDiscountPrice!} KGS)
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                          Дата и время начала
                        </label>
                        <input
                          type="datetime-local"
                          value={discountFrom}
                          onChange={(e) => setDiscountFrom(e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900 bg-white"
                        />
                        <p className="text-[10px] text-atelier-muted mt-1">
                          Оставьте пустым для старта сразу после сохранения
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                          Дата и время окончания
                        </label>
                        <input
                          type="datetime-local"
                          value={discountUntil}
                          onChange={(e) => setDiscountUntil(e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900 bg-white"
                        />
                        <p className="text-[10px] text-atelier-muted mt-1">
                          Оставьте пустым, если акция бессрочная
                        </p>
                      </div>
                    </div>

                    <div className="text-[11px] text-atelier-muted bg-amber-100/40 p-2.5 rounded-sm">
                      <span className="font-semibold text-amber-900">Приоритет цен: </span>
                      Скидка применяется к стандартным размерам. Индивидуальные цены вариантов (priceOverride) и комплект ALL имеют высший приоритет и не снижаются акцией на товар.
                    </div>
                  </div>
                )}
              </div>

              {/* Маркетинговые бейджи */}
              <div className="space-y-2 pt-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal">
                  Маркетинговые бейджи на витрине
                </label>
                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="inline-flex items-center space-x-2 bg-atelier-surface px-3 py-2 rounded-sm border border-atelier-border cursor-pointer hover:border-brand-900">
                    <input
                      type="checkbox"
                      checked={isNew}
                      onChange={(e) => setIsNew(e.target.checked)}
                      className="rounded text-brand-900 focus:ring-brand-900"
                    />
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    <span className="font-medium text-brand-950">Новинка (isNew)</span>
                  </label>

                  <label className="inline-flex items-center space-x-2 bg-atelier-surface px-3 py-2 rounded-sm border border-atelier-border cursor-pointer hover:border-brand-900">
                    <input
                      type="checkbox"
                      checked={isBestseller}
                      onChange={(e) => setIsBestseller(e.target.checked)}
                      className="rounded text-brand-900 focus:ring-brand-900"
                    />
                    <Flame className="w-3.5 h-3.5 text-amber-600" />
                    <span className="font-medium text-brand-950">Хит продаж (isBestseller)</span>
                  </label>

                  <label className="inline-flex items-center space-x-2 bg-atelier-surface px-3 py-2 rounded-sm border border-atelier-border cursor-pointer hover:border-brand-900">
                    <input
                      type="checkbox"
                      checked={isPopular}
                      onChange={(e) => setIsPopular(e.target.checked)}
                      className="rounded text-brand-900 focus:ring-brand-900"
                    />
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="font-medium text-brand-950">Популярное (isPopular)</span>
                  </label>
                </div>
              </div>
            </div>

            {/* БЛОК 3: ТКАНИ, МАТЕРИАЛЫ И МЕРКИ */}
            <div className="bg-white p-6 border border-atelier-border rounded-sm shadow-sm space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-brand-950 border-b border-atelier-border pb-3 flex items-center space-x-2">
                <Scissors className="w-4 h-4 text-brand-700" />
                <span>3. Рекомендуемые ткани, фурнитура и расход</span>
              </h2>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                    Рекомендуемые ткани
                  </label>
                  <input
                    type="text"
                    value={fabricType}
                    onChange={(e) => setFabricType(e.target.value)}
                    placeholder="Шелк, штапель, плательная вискоза, лен, хлопок"
                    className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                      Необходимая фурнитура
                    </label>
                    <input
                      type="text"
                      value={notions}
                      onChange={(e) => setNotions(e.target.value)}
                      placeholder="Потайная молния 50 см, пуговицы 4 шт, нитки"
                      className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                      Расход ткани по размерам
                    </label>
                    <input
                      type="text"
                      value={consumption}
                      onChange={(e) => setConsumption(e.target.value)}
                      placeholder="42–46: 1.8 м; 48–52: 2.1 м; 54–60: 2.5 м при ширине 140 см"
                      className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                    Параметры и мерки готового изделия
                  </label>
                  <input
                    type="text"
                    value={measurements}
                    onChange={(e) => setMeasurements(e.target.value)}
                    placeholder="Длина спинки: 118 см; Прибавка к обхвату груди: +4 см; Прибавка к талии: +2 см"
                    className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900"
                  />
                </div>
              </div>
            </div>

            {/* БЛОК 4: ФОТОГРАФИИ, ЧЕРТЁЖ И ВИДЕО */}
            <div className="bg-white p-6 border border-atelier-border rounded-sm shadow-sm space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-brand-950 border-b border-atelier-border pb-3 flex items-center space-x-2">
                <ImageIcon className="w-4 h-4 text-brand-700" />
                <span>4. Медиаматериалы (Фото, Технический рисунок, Видео)</span>
              </h2>

              {/* Фотографии изделия и выбор обложки */}
              <div className="space-y-3">
                <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal">
                  Фотографии изделия и обложка * (можно загрузить несколько)
                </label>

                {photoUploadError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-sm text-xs text-red-800 flex items-center space-x-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    <span>{photoUploadError}</span>
                  </div>
                )}

                {partialCreatedProductId && (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-sm text-xs text-amber-900 flex items-center justify-between gap-2">
                    <span>Товар создан без фото — перейдите в галерею для повторной загрузки.</span>
                    <Link
                      href={`/admin/products/${partialCreatedProductId}/files?tab=images`}
                      className="font-semibold underline text-brand-900 shrink-0"
                    >
                      Открыть фото товара →
                    </Link>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                  <div className="space-y-2">
                    <span className="text-[11px] text-atelier-muted block">
                      Способ 1: Загрузить одно или несколько фото с компьютера (JPG/PNG/WebP, до 10 МБ)
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoFileSelect}
                      disabled={isUploadingPhoto || isSubmitting}
                      className="text-xs text-atelier-charcoal file:mr-3 file:py-1.5 file:px-3 file:rounded-sm file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-900 hover:file:bg-brand-100 cursor-pointer"
                    />
                    {isUploadingPhoto && (
                      <p className="text-[11px] text-brand-700 animate-pulse">
                        Загрузка фотографий в облачное хранилище...
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <span className="text-[11px] text-atelier-muted block">
                      Способ 2: Добавить прямую HTTPS-ссылку на фото
                    </span>
                    <div className="flex items-center space-x-2">
                      <input
                        type="url"
                        value={manualImageUrl}
                        onChange={(e) => setManualImageUrl(e.target.value)}
                        placeholder="https://..."
                        disabled={isUploadingPhoto || isSubmitting}
                        className="flex-1 px-3 py-2 text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900 font-mono"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleAddManualImageUrl}
                        disabled={isUploadingPhoto || isSubmitting || !manualImageUrl.trim()}
                        className="text-xs shrink-0"
                      >
                        Добавить
                      </Button>
                    </div>
                  </div>
                </div>

                {productImages.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] text-atelier-muted">
                      Загружено фото: <strong>{productImages.length}</strong>. Нажмите «Сделать обложкой», чтобы выбрать главное фото карточки.
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {productImages.map((img) => (
                        <div
                          key={img.id}
                          className={`p-2 rounded-sm border bg-atelier-surface space-y-2 ${
                            img.isCover ? "border-brand-900 ring-1 ring-brand-900/20" : "border-atelier-border"
                          }`}
                        >
                          <div className="relative aspect-[3/4] rounded-sm overflow-hidden bg-white border border-atelier-border">
                            <img
                              src={img.url}
                              alt={img.fileName || "Фото выкройки"}
                              className="w-full h-full object-cover"
                            />
                            {img.isCover && (
                              <span className="absolute top-1.5 left-1.5 bg-brand-950 text-white text-[10px] font-semibold px-2 py-0.5 rounded-sm flex items-center space-x-1">
                                <Star className="w-3 h-3 fill-current" />
                                <span>Обложка</span>
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            {!img.isCover ? (
                              <button
                                type="button"
                                onClick={() => handleSetDraftCover(img.id)}
                                disabled={isSubmitting}
                                className="text-[11px] text-brand-800 hover:text-brand-950 font-medium underline"
                              >
                                Сделать обложкой
                              </button>
                            ) : (
                              <span className="text-[11px] text-green-700 font-medium flex items-center space-x-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Главная</span>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveDraftImage(img.id)}
                              disabled={isSubmitting}
                              className="p-1 text-red-600 hover:text-red-800"
                              title="Убрать фото"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Технический рисунок */}
              <div className="pt-3 border-t border-atelier-border space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal flex items-center space-x-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-brand-700" />
                  <span>Технический рисунок конструкции (URL)</span>
                </label>
                <input
                  type="url"
                  value={technicalDrawingUrl}
                  onChange={(e) => setTechnicalDrawingUrl(e.target.value)}
                  placeholder="https://.../technical-drawing.png"
                  className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900 font-mono"
                />
                {technicalDrawingUrl && (
                  <div className="p-2 bg-atelier-surface border border-atelier-border rounded-sm flex items-center space-x-3">
                    <img
                      src={technicalDrawingUrl}
                      alt="Технический рисунок"
                      className="w-16 h-16 object-contain bg-white border border-atelier-border rounded-sm"
                    />
                    <span className="text-[11px] text-brand-950 font-medium">
                      Предпросмотр технического рисунка
                    </span>
                  </div>
                )}
              </div>

              {/* Видео изделия */}
              <div className="pt-3 border-t border-atelier-border space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal flex items-center space-x-1.5">
                  <Video className="w-3.5 h-3.5 text-brand-700" />
                  <span>Видео готового изделия или видео-инструкция (URL)</span>
                </label>
                <input
                  type="url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://youtube.com/watch?v=... или https://rutube.ru/..."
                  className="w-full px-3 py-2 text-xs border border-atelier-border rounded-sm focus:outline-none focus:border-brand-900 font-mono"
                />
              </div>
            </div>

            {/* БЛОК 5: МАТРИЦА ВАРИАНТОВ */}
            <div className="bg-white p-6 border border-atelier-border rounded-sm shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-atelier-border pb-3">
                <div className="flex items-center space-x-2">
                  <Layers className="w-4 h-4 text-brand-700" />
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-brand-950">
                    5. Автоматическая генерация матрицы вариантов
                  </h2>
                </div>
                <label className="inline-flex items-center space-x-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generateVariants}
                    onChange={(e) => setGenerateVariants(e.target.checked)}
                    className="rounded text-brand-900 focus:ring-brand-900"
                  />
                  <span className="text-atelier-charcoal font-medium">
                    Сгенерировать матрицу
                  </span>
                </label>
              </div>

              {generateVariants && (
                <div className="space-y-4 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-atelier-charcoal mb-2">
                      Размеры (из справочника ателье):
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {availableSizes.length === 0 ? (
                        <span className="text-xs text-atelier-muted">Загрузка справочника...</span>
                      ) : (
                        availableSizes.map((sz) => {
                          const isSelected = selectedSizes.includes(sz.code);
                          return (
                            <button
                              type="button"
                              key={sz.id}
                              onClick={() => toggleSize(sz.code)}
                              className={`min-h-[44px] min-w-[44px] flex items-center justify-center px-3.5 py-2 sm:min-h-0 sm:py-1.5 text-xs rounded-sm border transition-colors ${
                                isSelected
                                  ? "bg-brand-950 text-white border-brand-950 font-bold shadow-sm"
                                  : "bg-white text-atelier-charcoal border-atelier-border hover:border-brand-900"
                              }`}
                            >
                              {sz.code}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-atelier-charcoal mb-2">
                      Ростовки (см):
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {availableHeights.length === 0 ? (
                        <span className="text-xs text-atelier-muted">Загрузка ростовок...</span>
                      ) : (
                        availableHeights.map((h) => {
                          const isSelected = selectedHeights.includes(h.code);
                          return (
                            <button
                              type="button"
                              key={h.id || h.code}
                              onClick={() => toggleHeight(h.code)}
                              className={`min-h-[44px] min-w-[44px] flex items-center justify-center px-3.5 py-2 sm:min-h-0 sm:py-1.5 text-xs rounded-sm border transition-colors ${
                                isSelected
                                  ? "bg-brand-950 text-white border-brand-950 font-bold shadow-sm"
                                  : "bg-white text-atelier-charcoal border-atelier-border hover:border-brand-900"
                              }`}
                            >
                              {h.label}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-atelier-charcoal mb-2">
                      Форматы PDF:
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {availableFormats.length === 0 ? (
                        <span className="text-xs text-atelier-muted">Загрузка форматов...</span>
                      ) : (
                        availableFormats.map((f) => {
                          const isSelected = selectedFormats.includes(f.code);
                          return (
                            <button
                              type="button"
                              key={f.id || f.code}
                              onClick={() => toggleFormat(f.code)}
                              className={`min-h-[44px] min-w-[44px] flex items-center justify-center px-3.5 py-2 sm:min-h-0 sm:py-1.5 text-xs rounded-sm border transition-colors ${
                                isSelected
                                  ? "bg-brand-950 text-white border-brand-950 font-bold shadow-sm"
                                  : "bg-white text-atelier-charcoal border-atelier-border hover:border-brand-900"
                              }`}
                            >
                              {f.label}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="p-3 bg-brand-50/70 border border-brand-100 rounded-sm text-xs text-brand-950 flex items-center justify-between">
                    <div>
                      Будет сгенерировано SKU вариантов:{" "}
                      <strong className="font-mono text-sm text-brand-900">
                        {selectedSizes.length * selectedHeights.length * selectedFormats.length}
                      </strong>
                    </div>
                    <span className="text-[11px] text-atelier-muted">
                      ({selectedSizes.length} разм. × {selectedHeights.length} рост. × {selectedFormats.length} форм.)
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Submit Bar */}
            <div className="flex items-center justify-between p-4 bg-white border border-atelier-border rounded-sm">
              <Link href="/admin/products">
                <Button variant="outline" type="button" disabled={isSubmitting} className="min-h-[44px] px-5 text-xs sm:h-9 sm:min-h-0">
                  Отмена
                </Button>
              </Link>
              <Button
                type="submit"
                disabled={isSubmitting || isUploadingPhoto || success}
                className="bg-brand-900 hover:bg-brand-950 text-white min-h-[44px] px-6 text-xs sm:h-9 sm:min-h-0 font-medium"
              >
                <Save className="w-4 h-4 mr-2" />
                {isUploadingPhoto
                  ? "Загрузка фото..."
                  : isSubmitting
                  ? "Сохранение..."
                  : "Создать и опубликовать"}
              </Button>
            </div>
          </form>
        </div>

        {/* RIGHT COLUMN: LIVE PREVIEW CARD (Sticky) */}
        <div className="lg:col-span-1 sticky top-6 space-y-4">
          <div className="bg-white border border-atelier-border rounded-sm shadow-sm overflow-hidden">
            <div className="p-3 bg-atelier-surface border-b border-atelier-border flex items-center justify-between">
              <span className="text-[10px] uppercase font-bold tracking-wider text-atelier-muted flex items-center space-x-1">
                <Eye className="w-3.5 h-3.5 text-brand-700" />
                <span>Живой предпросмотр на сайте</span>
              </span>
              <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${isActive ? "bg-emerald-100 text-emerald-800" : "bg-gray-200 text-gray-700"}`}>
                {isActive ? "Опубликована" : "Черновик"}
              </span>
            </div>

            {/* Visual Card simulation */}
            <div className="p-4 space-y-3">
              <div className="aspect-[3/4] bg-atelier-surface relative rounded-sm overflow-hidden border border-atelier-border">
                {coverImageUrl ? (
                  <img
                    src={coverImageUrl}
                    alt={title || "Предпросмотр"}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-atelier-muted">
                    <Package className="w-10 h-10 stroke-1 mb-1" />
                    <span className="text-[11px]">Фото отсутствует</span>
                  </div>
                )}

                {/* Badges in top-left */}
                <div className="absolute top-2 left-2 flex flex-col gap-1 items-start">
                  {isNew && (
                    <span className="bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-wider rounded-sm shadow-sm">
                      Новинка
                    </span>
                  )}
                  {isBestseller && (
                    <span className="bg-amber-600 text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-wider rounded-sm shadow-sm">
                      Хит
                    </span>
                  )}
                  {isPopular && (
                    <span className="bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-wider rounded-sm shadow-sm">
                      Популярно
                    </span>
                  )}
                  {isDiscountActive && (
                    <span className="bg-rose-600 text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-wider rounded-sm shadow-sm">
                      -{discountPercent}%
                    </span>
                  )}
                </div>

                {/* Technical Drawing Thumbnail */}
                {technicalDrawingUrl && (
                  <div className="absolute bottom-2 right-2 w-12 h-12 bg-white/90 backdrop-blur-sm p-1 rounded-sm border border-atelier-border shadow-sm">
                    <img
                      src={technicalDrawingUrl}
                      alt="Эскиз"
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}
              </div>

              <div>
                <span className="text-[10px] uppercase tracking-wider text-atelier-muted font-medium">
                  {categories.find((c) => c.id === categoryId)?.title || "Категория"}
                </span>
                <h3 className="font-serif font-bold text-base text-brand-950 leading-tight">
                  {title || "Название выкройки"}
                </h3>
                <p className="text-xs text-atelier-muted line-clamp-2 mt-1">
                  {shortDescription || description || "Краткое описание модели будет здесь"}
                </p>
              </div>

              {/* Price section in preview */}
              <div className="pt-2 border-t border-atelier-border flex items-baseline justify-between">
                <div>
                  <span className="text-[10px] uppercase text-atelier-muted block">Цена за размер:</span>
                  <div className="flex items-baseline space-x-2">
                    {isDiscountActive ? (
                      <>
                        <span className="font-serif text-lg font-bold text-rose-700">
                          {parsedDiscountPrice} KGS
                        </span>
                        <span className="text-xs text-atelier-muted line-through">
                          {parsedBasePrice} KGS
                        </span>
                      </>
                    ) : (
                      <span className="font-serif text-lg font-bold text-brand-950">
                        {parsedBasePrice} KGS
                      </span>
                    )}
                  </div>
                </div>

                {hasBundleOption && (
                  <div className="text-right">
                    <span className="text-[10px] uppercase text-atelier-muted block">Комплект ALL:</span>
                    <span className="font-serif text-sm font-bold text-brand-800 bg-brand-50 px-2 py-0.5 rounded-sm border border-brand-200">
                      {bundlePrice || "0"} KGS
                    </span>
                  </div>
                )}
              </div>

              {/* Sizes preview */}
              {generateVariants && selectedSizes.length > 0 && (
                <div className="pt-2 border-t border-atelier-border">
                  <span className="text-[10px] text-atelier-muted uppercase block mb-1">
                    Размеры в наличии ({selectedSizes.length}):
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {selectedSizes.map((s) => (
                      <span
                        key={s}
                        className="text-[10px] font-mono px-1.5 py-0.5 bg-atelier-surface border border-atelier-border rounded-sm"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}