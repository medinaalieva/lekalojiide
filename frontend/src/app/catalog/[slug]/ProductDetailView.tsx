"use client";

import React, { useEffect, useState, useMemo, useRef } from "react";
import Link from "next/link";
import { Product, ProductVariant } from "../../../types";
import { api } from "../../../lib/api";
import { useCart } from "../../../lib/cart-context";
import { useAuth } from "../../../lib/auth-context";
import { Button } from "../../../components/ui/Button";
import { DifficultyBadge } from "../../../components/ui/Badge";
import { ProductCard } from "../../../components/catalog/ProductCard";
import GarmentModelViewer from "../../../components/catalog/GarmentModelViewer";
import CadAnnotationOverlay from "../../../components/catalog/CadAnnotationOverlay";
import {
  Scissors,
  Check,
  ShoppingBag,
  FileText,
  AlertCircle,
  Sparkles,
  Layers,
  ChevronRight,
  ChevronLeft,
  ZoomIn,
  ZoomOut,
  X,
  Clock,
  Ruler,
  HelpCircle,
  Video,
  Eye,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Info,
  Box,
  RotateCcw,
} from "lucide-react";

// Helper utilities for variant properties
const getSizeCode = (v: any) =>
  typeof v?.size === "object" ? v.size?.code || v.size?.label : v?.size || "";
const getSizeLabel = (v: any) =>
  typeof v?.size === "object" ? v.size?.label || v.size?.code : v?.size || "";
const getHeightCode = (v: any) =>
  typeof v?.height === "object" ? v.height?.code || v.height?.label : v?.height || "";
const getHeightLabel = (v: any) =>
  typeof v?.height === "object" ? v.height?.label || v.height?.code : v?.height || "";
const getFormatCode = (v: any) =>
  typeof v?.format === "object" ? v.format?.code || v.format?.label : v?.format || "";
const getFormatLabel = (v: any) =>
  typeof v?.format === "object" ? v.format?.label || v.format?.code : v?.format || "";
const getVariantId = (v: any) => v?.variantId || v?.id || "";
const getVariantPrice = (v: any) => v?.price ?? v?.priceKgs ?? 0;

// Clean height display to prevent duplicate "см см" bug
const cleanHeightStr = (str: string) => {
  if (!str) return "";
  return str.replace(/\s*см\s*$/i, "").trim() + " см";
};

// Clean format display names
const cleanFormatStr = (fmt: string) => {
  if (!fmt) return "";
  if (fmt === "A4") return "А4 (домашний принтер)";
  if (fmt === "PLOTTER_900") return "Плоттер 900 мм";
  if (fmt === "PLOTTER_600") return "Плоттер 600 мм";
  if (fmt === "LETTER") return "US Letter";
  return fmt;
};

// Russian date formatter for discount expiry
function formatDiscountDate(isoStr?: string | null): string {
  if (!isoStr) return "";
  try {
    const d = new Date(isoStr);
    return d.toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

// YouTube embed URL helper
function getYouTubeEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
  if (match && match[1]) {
    return `https://www.youtube.com/embed/${match[1]}`;
  }
  return null;
}

interface ToastMessage {
  type: "success" | "conflict" | "error";
  text: string;
  actionUrl?: string;
  actionLabel?: string;
}

interface ProductDetailViewProps {
  slug: string;
  initialProduct?: Product | null;
  initialError?: string | null;
}

// Helpers for extracting initial cover image and variants synchronously
const extractCoverImage = (prod?: Product | null): string => {
  if (!prod) return "";
  const foundCover = prod.images?.find(
    (img: any) => typeof img === "object" && img?.isCover
  );
  const foundCoverUrl = typeof foundCover === "object" ? (foundCover as any).imageUrl : null;
  if (foundCoverUrl) return foundCoverUrl;
  if (prod.coverImage) return prod.coverImage;
  if (prod.images && prod.images.length > 0) {
    const firstImg = prod.images[0];
    return typeof firstImg === "string" ? firstImg : (firstImg as any)?.imageUrl || "";
  }
  return "";
};

const extractInitialVariants = (prod?: Product | null) => {
  if (!prod?.variants || prod.variants.length === 0) {
    return { size: "", height: "", format: "" };
  }
  const nonBundleVariants = prod.variants.filter(
    (v: any) => v.size?.code !== "ALL" && !v.isBundle
  );
  const first = nonBundleVariants.length > 0 ? nonBundleVariants[0] : prod.variants[0];
  return {
    size: getSizeCode(first) || getSizeLabel(first),
    height: getHeightCode(first) || getHeightLabel(first),
    format: getFormatCode(first) || getFormatLabel(first),
  };
};

export default function ProductDetailView({
  slug,
  initialProduct = null,
  initialError = null,
}: ProductDetailViewProps) {
  const { user } = useAuth();
  const { addItem, isLoading: cartLoading } = useCart();

  const [product, setProduct] = useState<Product | null>(initialProduct);
  const [loading, setLoading] = useState<boolean>(!initialProduct && !initialError);
  const [error, setError] = useState<string | null>(initialError);

  // Gallery state
  const [selectedImage, setSelectedImage] = useState<string>(() =>
    extractCoverImage(initialProduct)
  );
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  // Dedicated CAD Lightbox state
  const [cadLightboxOpen, setCadLightboxOpen] = useState(false);
  const [activeDrawingIndex, setActiveDrawingIndex] = useState(0);
  const [cadZoomLevel, setCadZoomLevel] = useState(1);
  const [cadPan, setCadPan] = useState({ x: 0, y: 0 });
  const [isDraggingCad, setIsDraggingCad] = useState(false);
  const [showCadAnnotations, setShowCadAnnotations] = useState(true);
  const cadDragStartRef = useRef({ x: 0, y: 0 });

  // Purchase Mode: "single" | "bundle"
  const [purchaseMode, setPurchaseMode] = useState<"single" | "bundle">("single");

  // Variant selection state
  const initialVars = useMemo(
    () => extractInitialVariants(initialProduct),
    [initialProduct]
  );
  const [selectedSize, setSelectedSize] = useState<string>(initialVars.size);
  const [selectedHeight, setSelectedHeight] = useState<string>(initialVars.height);
  const [selectedFormat, setSelectedFormat] = useState<string>(initialVars.format);

  // UI Modals & Popovers
  const [authPromptOpen, setAuthPromptOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Similar products
  const [similarProducts, setSimilarProducts] = useState<Product[]>([]);

  // Mobile Sticky Buy Bar trigger
  const buyButtonRef = useRef<HTMLDivElement>(null);
  const [showStickyBar, setShowStickyBar] = useState(false);

  // Active accordion/tab
  const [activeTab, setActiveTab] = useState<"description" | "fabric" | "measurements" | "drawing" | "video" | "3d">("description");

  // Technical drawings list normalized
  const technicalDrawingsList = useMemo(() => {
    if (product?.technicalDrawings && product.technicalDrawings.length > 0) {
      return product.technicalDrawings;
    }
    if (product?.technicalDrawingUrl) {
      return [
        {
          id: "default",
          imageUrl: product.technicalDrawingUrl,
          title: "Технический CAD-чертеж",
          viewType: "FRONT",
          description: "Конструктивный CAD-чертеж изделия: модельные линии, рельефы, вытачки и припуски.",
          displayOrder: 0,
        },
      ];
    }
    return [];
  }, [product]);

  const currentDrawing = technicalDrawingsList[activeDrawingIndex] || technicalDrawingsList[0];
  const has3DModel = Boolean(product?.models3d && product.models3d.length > 0);

  // Helper function to fetch similar products independently (does not block initial view)
  const fetchSimilar = async (categorySlug: string, currentProductId: string) => {
    try {
      const simRes = await api.get<{ success: boolean; data: Product[] }>(
        `/api/v1/catalog/products?categorySlug=${categorySlug}&limit=5`
      );
      if (simRes.success && simRes.data) {
        setSimilarProducts(
          simRes.data.filter((p) => p.id !== currentProductId).slice(0, 4)
        );
      }
    } catch {
      // Non-critical, ignore
    }
  };

  // Synchronize or load product data
  useEffect(() => {
    // 1. If initialProduct is provided and matches current slug, DO NOT re-fetch!
    if (initialProduct && initialProduct.slug === slug) {
      if (initialProduct.category?.slug && similarProducts.length === 0) {
        fetchSimilar(initialProduct.category.slug, initialProduct.id);
      }
      return;
    }

    // 2. If initialError was provided by Server Component, do not perform duplicate client fetch
    if (initialError) {
      return;
    }

    // 3. Fallback: Client-side fetch when rendered without initialProduct
    async function loadProduct() {
      if (!slug) return;
      setLoading(true);
      setError(null);
      try {
        const res = await api.get<{ success: boolean; data: Product }>(
          `/api/v1/catalog/products/${slug}`
        );
        if (res.success && res.data) {
          const prodData = res.data;
          setProduct(prodData);

          const coverImg = extractCoverImage(prodData);
          if (coverImg) setSelectedImage(coverImg);

          const vars = extractInitialVariants(prodData);
          setSelectedSize(vars.size);
          setSelectedHeight(vars.height);
          setSelectedFormat(vars.format);

          if (prodData.category?.slug) {
            fetchSimilar(prodData.category.slug, prodData.id);
          }
        } else {
          setError("Выкройка не найдена");
        }
      } catch (err: any) {
        setError(err.message || "Ошибка загрузки карточки выкройки");
      } finally {
        setLoading(false);
      }
    }

    loadProduct();
  }, [slug, initialProduct, initialError]);

  // Track scroll position for Mobile Sticky Buy Bar
  useEffect(() => {
    const handleScroll = () => {
      if (!buyButtonRef.current) return;
      const rect = buyButtonRef.current.getBoundingClientRect();
      // Show sticky bar when the main button scrolls above the viewport
      setShowStickyBar(rect.bottom < 0);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Prevent background scroll when any modal is open (CAD Lightbox, Gallery Lightbox, Size Guide)
  useEffect(() => {
    const isAnyModalOpen = cadLightboxOpen || lightboxOpen || sizeGuideOpen;
    if (isAnyModalOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [cadLightboxOpen, lightboxOpen, sizeGuideOpen]);

  // Keyboard navigation & Escape for CAD Lightbox
  useEffect(() => {
    if (!cadLightboxOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCadLightboxOpen(false);
        setCadZoomLevel(1);
        setCadPan({ x: 0, y: 0 });
      } else if (e.key === "ArrowLeft") {
        setActiveDrawingIndex((prev) => (prev > 0 ? prev - 1 : Math.max(0, technicalDrawingsList.length - 1)));
      } else if (e.key === "ArrowRight") {
        setActiveDrawingIndex((prev) => (prev < technicalDrawingsList.length - 1 ? prev + 1 : 0));
      } else if (e.key === "+" || e.key === "=") {
        setCadZoomLevel((prev) => Math.min(3, +(prev + 0.25).toFixed(2)));
      } else if (e.key === "-") {
        setCadZoomLevel((prev) => {
          const next = Math.max(0.75, +(prev - 0.25).toFixed(2));
          if (next <= 1) setCadPan({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === "0") {
        setCadZoomLevel(1);
        setCadPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cadLightboxOpen, technicalDrawingsList.length]);

  const handleCadMouseDown = (e: React.MouseEvent) => {
    if (cadZoomLevel <= 1) return;
    setIsDraggingCad(true);
    cadDragStartRef.current = {
      x: e.clientX - cadPan.x,
      y: e.clientY - cadPan.y,
    };
  };

  const handleCadMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingCad || cadZoomLevel <= 1) return;
    setCadPan({
      x: e.clientX - cadDragStartRef.current.x,
      y: e.clientY - cadDragStartRef.current.y,
    });
  };

  const handleCadMouseUp = () => {
    setIsDraggingCad(false);
  };

  // Escape key dismissal for Size Guide modal
  useEffect(() => {
    if (!sizeGuideOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSizeGuideOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sizeGuideOpen]);

  // Keyboard navigation for Lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
      if (e.key === "ArrowLeft") handlePrevImage();
      if (e.key === "ArrowRight") handleNextImage();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, lightboxIndex]);

  // Helper getters
  const getSizeStr = (v: any) =>
    typeof v?.size === "object" ? v.size?.code || v.size?.label : v?.size || "";
  const getHeightStr = (v: any) =>
    typeof v?.height === "object" ? v.height?.code || v.height?.label : v?.height || "";
  const getFormatStr = (v: any) =>
    typeof v?.format === "object" ? v.format?.code || v.format?.label : v?.format || "";

  // All extracted images for gallery and lightbox
  const allImages = useMemo(() => {
    if (!product) return [];
    const list: string[] = [];
    const coverUrl = extractCoverImage(product);
    if (coverUrl && !list.includes(coverUrl)) {
      list.push(coverUrl);
    }
    if (product.images) {
      for (const img of product.images) {
        const url = typeof img === "string" ? img : img?.imageUrl;
        if (url && !list.includes(url)) {
          list.push(url);
        }
      }
    }
    if (product.technicalDrawingUrl && !list.includes(product.technicalDrawingUrl)) {
      list.push(product.technicalDrawingUrl);
    }
    return list;
  }, [product]);

  // ALL Bundle availability check
  const bundleVariantList = useMemo(() => {
    if (!product?.variants) return [];
    return product.variants.filter((v: any) => v.size?.code === "ALL" || v.isBundle);
  }, [product]);

  const hasBundleOption = useMemo(() => {
    return Boolean(
      product?.hasBundleOption &&
        (Number(product?.bundlePrice) > 0 || bundleVariantList.length > 0)
    );
  }, [product, bundleVariantList]);

  const isProductLevelFullBundle = useMemo(() => {
    return Boolean(
      purchaseMode === "bundle" &&
        product?.hasBundleOption &&
        Number(product?.bundlePrice) > 0 &&
        bundleVariantList.length === 0
    );
  }, [purchaseMode, product, bundleVariantList]);

  // Single-size variants (excluding ALL)
  const singleVariants = useMemo(() => {
    if (!product?.variants) return [];
    return product.variants.filter((v: any) => v.size?.code !== "ALL" && !v.isBundle);
  }, [product]);

  // Available sizes for single mode
  const availableSizes = useMemo(() => {
    const list = singleVariants.map((v) => ({
      code: getSizeCode(v),
      label: getSizeLabel(v),
    }));
    const unique = new Map<string, string>();
    for (const s of list) {
      if (s.code && !unique.has(s.code)) {
        unique.set(s.code, s.label);
      }
    }
    return Array.from(unique.entries()).map(([code, label]) => ({ code, label }));
  }, [singleVariants]);

  // Available heights for current selection
  const availableHeights = useMemo(() => {
    if (!product?.variants) return [];
    const targetVariants = purchaseMode === "bundle" ? bundleVariantList : singleVariants;
    const heights = targetVariants
      .filter((v) => purchaseMode === "bundle" || !selectedSize || getSizeCode(v) === selectedSize)
      .map((v) => ({
        code: getHeightCode(v) || getHeightStr(v),
        label: cleanHeightStr(getHeightLabel(v) || getHeightStr(v)),
      }));

    const unique = new Map<string, string>();
    for (const h of heights) {
      if (h.code && !unique.has(h.code)) {
        unique.set(h.code, h.label);
      }
    }
    return Array.from(unique.entries()).map(([code, label]) => ({ code, label }));
  }, [product, purchaseMode, bundleVariantList, singleVariants, selectedSize]);

  // Available formats for current selection
  const availableFormats = useMemo(() => {
    if (!product?.variants) return [];
    const targetVariants = purchaseMode === "bundle" ? bundleVariantList : singleVariants;
    const formats = targetVariants
      .filter(
        (v) =>
          (purchaseMode === "bundle" || !selectedSize || getSizeCode(v) === selectedSize) &&
          (!selectedHeight || (getHeightCode(v) || getHeightStr(v)) === selectedHeight)
      )
      .map((v) => ({
        code: getFormatCode(v) || getFormatStr(v),
        label: cleanFormatStr(getFormatCode(v) || getFormatStr(v)),
      }));

    const unique = new Map<string, string>();
    for (const f of formats) {
      if (f.code && !unique.has(f.code)) {
        unique.set(f.code, f.label);
      }
    }
    return Array.from(unique.entries()).map(([code, label]) => ({ code, label }));
  }, [product, purchaseMode, bundleVariantList, singleVariants, selectedSize, selectedHeight]);

  // Synchronize height and format if selections become unavailable
  useEffect(() => {
    if (availableHeights.length > 0) {
      const currentExists = availableHeights.some((h) => h.code === selectedHeight);
      if (!selectedHeight || !currentExists) {
        setSelectedHeight(availableHeights[0].code);
      }
    }
  }, [availableHeights, selectedHeight]);

  useEffect(() => {
    if (availableFormats.length > 0) {
      const currentExists = availableFormats.some((f) => f.code === selectedFormat);
      if (!selectedFormat || !currentExists) {
        setSelectedFormat(availableFormats[0].code);
      }
    }
  }, [availableFormats, selectedFormat]);

  // Find exact matching active variant
  const activeVariant: any | undefined = useMemo(() => {
    if (!product?.variants) return undefined;

    if (purchaseMode === "bundle") {
      // Find bundle variant matching selected height and format
      const match = bundleVariantList.find(
        (v) =>
          (!selectedHeight || (getHeightCode(v) || getHeightStr(v)) === selectedHeight) &&
          (!selectedFormat || (getFormatCode(v) || getFormatStr(v)) === selectedFormat)
      );
      if (match) return match;
      return bundleVariantList[0];
    } else {
      // Find single variant matching size, height, and format
      return singleVariants.find(
        (v) =>
          getSizeCode(v) === selectedSize &&
          (!selectedHeight || (getHeightCode(v) || getHeightStr(v)) === selectedHeight) &&
          (!selectedFormat || (getFormatCode(v) || getFormatStr(v)) === selectedFormat)
      );
    }
  }, [product, purchaseMode, bundleVariantList, singleVariants, selectedSize, selectedHeight, selectedFormat]);

  // Bundle economy calculation
  const bundleSavings = useMemo(() => {
    if (!product?.bundlePrice) return null;
    // Base single-size price on a corresponding single variant (not the bundle variant)
    const sampleSingle =
      singleVariants.find(
        (v) =>
          (!selectedHeight || (getHeightCode(v) || getHeightStr(v)) === selectedHeight) &&
          (!selectedFormat || (getFormatCode(v) || getFormatStr(v)) === selectedFormat)
      ) || singleVariants[0];

    const singlePrice = sampleSingle
      ? getVariantPrice(sampleSingle)
      : (product.currentPrice || product.basePrice || 0);
    const totalSizesCount = availableSizes.length || 4;
    const totalIndividualCost = singlePrice * totalSizesCount;
    const savings = totalIndividualCost - product.bundlePrice;
    const percent = totalIndividualCost > 0 ? Math.round((savings / totalIndividualCost) * 100) : 0;

    if (savings > 0) {
      return { amount: savings, percent };
    }
    return null;
  }, [product, singleVariants, availableSizes, selectedHeight, selectedFormat]);

  // Lightbox navigation
  const openLightbox = (index: number) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
  };

  const handlePrevImage = () => {
    if (allImages.length <= 1) return;
    setLightboxIndex((prev) => (prev > 0 ? prev - 1 : allImages.length - 1));
  };

  const handleNextImage = () => {
    if (allImages.length <= 1) return;
    setLightboxIndex((prev) => (prev < allImages.length - 1 ? prev + 1 : 0));
  };

  // Toast trigger
  const showToast = (msg: ToastMessage) => {
    setToast(msg);
    setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 5000);
  };

  // Add to Cart handler
  const handleAddToCart = async () => {
    // Full-product Bundle ALL (no synthetic ProductVariant)
    if (isProductLevelFullBundle && product) {
      const bAvail = product.bundleAvailability;
      if (bAvail && bAvail.isAvailable === false) {
        showToast({
          type: "error",
          text:
            bAvail.message ||
            "Комплект ALL пока готовится конструктором и недоступен для заказа.",
        });
        return;
      }

      try {
        const bPrice = Number(product.bundlePrice ?? 0);
        await addItem(null, {
          productId: product.id,
          title: product.title,
          slug: product.slug,
          coverImage: selectedImage || product.coverImage,
          sku: `${product.slug.toUpperCase()}-ALL`,
          size: `Все размеры (${availableSizes.map((s) => s.code).join(", ")})`,
          height: `Все ростовки (${availableHeights.map((h) => h.code).join(", ")} см)`,
          format: "A4 + Плоттер 900 мм",
          price: bPrice,
          originalPrice: bPrice,
          isDiscountActive: false,
          isBundle: true,
          isFullBundle: true,
          bundleVariantsCount: bAvail?.totalVariantsCount ?? singleVariants.length,
          bundleLabel: "Комплект ALL — все размеры и ростовки",
        });

        showToast({
          type: "success",
          text: "Комплект ALL (все размеры и ростовки) успешно добавлен в корзину!",
          actionUrl: "/cart",
          actionLabel: "В корзину →",
        });
      } catch (err: any) {
        if (
          err.message?.includes("VARIANT_ALREADY_IN_CART") ||
          err.code === "VARIANT_ALREADY_IN_CART" ||
          err.status === 409
        ) {
          showToast({
            type: "conflict",
            text: "Комплект ALL для этой выкройки уже добавлен в вашу корзину.",
            actionUrl: "/cart",
            actionLabel: "Оформить заказ →",
          });
        } else {
          showToast({
            type: "error",
            text: err.message || "Не удалось добавить комплект в корзину.",
          });
        }
      }
      return;
    }

    const varId = getVariantId(activeVariant);
    if (!varId) {
      showToast({
        type: "error",
        text: "Пожалуйста, выберите доступный размер и формат выкройки.",
      });
      return;
    }

    if (activeVariant && activeVariant.isAvailable === false) {
      showToast({
        type: "error",
        text: (activeVariant as any).unavailableMessage || "Выкройка пока готовится конструктором и недоступна для заказа.",
      });
      return;
    }

    try {
      const price = activeVariant
        ? getVariantPrice(activeVariant)
        : (product?.currentPrice || product?.basePrice || 0);
      const isBundle = purchaseMode === "bundle" || activeVariant?.size?.code === "ALL";

      await addItem(varId, {
        productId: product?.id,
        title: product?.title,
        slug: product?.slug,
        coverImage: selectedImage || product?.coverImage,
        sku: activeVariant?.sku,
        size: isBundle ? "ALL" : getSizeLabel(activeVariant),
        height: cleanHeightStr(getHeightLabel(activeVariant) || getHeightStr(activeVariant)),
        format: cleanFormatStr(getFormatCode(activeVariant) || getFormatStr(activeVariant)),
        price,
        originalPrice: activeVariant?.originalPrice,
        isDiscountActive: activeVariant?.isDiscountActive,
        isBundle,
      });

      showToast({
        type: "success",
        text: purchaseMode === "bundle"
          ? "Комплект ALL (все размеры) успешно добавлен в корзину!"
          : "Выкройка успешно добавлена в корзину!",
        actionUrl: "/cart",
        actionLabel: "В корзину →",
      });
    } catch (err: any) {
      if (
        err.message?.includes("VARIANT_ALREADY_IN_CART") ||
        err.code === "VARIANT_ALREADY_IN_CART" ||
        err.status === 409
      ) {
        showToast({
          type: "conflict",
          text: "Этот вариант выкройки уже добавлен в вашу корзину.",
          actionUrl: "/cart",
          actionLabel: "Оформить заказ →",
        });
      } else {
        showToast({
          type: "error",
          text: err.message || "Не удалось добавить товар в корзину. Попробуйте еще раз.",
        });
      }
    }
  };

  // Fabric details extraction
  const fabricData = useMemo(() => {
    const raw = product?.fabricDetails || {};
    return {
      recommendation: raw.recommendation || raw.fabricType || raw.summary || product?.fabricRequirements || null,
      consumption: raw.consumption || null,
      notions: raw.notions || null,
      measurements: raw.measurements || product?.measurementsInfo || null,
    };
  }, [product]);

  const hasFabricInfo = Boolean(
    fabricData.recommendation || fabricData.consumption || fabricData.notions || fabricData.measurements
  );

  const videoEmbedUrl = useMemo(() => getYouTubeEmbedUrl(product?.videoUrl), [product?.videoUrl]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 aspect-[3/4] bg-atelier-subtle animate-pulse rounded-sm" />
          <div className="lg:col-span-5 space-y-6">
            <div className="h-6 w-32 bg-atelier-subtle animate-pulse" />
            <div className="h-10 w-3/4 bg-atelier-subtle animate-pulse" />
            <div className="h-12 w-1/2 bg-atelier-subtle animate-pulse" />
            <div className="h-36 w-full bg-atelier-subtle animate-pulse" />
            <div className="h-12 w-full bg-atelier-subtle animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
        <AlertTriangle className="w-12 h-12 text-amber-600 mx-auto mb-4" />
        <h2 className="text-xl font-serif font-bold text-brand-950">
          Временная ошибка сервера
        </h2>
        <p className="text-sm text-atelier-muted mt-2 max-w-md mx-auto">
          {error}
        </p>
        <p className="text-xs text-atelier-muted mt-1">
          Сервис каталога временно недоступен. Пожалуйста, обновите страницу или повторите попытку позже.
        </p>
        <div className="mt-6 flex items-center justify-center gap-4">
          <Button
            variant="primary"
            onClick={() => window.location.reload()}
          >
            Обновить страницу
          </Button>
          <Link href="/catalog">
            <Button variant="outline">Вернуться в каталог</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-4" />
        <h2 className="text-xl font-serif font-bold text-brand-950">
          Выкройка не найдена
        </h2>
        <p className="text-xs text-atelier-muted mt-2 max-w-sm mx-auto">
          Возможно, модель была снята с публикации или ссылка устарела.
        </p>
        <Link href="/catalog" className="inline-block mt-6">
          <Button variant="outline">Вернуться в каталог</Button>
        </Link>
      </div>
    );
  }

  // Active price calculations
  const currentDisplayPrice = activeVariant
    ? getVariantPrice(activeVariant)
    : purchaseMode === "bundle" && product.bundlePrice
    ? Number(product.bundlePrice)
    : (product.currentPrice ?? product.basePrice ?? 0);

  const originalDisplayPrice = activeVariant?.originalPrice ?? product.basePrice ?? null;
  const isDiscountActive = Boolean(
    activeVariant?.isDiscountActive ?? (product.isDiscountActive && product.discountPrice)
  );
  const discountPercent = product.discountPercent ?? (
    isDiscountActive && originalDisplayPrice && currentDisplayPrice < originalDisplayPrice
      ? Math.round(((originalDisplayPrice - currentDisplayPrice) / originalDisplayPrice) * 100)
      : null
  );

  return (
    <div className="bg-white min-h-screen py-6 sm:py-10 pb-24 lg:pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Toast Notification Alert */}
        {toast && (
          <div
            className={`fixed top-5 right-5 z-50 max-w-md w-full shadow-xl border rounded-sm p-4 flex items-start space-x-3 transition-all animate-in slide-in-from-top-3 ${
              toast.type === "success"
                ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                : toast.type === "conflict"
                ? "bg-amber-50 border-amber-300 text-amber-950"
                : "bg-rose-50 border-rose-300 text-rose-950"
            }`}
          >
            {toast.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            ) : toast.type === "conflict" ? (
              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
            )}
            <div className="flex-1 text-xs leading-relaxed">
              <p className="font-medium">{toast.text}</p>
              {toast.actionUrl && (
                <Link
                  href={toast.actionUrl}
                  className="font-bold underline mt-1.5 inline-flex items-center space-x-1 hover:opacity-80"
                >
                  <span>{toast.actionLabel}</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              )}
            </div>
            <button
              onClick={() => setToast(null)}
              className="text-atelier-muted hover:text-atelier-charcoal p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Breadcrumbs with Category Link */}
        <nav className="flex items-center space-x-2 text-xs text-atelier-muted mb-6 overflow-x-auto whitespace-nowrap pb-1">
          <Link href="/" className="hover:text-brand-900 transition-colors">
            Главная
          </Link>
          <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
          <Link href="/catalog" className="hover:text-brand-900 transition-colors">
            Каталог
          </Link>
          {product.category && (
            <>
              <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
              <Link
                href={`/catalog?categorySlug=${product.category.slug}`}
                className="hover:text-brand-900 transition-colors"
              >
                {(product.category as any)?.title || product.category?.name}
              </Link>
            </>
          )}
          <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="text-atelier-charcoal font-medium truncate max-w-xs">
            {product.title}
          </span>
        </nav>

        {/* Main Grid: Gallery (7 cols) + Form & Details (5 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          {/* LEFT: Gallery Column */}
          <div className="lg:col-span-7 space-y-4">
            <div className="relative aspect-[3/4] max-h-[640px] bg-[#F6F2EC] rounded-xl border border-[#EFEAE3] overflow-hidden flex items-center justify-center group">
              {/* Single subtle badge on main image */}
              <div className="absolute top-3 left-3 z-10 flex flex-col gap-1.5 items-start">
                {isDiscountActive && discountPercent ? (
                  <span className="bg-brand-rose text-white text-xs font-medium px-2.5 py-1 rounded-xs shadow-2xs">
                    -{discountPercent}%
                  </span>
                ) : product.isNew ? (
                  <span className="bg-white/95 text-brand-graphite border border-[#EAE5DC] text-xs font-medium px-2.5 py-1 rounded-xs shadow-2xs">
                    Новинка
                  </span>
                ) : product.isBestseller ? (
                  <span className="bg-[#F3EFE9] text-brand-chocolate border border-[#E5DFD5] text-xs font-medium px-2.5 py-1 rounded-xs shadow-2xs">
                    Бестселлер
                  </span>
                ) : null}
              </div>

              {/* Main Image */}
              {selectedImage ? (
                <img
                  src={selectedImage}
                  alt={product.title}
                  onClick={() => openLightbox(allImages.indexOf(selectedImage) >= 0 ? allImages.indexOf(selectedImage) : 0)}
                  className="w-full h-full object-cover object-top cursor-zoom-in transition-transform duration-300 group-hover:scale-[1.02]"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-atelier-muted p-12 text-center">
                  <Scissors className="w-16 h-16 stroke-[1.2] mb-3 text-atelier-accent" />
                  <span className="text-xs uppercase tracking-wider font-medium">
                    {product.title}
                  </span>
                  <span className="text-[11px] text-atelier-muted mt-1">
                    Фотография примерки готовится
                  </span>
                </div>
              )}

              {/* Zoom trigger icon */}
              {selectedImage && (
                <button
                  onClick={() => openLightbox(allImages.indexOf(selectedImage) >= 0 ? allImages.indexOf(selectedImage) : 0)}
                  aria-label="Увеличить фото"
                  className="absolute bottom-3 right-3 p-2 bg-white/90 hover:bg-white text-atelier-charcoal rounded-sm shadow-md backdrop-blur-sm transition-all"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              )}

              {/* Gallery navigation arrows (desktop & mobile) */}
              {allImages.length > 1 && (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const curIdx = allImages.indexOf(selectedImage);
                      const prevIdx = curIdx > 0 ? curIdx - 1 : allImages.length - 1;
                      setSelectedImage(allImages[prevIdx]);
                    }}
                    aria-label="Предыдущее фото"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-2 bg-white/80 hover:bg-white text-brand-950 rounded-full shadow-md backdrop-blur-sm opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const curIdx = allImages.indexOf(selectedImage);
                      const nextIdx = curIdx < allImages.length - 1 ? curIdx + 1 : 0;
                      setSelectedImage(allImages[nextIdx]);
                    }}
                    aria-label="Следующее фото"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2 bg-white/80 hover:bg-white text-brand-950 rounded-full shadow-md backdrop-blur-sm opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {/* Thumbnails strip */}
            {allImages.length > 1 && (
              <div className="flex space-x-3 overflow-x-auto pb-2 scrollbar-thin">
                {allImages.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => setSelectedImage(img)}
                    className={`relative w-20 h-24 border rounded-sm overflow-hidden flex-shrink-0 transition-all ${
                      selectedImage === img
                        ? "border-brand-900 ring-2 ring-brand-900/30 opacity-100"
                        : "border-atelier-border opacity-70 hover:opacity-100"
                    }`}
                  >
                    <img src={img} alt="" className="w-full h-full object-cover object-top" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT: Details & Purchase Options Column */}
          <div className="lg:col-span-5 flex flex-col justify-start">
            <div className="border-b border-atelier-border pb-5">
              {/* Category & Difficulty */}
              <div className="flex items-center space-x-3 mb-2.5 flex-wrap gap-y-1">
                {product.category && (
                  <span className="text-xs uppercase tracking-widest text-brand-800 font-semibold">
                    {(product.category as any)?.title || product.category?.name}
                  </span>
                )}
                <DifficultyBadge
                  difficulty={
                    product.difficulty ||
                    (product as any)?.difficultyLevel ||
                    product.complexity
                  }
                />
              </div>

              {/* Title */}
              <h1 className="font-serif text-2xl sm:text-3xl font-normal text-brand-chocolate leading-tight">
                {product.title}
              </h1>

              {/* Price Block */}
              <div className="mt-3 flex flex-col space-y-1.5">
                <div className="flex items-baseline space-x-3 flex-wrap">
                  <span className="font-serif text-2xl sm:text-3xl font-medium text-brand-chocolate">
                    {currentDisplayPrice > 0
                      ? `${currentDisplayPrice.toLocaleString("ru-RU")} KGS`
                      : "Бесплатно"}
                  </span>

                  {isDiscountActive && originalDisplayPrice && (
                    <span className="text-base text-atelier-muted line-through font-medium">
                      {originalDisplayPrice.toLocaleString("ru-RU")} KGS
                    </span>
                  )}

                  {isDiscountActive && discountPercent && (
                    <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-sm">
                      Скидка {discountPercent}%
                    </span>
                  )}
                </div>

                {/* Bundle Savings Badge */}
                {purchaseMode === "bundle" && bundleSavings && (
                  <div className="flex items-center space-x-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-sm w-fit mt-1">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      Ваша выгода: {bundleSavings.amount.toLocaleString("ru-RU")} KGS ({bundleSavings.percent}%)
                    </span>
                  </div>
                )}

                {/* Discount expiration notice */}
                {isDiscountActive && product.discountUntil && (
                  <div className="flex items-center space-x-1.5 text-xs text-rose-700 pt-1">
                    <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>
                      Акция действует до {formatDiscountDate(product.discountUntil)}
                    </span>
                  </div>
                )}

                <span className="text-[11px] text-atelier-muted">
                  {purchaseMode === "bundle"
                    ? "Все размеры в выбранном росте и формате PDF (моментальный доступ в кабинете)"
                    : "Электронная выкройка одного размера в формате PDF для печати"}
                </span>
              </div>
            </div>

            {/* PURCHASE MODE TOGGLE: Single Size vs ALL Bundle */}
            {hasBundleOption && (
              <div className="py-4 border-b border-[#EAE4DC]">
                <label className="block text-xs font-semibold uppercase tracking-wider text-brand-chocolate mb-2">
                  Вариант покупки:
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#FAF8F5] rounded-lg border border-[#EAE4DC]">
                  <button
                    onClick={() => setPurchaseMode("single")}
                    className={`py-2.5 px-3 text-xs rounded-md transition-all text-center flex flex-col items-center justify-center ${
                      purchaseMode === "single"
                        ? "bg-white text-brand-chocolate font-semibold shadow-2xs border border-[#EAE4DC]"
                        : "text-brand-graphite/80 hover:text-brand-chocolate"
                    }`}
                  >
                    <span>Один размер</span>
                    <span className="text-[10px] text-[#8C7E75] font-normal mt-0.5">
                      от {(product.currentPrice ?? product.basePrice ?? 0).toLocaleString("ru-RU")} KGS
                    </span>
                  </button>

                  <button
                    onClick={() => setPurchaseMode("bundle")}
                    className={`py-2.5 px-3 text-xs rounded-md transition-all text-center flex flex-col items-center justify-center relative ${
                      purchaseMode === "bundle"
                        ? "bg-white text-brand-chocolate font-semibold shadow-2xs border border-brand-rose"
                        : "text-brand-graphite/80 hover:text-brand-chocolate"
                    }`}
                  >
                    <span className="flex items-center space-x-1">
                      <span>Комплект ALL</span>
                      <span className="bg-brand-rose/15 text-brand-rose text-[9px] font-bold px-1.5 py-0.5 rounded-full">
                        Выгодно
                      </span>
                    </span>
                    <span className="text-[10px] text-[#8C7E75] font-normal mt-0.5">
                      {product.bundlePrice ? `${Number(product.bundlePrice).toLocaleString("ru-RU")} KGS` : "Все размеры"}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* VARIANT CONFIGURATOR */}
            <div className="py-5 border-b border-[#EAE4DC] space-y-5">
              {/* SIZE SELECTION */}
              {purchaseMode === "single" ? (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold uppercase tracking-wider text-brand-chocolate">
                      Размер:{" "}
                      <span className="text-brand-rose font-semibold">
                        {selectedSize ? `${selectedSize} RU` : "Выберите"}
                      </span>
                    </label>
                    <button
                      onClick={() => setSizeGuideOpen(true)}
                      className="text-[11px] text-brand-chocolate hover:text-brand-rose font-medium inline-flex items-center space-x-1 underline"
                    >
                      <Ruler className="w-3 h-3" />
                      <span>Таблица размеров</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {availableSizes.map((s) => (
                      <button
                        key={s.code}
                        onClick={() => setSelectedSize(s.code)}
                        className={`h-9 min-w-[44px] px-3.5 text-xs font-medium border rounded-md transition-all ${
                          selectedSize === s.code
                            ? "bg-brand-chocolate text-white border-brand-chocolate shadow-2xs"
                            : "border-[#DFD8CE] bg-white text-brand-graphite hover:border-brand-chocolate hover:bg-[#FAF8F5]"
                        }`}
                      >
                        {s.code}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                /* BUNDLE INFORMATIVE BANNER */
                <div className="p-4 bg-[#FAF8F5] border border-brand-rose/40 rounded-lg text-xs text-brand-chocolate space-y-1.5">
                  <div className="font-semibold flex items-center space-x-1.5 text-brand-chocolate">
                    <Layers className="w-4 h-4 text-brand-rose" />
                    <span>Комплект ALL — все размеры и ростовки</span>
                  </div>
                  <p className="text-[11px] text-brand-graphite/85 leading-relaxed">
                    Полный набор выкроек ({product.bundleAvailability?.totalVariantsCount || singleVariants.length || 16} файлов):
                    размеры <strong>{availableSizes.map((s) => s.code).join(", ") || "42–48"}</strong>,
                    все ростовки (<strong>{availableHeights.map((h) => h.code).join(", ") || "164–176"} см</strong>)
                    и оба формата печати (<strong>A4 + Плоттер 900 мм</strong>).
                  </p>
                </div>
              )}

              {/* HEIGHT & FORMAT SELECTION (hidden for full-product ALL bundle) */}
              {!isProductLevelFullBundle && (
              <>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-brand-chocolate mb-2">
                  Ростовая группа:{" "}
                  <span className="text-brand-rose font-semibold">
                    {availableHeights.find((h) => h.code === selectedHeight)?.label || cleanHeightStr(selectedHeight)}
                  </span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {availableHeights.map((h) => (
                    <button
                      key={h.code}
                      onClick={() => setSelectedHeight(h.code)}
                      className={`h-9 px-4 text-xs font-medium border rounded-md transition-all ${
                        selectedHeight === h.code
                          ? "bg-brand-chocolate text-white border-brand-chocolate shadow-2xs"
                          : "border-[#DFD8CE] bg-white text-brand-graphite hover:border-brand-chocolate hover:bg-[#FAF8F5]"
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* FORMAT SELECTION */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-brand-chocolate mb-2">
                  Формат файла PDF:{" "}
                  <span className="text-brand-rose font-semibold">
                    {cleanFormatStr(selectedFormat)}
                  </span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {availableFormats.map((f) => {
                    const targetList = purchaseMode === "bundle" ? bundleVariantList : singleVariants;
                    const fmtVariant = targetList.find(
                      (v) =>
                        (purchaseMode === "bundle" || !selectedSize || getSizeCode(v) === selectedSize) &&
                        (!selectedHeight || (getHeightCode(v) || getHeightStr(v)) === selectedHeight) &&
                        (getFormatCode(v) || getFormatStr(v)) === f.code
                    );
                    const fmtPrice = fmtVariant ? getVariantPrice(fmtVariant) : null;

                    return (
                      <button
                        key={f.code}
                        onClick={() => setSelectedFormat(f.code)}
                        className={`py-2.5 px-3 text-xs border rounded-md text-left transition-all flex flex-col ${
                          selectedFormat === f.code
                            ? "bg-brand-chocolate text-white border-brand-chocolate font-medium shadow-2xs"
                            : "border-[#DFD8CE] bg-white text-brand-graphite hover:bg-[#FAF8F5] hover:border-brand-chocolate"
                        }`}
                      >
                        <div className="flex justify-between items-center w-full">
                          <span className="font-semibold">{f.label}</span>
                          {fmtPrice !== null && (
                            <span
                              className={`text-[11px] font-mono font-semibold ${
                                selectedFormat === f.code ? "text-white" : "text-brand-chocolate"
                              }`}
                            >
                              {fmtPrice} KGS
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[10px] mt-0.5 ${
                            selectedFormat === f.code ? "text-white/80" : "text-[#8C7E75]"
                          }`}
                        >
                          {f.code === "A4"
                            ? "Печать на бытовом принтере А4"
                            : "Широкоформатная печать без склейки"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              </>
              )}

              {/* CTA ADD TO CART BUTTON & AVAILABILITY GUARD */}
              <div className="pt-2 space-y-3" ref={buyButtonRef}>
                {((isProductLevelFullBundle && product.bundleAvailability?.isAvailable === false) ||
                  (!isProductLevelFullBundle && activeVariant && activeVariant.isAvailable === false)) && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-sm flex items-start space-x-2.5 text-amber-900 text-xs animate-in fade-in">
                    <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-amber-950">Выкройка пока готовится</p>
                      <p className="text-amber-800 text-[11px] mt-0.5 leading-relaxed">
                        {isProductLevelFullBundle
                          ? product.bundleAvailability?.message ||
                            "Комплект ALL готовится конструктором (требуется готовность всех вариантов)."
                          : (activeVariant as any)?.unavailableMessage ||
                            "Выкройка в данном размере и формате готовится конструктором. Пожалуйста, выберите другой размер или формат."}
                      </p>
                    </div>
                  </div>
                )}

                {(() => {
                  const isBlocked = isProductLevelFullBundle
                    ? product.bundleAvailability?.isAvailable === false
                    : !activeVariant || activeVariant.isAvailable === false;
                  return (
                <Button
                  onClick={handleAddToCart}
                  disabled={isBlocked || cartLoading}
                  isLoading={cartLoading}
                  size="lg"
                  className={`w-full text-base font-medium py-3.5 shadow-md transition-all ${
                    isBlocked
                      ? "bg-atelier-subtle text-atelier-muted border border-atelier-border cursor-not-allowed hover:bg-atelier-subtle opacity-90"
                      : "hover:shadow-lg"
                  }`}
                >
                  {isBlocked ? (
                    <>
                      <AlertCircle className="w-5 h-5 mr-2 text-atelier-muted" />
                      <span>Выкройка пока готовится</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-5 h-5 mr-2" />
                      <span>
                        {isProductLevelFullBundle
                          ? `Добавить комплект ALL • ${currentDisplayPrice.toLocaleString("ru-RU")} KGS`
                          : `Добавить в корзину • ${currentDisplayPrice.toLocaleString("ru-RU")} KGS`}
                      </span>
                    </>
                  )}
                </Button>
                  );
                })()}
              </div>
            </div>

            {/* TABBED SPECIFICATIONS & ACCORDIONS */}
            <div className="py-6 space-y-4">
              {/* Tab Navigation */}
              <div className="flex border-b border-atelier-border overflow-x-auto text-xs space-x-4 scrollbar-none">
                <button
                  onClick={() => setActiveTab("description")}
                  className={`pb-2.5 font-semibold transition-all whitespace-nowrap border-b-2 ${
                    activeTab === "description"
                      ? "border-brand-900 text-brand-950"
                      : "border-transparent text-atelier-muted hover:text-brand-900"
                  }`}
                >
                  Описание модели
                </button>

                {hasFabricInfo && (
                  <button
                    onClick={() => setActiveTab("fabric")}
                    className={`pb-2.5 font-semibold transition-all whitespace-nowrap border-b-2 ${
                      activeTab === "fabric"
                        ? "border-brand-900 text-brand-950"
                        : "border-transparent text-atelier-muted hover:text-brand-900"
                    }`}
                  >
                    Ткани и материалы
                  </button>
                )}

                {fabricData.measurements && (
                  <button
                    onClick={() => setActiveTab("measurements")}
                    className={`pb-2.5 font-semibold transition-all whitespace-nowrap border-b-2 ${
                      activeTab === "measurements"
                        ? "border-brand-900 text-brand-950"
                        : "border-transparent text-atelier-muted hover:text-brand-900"
                    }`}
                  >
                    Мерки изделия
                  </button>
                )}

                {technicalDrawingsList.length > 0 && (
                  <button
                    onClick={() => setActiveTab("drawing")}
                    className={`pb-2.5 font-semibold transition-all whitespace-nowrap border-b-2 ${
                      activeTab === "drawing"
                        ? "border-brand-900 text-brand-950"
                        : "border-transparent text-atelier-muted hover:text-brand-900"
                    }`}
                  >
                    Технический рисунок
                    {technicalDrawingsList.length > 1 && (
                      <span className="ml-1.5 px-1.5 py-0.5 text-[10px] bg-neutral-100 text-neutral-600 rounded-full font-normal">
                        {technicalDrawingsList.length}
                      </span>
                    )}
                  </button>
                )}

                {has3DModel && (
                  <button
                    onClick={() => setActiveTab("3d")}
                    className={`pb-2.5 font-semibold transition-all whitespace-nowrap border-b-2 flex items-center gap-1.5 ${
                      activeTab === "3d"
                        ? "border-[#B77D78] text-[#B77D78]"
                        : "border-transparent text-atelier-muted hover:text-brand-900"
                    }`}
                  >
                    <Box className="w-3.5 h-3.5 text-[#B77D78]" />
                    <span>3D-просмотр</span>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 bg-[#B77D78]/10 text-[#B77D78] rounded-full">
                      3D
                    </span>
                  </button>
                )}

                {videoEmbedUrl && (
                  <button
                    onClick={() => setActiveTab("video")}
                    className={`pb-2.5 font-semibold transition-all whitespace-nowrap border-b-2 ${
                      activeTab === "video"
                        ? "border-brand-900 text-brand-950"
                        : "border-transparent text-atelier-muted hover:text-brand-900"
                    }`}
                  >
                    Видеообзор
                  </button>
                )}
              </div>

              {/* Tab 1: Description */}
              {activeTab === "description" && (
                <div className="text-xs text-atelier-charcoal leading-relaxed space-y-3 animate-in fade-in">
                  <p className="whitespace-pre-line">{product.description}</p>

                  <div className="pt-3 border-t border-atelier-border/50 text-[11px] text-atelier-muted space-y-1">
                    <p className="font-semibold text-atelier-charcoal">В комплект входит:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      <li>Выкройка в выбранном формате печати (PDF с припусками на швы).</li>
                      <li>Пошаговая иллюстрированная инструкция с рекомендациями по сборке.</li>
                      <li>Тестовый квадрат 10×10 см для калибровки масштаба печати принтера.</li>
                    </ul>
                  </div>
                </div>
              )}

              {/* Tab 2: Fabric & Notions */}
              {activeTab === "fabric" && hasFabricInfo && (
                <div className="text-xs text-atelier-charcoal leading-relaxed space-y-3 animate-in fade-in">
                  {fabricData.recommendation && (
                    <div>
                      <h4 className="font-semibold text-brand-950 mb-1">Рекомендуемые ткани:</h4>
                      <p className="text-atelier-charcoal whitespace-pre-line">{fabricData.recommendation}</p>
                    </div>
                  )}

                  {fabricData.consumption && (
                    <div className="pt-2 border-t border-atelier-border/50">
                      <h4 className="font-semibold text-brand-950 mb-1">Расход ткани:</h4>
                      <p className="text-atelier-charcoal whitespace-pre-line">{fabricData.consumption}</p>
                    </div>
                  )}

                  {fabricData.notions && (
                    <div className="pt-2 border-t border-atelier-border/50">
                      <h4 className="font-semibold text-brand-950 mb-1">Фурнитура и прикладные материалы:</h4>
                      <p className="text-atelier-charcoal whitespace-pre-line">{fabricData.notions}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 3: Measurements */}
              {activeTab === "measurements" && fabricData.measurements && (
                <div className="text-xs text-atelier-charcoal leading-relaxed space-y-2 animate-in fade-in">
                  <h4 className="font-semibold text-brand-950">Параметры и мерки готового изделия:</h4>
                  <p className="whitespace-pre-line bg-atelier-subtle p-3 rounded-sm border border-atelier-border">
                    {fabricData.measurements}
                  </p>
                </div>
              )}

              {/* Tab 4: Technical Drawing */}
              {activeTab === "drawing" && currentDrawing && (
                <div className="space-y-3 animate-in fade-in">
                  {/* Multi-view pills selector */}
                  {technicalDrawingsList.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 pb-1">
                      {technicalDrawingsList.map((drawing, idx) => (
                        <button
                          key={drawing.id || idx}
                          type="button"
                          onClick={() => setActiveDrawingIndex(idx)}
                          className={`px-3 py-1.5 text-xs rounded-lg transition-all ${
                            idx === activeDrawingIndex
                              ? "bg-neutral-900 text-white font-medium shadow-xs"
                              : "bg-white border border-[#EFECE6] text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50"
                          }`}
                        >
                          {drawing.title || `Вид ${idx + 1}`}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="relative aspect-video max-h-72 bg-white border border-atelier-border rounded-lg overflow-hidden flex items-center justify-center group shadow-xs">
                    <div className="relative max-h-full max-w-full flex items-center justify-center">
                      <img
                        src={currentDrawing.imageUrl}
                        alt={currentDrawing.title || `Конструктивный CAD-чертеж выкройки — ${product?.title}`}
                        className="max-h-full max-w-full object-contain cursor-zoom-in transition-transform duration-200 group-hover:scale-[1.02]"
                        onClick={() => {
                          setCadZoomLevel(1);
                          setCadPan({ x: 0, y: 0 });
                          setCadLightboxOpen(true);
                        }}
                      />
                      {currentDrawing.annotationsJson && (
                        <CadAnnotationOverlay annotationsJson={currentDrawing.annotationsJson} />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCadZoomLevel(1);
                        setCadPan({ x: 0, y: 0 });
                        setCadLightboxOpen(true);
                      }}
                      aria-label="Открыть технический чертеж на весь экран"
                      className="absolute bottom-2.5 right-2.5 px-2.5 py-1.5 bg-neutral-900/85 hover:bg-neutral-900 text-white rounded-md shadow-md text-xs font-medium flex items-center space-x-1.5 transition-all focus:outline-none focus:ring-2 focus:ring-neutral-500 backdrop-blur-xs z-10"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                      <span>Увеличить чертеж</span>
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-atelier-muted">
                    <p>
                      {currentDrawing.description || "Конструктивный CAD-чертеж изделия: модельные линии, рельефы, вытачки и припуски."}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCadZoomLevel(1);
                        setCadPan({ x: 0, y: 0 });
                        setCadLightboxOpen(true);
                      }}
                      aria-label="Развернуть чертеж во весь экран"
                      className="text-brand-800 hover:text-brand-950 font-medium underline flex items-center space-x-1 flex-shrink-0 ml-2 focus:outline-none"
                    >
                      <ZoomIn className="w-3 h-3" />
                      <span>Во весь экран</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Tab 3D Garment Model */}
              {activeTab === "3d" && product?.models3d && product.models3d.length > 0 && (
                <div className="space-y-3 animate-in fade-in">
                  <GarmentModelViewer models={product.models3d} />
                </div>
              )}

              {/* Tab 5: Video Overview */}
              {activeTab === "video" && videoEmbedUrl && (
                <div className="space-y-2 animate-in fade-in">
                  <div className="relative aspect-video rounded-sm overflow-hidden border border-atelier-border bg-black shadow-sm">
                    <iframe
                      src={videoEmbedUrl}
                      title="Видеообзор модели"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full"
                    />
                  </div>
                  <p className="text-[11px] text-atelier-muted">
                    Видеообзор кроя, посадки и динамики изделия на фигуре.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* SIMILAR PATTERNS SECTION */}
        {similarProducts.length > 0 && (
          <div className="mt-16 pt-12 border-t border-atelier-border">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h3 className="font-serif text-2xl font-bold text-brand-950">
                  Вам также может понравиться
                </h3>
                <p className="text-xs text-atelier-muted mt-1">
                  Другие популярные выкройки из категории «{(product.category as any)?.title || product.category?.name}»
                </p>
              </div>
              <Link
                href={`/catalog?categorySlug=${product.category?.slug}`}
                className="text-xs font-semibold text-brand-800 hover:text-brand-950 inline-flex items-center space-x-1"
              >
                <span>Все в категории</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
              {similarProducts.map((simProd) => (
                <ProductCard key={simProd.id} product={simProd} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MOBILE STICKY BUY BAR */}
      {showStickyBar && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-atelier-border p-3 shadow-[0_-4px_16px_rgba(0,0,0,0.1)] animate-in slide-in-from-bottom duration-200">
          <div className="flex items-center justify-between space-x-3">
            {/* Mini thumbnail & title */}
            <div className="flex items-center space-x-2.5 min-w-0">
              {selectedImage ? (
                <img
                  src={selectedImage}
                  alt=""
                  className="w-10 h-12 object-cover rounded-sm border border-atelier-border flex-shrink-0"
                />
              ) : (
                <div className="w-10 h-12 bg-atelier-subtle rounded-sm flex items-center justify-center flex-shrink-0">
                  <Scissors className="w-5 h-5 text-atelier-accent" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-brand-950 truncate max-w-[140px]">
                  {product.title}
                </p>
                <p className="text-[10px] text-atelier-muted truncate">
                  {purchaseMode === "bundle"
                    ? "Комплект ALL"
                    : `${selectedSize || "Размер"} • ${cleanFormatStr(selectedFormat)}`}
                </p>
              </div>
            </div>

            {/* Price & Action button */}
            <div className="flex items-center space-x-2 flex-shrink-0">
              <div className="text-right">
                <span className="font-serif font-bold text-base text-brand-950">
                  {currentDisplayPrice.toLocaleString("ru-RU")} KGS
                </span>
                {isDiscountActive && originalDisplayPrice && (
                  <span className="block text-[10px] text-atelier-muted line-through -mt-1">
                    {originalDisplayPrice.toLocaleString("ru-RU")} KGS
                  </span>
                )}
              </div>

              <Button
                onClick={handleAddToCart}
                disabled={!activeVariant || activeVariant.isAvailable === false || cartLoading}
                isLoading={cartLoading}
                size="sm"
                className={`px-4 py-2 text-xs font-semibold shadow-sm ${
                  activeVariant && activeVariant.isAvailable === false
                    ? "bg-atelier-subtle text-atelier-muted border border-atelier-border cursor-not-allowed hover:bg-atelier-subtle"
                    : ""
                }`}
              >
                {activeVariant && activeVariant.isAvailable === false ? "Готовится" : "В корзину"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ENHANCED CAD LIGHTBOX FULLSCREEN MODAL */}
      {cadLightboxOpen && currentDrawing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Полноэкранный просмотр технического чертежа"
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-between p-3 sm:p-5 select-none animate-in fade-in duration-200"
          onClick={() => {
            setCadLightboxOpen(false);
            setCadZoomLevel(1);
            setCadPan({ x: 0, y: 0 });
          }}
        >
          {/* Top Bar with Title, View Switcher, Zoom Controls and Close Button */}
          <header
            className="w-full max-w-6xl flex flex-wrap items-center justify-between gap-3 text-white pb-3 border-b border-white/10 z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/90 truncate">
                {currentDrawing.title || "Технический CAD-чертеж"} • {product.title}
              </span>

              {/* Multi-view pills in Lightbox */}
              {technicalDrawingsList.length > 1 && (
                <div className="hidden md:flex items-center gap-1 bg-white/10 p-0.5 rounded-lg border border-white/15">
                  {technicalDrawingsList.map((drw, idx) => (
                    <button
                      key={drw.id || idx}
                      type="button"
                      onClick={() => {
                        setActiveDrawingIndex(idx);
                        setCadZoomLevel(1);
                        setCadPan({ x: 0, y: 0 });
                      }}
                      className={`px-2.5 py-1 text-xs rounded transition-all ${
                        idx === activeDrawingIndex
                          ? "bg-white text-neutral-900 font-medium"
                          : "text-white/70 hover:text-white"
                      }`}
                    >
                      {drw.title || `Вид ${idx + 1}`}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Controls */}
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {/* Zoom Out */}
              <button
                type="button"
                onClick={() =>
                  setCadZoomLevel((prev) => {
                    const next = Math.max(0.75, +(prev - 0.25).toFixed(2));
                    if (next <= 1) setCadPan({ x: 0, y: 0 });
                    return next;
                  })
                }
                disabled={cadZoomLevel <= 0.75}
                aria-label="Уменьшить масштаб (-)"
                className="p-2 text-white/80 hover:text-white disabled:opacity-30 bg-white/10 hover:bg-white/20 rounded-lg border border-white/20 transition-all flex items-center justify-center min-w-[36px] min-h-[36px]"
                title="Уменьшить (-)"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              {/* Reset Zoom */}
              <button
                type="button"
                onClick={() => {
                  setCadZoomLevel(1);
                  setCadPan({ x: 0, y: 0 });
                }}
                aria-label="Сбросить масштаб на 100%"
                className="px-2.5 py-1.5 text-xs font-mono text-white/90 hover:text-white bg-white/10 hover:bg-white/20 rounded-lg border border-white/20 transition-all flex items-center gap-1 min-h-[36px]"
                title="Сброс масштаба (0)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{Math.round(cadZoomLevel * 100)}%</span>
              </button>

              {/* Zoom In */}
              <button
                type="button"
                onClick={() => setCadZoomLevel((prev) => Math.min(3, +(prev + 0.25).toFixed(2)))}
                disabled={cadZoomLevel >= 3}
                aria-label="Увеличить масштаб (+)"
                className="p-2 text-white/80 hover:text-white disabled:opacity-30 bg-white/10 hover:bg-white/20 rounded-lg border border-white/20 transition-all flex items-center justify-center min-w-[36px] min-h-[36px]"
                title="Увеличить (+)"
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              {/* CAD Annotations toggle if annotations exist */}
              {currentDrawing.annotationsJson && (
                <button
                  type="button"
                  onClick={() => setShowCadAnnotations(!showCadAnnotations)}
                  aria-label="Переключить отображение CAD-аннотаций"
                  className={`px-2.5 py-1.5 text-xs rounded-lg border transition-all flex items-center gap-1.5 min-h-[36px] ${
                    showCadAnnotations
                      ? "bg-[#B77D78] text-white border-[#B77D78]"
                      : "bg-white/10 text-white/80 border-white/20 hover:bg-white/20"
                  }`}
                  title={showCadAnnotations ? "Скрыть CAD-разметку" : "Показать CAD-разметку"}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">CAD-разметка</span>
                </button>
              )}

              {/* Close Button */}
              <button
                type="button"
                onClick={() => {
                  setCadLightboxOpen(false);
                  setCadZoomLevel(1);
                  setCadPan({ x: 0, y: 0 });
                }}
                aria-label="Закрыть просмотр чертежа (Escape)"
                className="p-2 text-white/80 hover:text-white rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 transition-all flex items-center justify-center min-w-[36px] min-h-[36px] ml-1"
                title="Закрыть (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </header>

          {/* Image Display Area with Pan & Zoom */}
          <main
            className="relative flex-1 w-full max-w-6xl flex items-center justify-center overflow-hidden my-2 select-none"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setCadLightboxOpen(false);
                setCadZoomLevel(1);
                setCadPan({ x: 0, y: 0 });
              }
            }}
            onWheel={(e) => {
              e.preventDefault();
              if (e.deltaY < 0) {
                setCadZoomLevel((z) => Math.min(3, +(z + 0.15).toFixed(2)));
              } else {
                setCadZoomLevel((z) => {
                  const next = Math.max(0.75, +(z - 0.15).toFixed(2));
                  if (next <= 1) setCadPan({ x: 0, y: 0 });
                  return next;
                });
              }
            }}
          >
            {/* Previous Drawing Arrow */}
            {technicalDrawingsList.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveDrawingIndex((prev) => (prev > 0 ? prev - 1 : technicalDrawingsList.length - 1));
                  setCadZoomLevel(1);
                  setCadPan({ x: 0, y: 0 });
                }}
                aria-label="Предыдущий чертеж (стрелка влево)"
                className="absolute left-2 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-black/60 hover:bg-black/90 text-white/80 hover:text-white border border-white/20 transition-all"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            {/* Next Drawing Arrow */}
            {technicalDrawingsList.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveDrawingIndex((prev) => (prev < technicalDrawingsList.length - 1 ? prev + 1 : 0));
                  setCadZoomLevel(1);
                  setCadPan({ x: 0, y: 0 });
                }}
                aria-label="Следующий чертеж (стрелка вправо)"
                className="absolute right-2 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-black/60 hover:bg-black/90 text-white/80 hover:text-white border border-white/20 transition-all"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}

            {/* Drawing Image Element */}
            <div
              className="relative transition-transform duration-75 flex items-center justify-center max-h-full max-w-full"
              style={{
                transform: `translate(${cadPan.x}px, ${cadPan.y}px) scale(${cadZoomLevel})`,
                cursor: cadZoomLevel > 1 ? (isDraggingCad ? "grabbing" : "grab") : "zoom-in",
              }}
              onMouseDown={handleCadMouseDown}
              onMouseMove={handleCadMouseMove}
              onMouseUp={handleCadMouseUp}
              onMouseLeave={handleCadMouseUp}
              onClick={(e) => {
                e.stopPropagation();
                if (cadZoomLevel === 1) {
                  setCadZoomLevel(1.5);
                } else {
                  setCadZoomLevel(1);
                  setCadPan({ x: 0, y: 0 });
                }
              }}
            >
              <div className="relative inline-block">
                <img
                  src={currentDrawing.imageUrl}
                  alt={currentDrawing.title || `Конструктивный CAD-чертеж — ${product.title}`}
                  draggable={false}
                  className="max-h-[78vh] object-contain rounded-lg bg-white p-3 shadow-2xl transition-shadow"
                />
                {showCadAnnotations && currentDrawing.annotationsJson && (
                  <div className="absolute inset-0 p-3 pointer-events-none">
                    <CadAnnotationOverlay annotationsJson={currentDrawing.annotationsJson} />
                  </div>
                )}
              </div>
            </div>
          </main>

          {/* Bottom Bar: Instructions & Counter */}
          <footer
            className="w-full max-w-6xl flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/60 pt-2 border-t border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <span>Кнопки +/- или колесо мыши для масштаба</span>
              <span>•</span>
              <span>Тяните для панорамирования</span>
              {technicalDrawingsList.length > 1 && (
                <>
                  <span>•</span>
                  <span>Стрелки ← / → для смены ракурса</span>
                </>
              )}
              <span>•</span>
              <span>Esc для выхода</span>
            </div>

            {technicalDrawingsList.length > 1 && (
              <span className="font-mono text-white/80">
                Чертеж {activeDrawingIndex + 1} из {technicalDrawingsList.length}
              </span>
            )}
          </footer>
        </div>
      )}

      {/* LIGHTBOX FULLSCREEN MODAL */}
      {lightboxOpen && allImages.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setLightboxOpen(false)}
        >
          {/* Top Bar with Counter and Close */}
          <div className="absolute top-4 inset-x-4 flex items-center justify-between text-white z-10">
            <span className="text-xs font-medium tracking-wider text-white/70">
              {lightboxIndex + 1} / {allImages.length}
            </span>
            <button
              onClick={() => setLightboxOpen(false)}
              className="p-2 text-white/80 hover:text-white rounded-full bg-white/10 hover:bg-white/20 transition-all"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* Navigation Arrows */}
          {allImages.length > 1 && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handlePrevImage();
                }}
                className="absolute left-4 top-1/2 -translate-y-1/2 p-3 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleNextImage();
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 p-3 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          {/* Active Image */}
          <div
            className="max-h-[85vh] max-w-[90vw] flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={allImages[lightboxIndex]}
              alt={product.title}
              className="max-h-[85vh] max-w-[90vw] object-contain rounded-sm shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* SIZE GUIDE MODAL */}
      {sizeGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Типовая размерная сетка (RU)"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setSizeGuideOpen(false)}
        >
          <div
            className="bg-white max-w-lg w-full p-6 rounded-xl shadow-2xl border border-[#EAE4DC] max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EAE4DC] pb-3">
              <div className="flex items-center space-x-2">
                <Ruler className="w-5 h-5 text-brand-rose" />
                <h3 className="font-serif text-lg font-medium text-brand-chocolate">
                  Типовая размерная сетка (RU)
                </h3>
              </div>
              <button
                type="button"
                aria-label="Закрыть таблицу размеров"
                onClick={() => setSizeGuideOpen(false)}
                className="p-2 text-[#8C7E75] hover:text-brand-chocolate rounded-full hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-atelier-muted mt-3 mb-4 leading-relaxed">
              Мерки указаны в сантиметрах для типовой женской фигуры. Для выбора размера ориентируйтесь на обхват груди и бёдер.
            </p>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-atelier-subtle border-b border-atelier-border text-brand-950 font-bold">
                    <th className="py-2 px-3">Размер RU</th>
                    <th className="py-2 px-3">Обхват груди (см)</th>
                    <th className="py-2 px-3">Обхват талии (см)</th>
                    <th className="py-2 px-3">Обхват бедер (см)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-atelier-border/50 text-atelier-charcoal">
                  <tr><td className="py-2 px-3 font-semibold">40</td><td className="py-2 px-3">80</td><td className="py-2 px-3">60</td><td className="py-2 px-3">86</td></tr>
                  <tr><td className="py-2 px-3 font-semibold">42</td><td className="py-2 px-3">84</td><td className="py-2 px-3">64</td><td className="py-2 px-3">90</td></tr>
                  <tr><td className="py-2 px-3 font-semibold">44</td><td className="py-2 px-3">88</td><td className="py-2 px-3">68</td><td className="py-2 px-3">94</td></tr>
                  <tr><td className="py-2 px-3 font-semibold">46</td><td className="py-2 px-3">92</td><td className="py-2 px-3">72</td><td className="py-2 px-3">98</td></tr>
                  <tr><td className="py-2 px-3 font-semibold">48</td><td className="py-2 px-3">96</td><td className="py-2 px-3">76</td><td className="py-2 px-3">102</td></tr>
                  <tr><td className="py-2 px-3 font-semibold">50</td><td className="py-2 px-3">100</td><td className="py-2 px-3">80</td><td className="py-2 px-3">106</td></tr>
                  <tr><td className="py-2 px-3 font-semibold">52</td><td className="py-2 px-3">104</td><td className="py-2 px-3">84</td><td className="py-2 px-3">110</td></tr>
                  <tr><td className="py-2 px-3 font-semibold">54</td><td className="py-2 px-3">108</td><td className="py-2 px-3">88</td><td className="py-2 px-3">114</td></tr>
                  <tr><td className="py-2 px-3 font-semibold">56</td><td className="py-2 px-3">112</td><td className="py-2 px-3">92</td><td className="py-2 px-3">118</td></tr>
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              <Link
                href="/cabinet/measurements"
                onClick={() => setSizeGuideOpen(false)}
                className="text-xs font-medium text-brand-rose hover:text-brand-chocolate underline"
              >
                Сохранить мои мерки →
              </Link>
              <Button size="sm" onClick={() => setSizeGuideOpen(false)}>
                Понятно
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* AUTH REQUIRED MODAL FOR GUESTS */}
      {authPromptOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white max-w-md w-full p-6 rounded-sm shadow-xl border border-atelier-border">
            <h3 className="font-serif text-xl font-bold text-brand-950">
              Вход для оформления выкроек
            </h3>
            <p className="text-xs text-atelier-muted mt-2 leading-relaxed">
              Чтобы добавить выкройку в корзину и моментально получить приобретённые файлы в вашем личном кабинете, войдите или зарегистрируйтесь.
            </p>

            <div className="mt-6 flex flex-col space-y-3">
              <Link href={`/login?redirect=/catalog/${slug}`} onClick={() => setAuthPromptOpen(false)}>
                <Button className="w-full">Войти в аккаунт</Button>
              </Link>
              <Link href={`/register?redirect=/catalog/${slug}`} onClick={() => setAuthPromptOpen(false)}>
                <Button variant="outline" className="w-full">
                  Зарегистрироваться
                </Button>
              </Link>
              <button
                onClick={() => setAuthPromptOpen(false)}
                className="text-xs text-atelier-muted hover:text-atelier-charcoal pt-2 text-center"
              >
                Продолжить просмотр
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
