"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { api } from "../../../../../lib/api";
import { Button } from "../../../../../components/ui/Button";
import { Badge } from "../../../../../components/ui/Badge";
import {
  ArrowLeft,
  Upload,
  Link as LinkIcon,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Trash2,
  Star,
  Download,
  RefreshCw,
  Layers,
  X,
  FileCheck,
  Edit2,
  Eye,
  Filter,
  Check,
  Video,
  BookOpen,
  Tag,
  Box,
  Compass,
  Play,
  RotateCcw,
  PenTool,
} from "lucide-react";
import GarmentModelViewer from "@/components/catalog/GarmentModelViewer";
import CadStudioEditor from "@/components/admin/cad/CadStudioEditor";

interface ProductImage {
  id: string;
  imageUrl: string;
  altText: string | null;
  displayOrder: number;
  isCover: boolean;
  createdAt: string;
}

interface FileVersion {
  id: string;
  versionNumber: number;
  originalFileName: string;
  fileSizeBytes: number;
  checksumSha256: string;
  createdAt: string;
  changelog: string | null;
  isVerified?: boolean;
  pdfPageCount?: number | null;
  pdfVersion?: string | null;
}

interface DigitalFile {
  id: string;
  title: string;
  fileType: string;
  isActive: boolean;
  currentVersionId: string | null;
  versions: FileVersion[];
}

interface ProductVariant {
  id: string;
  sku: string;
  priceOverride: number | null;
  isActive: boolean;
  size: { id: string; code: string; label: string };
  height: { id: string; code: string; label: string };
  format: { id: string; code: string; label: string };
  digitalFiles: DigitalFile[];
}

interface ProductInstructionItem {
  id: string;
  productId: string;
  title: string;
  fileName: string;
  fileSizeBytes: number;
  checksumSha256: string;
  version: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ProductModel3DItem {
  id: string;
  productId: string;
  variantId: string | null;
  title: string;
  description: string | null;
  s3Bucket: string;
  s3Key: string;
  modelUrl: string;
  posterUrl: string | null;
  fileSizeBytes: number;
  checksumSha256: string | null;
  format: string;
  sampleSize: string | null;
  colorName: string | null;
  isPublished: boolean;
  version: number;
  displayOrder: number;
  isDemo?: boolean;
  variant?: {
    id: string;
    sku: string;
    size?: string;
    height?: string;
    format?: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

interface CompletenessCell {
  sizeId: string;
  sizeCode: string;
  sizeLabel: string;
  a4: {
    variantId: string | null;
    sku: string | null;
    hasFile: boolean;
    fileSizeBytes: number | null;
    fileName: string | null;
    versionNumber: number | null;
  };
  plotter: {
    variantId: string | null;
    sku: string | null;
    hasFile: boolean;
    fileSizeBytes: number | null;
    fileName: string | null;
    versionNumber: number | null;
  };
  isComplete: boolean;
}

interface CompletenessRow {
  heightId: string;
  heightCode: string;
  heightLabel: string;
  sizes: CompletenessCell[];
}

interface FormatSummary {
  total: number;
  ready: number;
  uploaded: number;
  missing: number;
}

interface InstructionReadinessStatus {
  isAvailable: boolean;
  reason?: string;
  message?: string;
  instructionId?: string;
  version?: number;
  fileName?: string;
  fileSizeBytes?: number;
  createdAt?: string | null;
}

interface ProductReadiness {
  status: "NO_FILES" | "PARTIALLY_PREPARED" | "READY_FOR_PUBLICATION" | "PUBLISHED" | string;
  totalVariants: number;
  preparedVariants: number;
  uploadedVariants?: number;
  missingVariants: number;
  completionPercent: number;
  a4Summary?: FormatSummary;
  plotterSummary?: FormatSummary;
  instructionStatus?: InstructionReadinessStatus;
  blockingReasons?: Array<{ code: string; message: string }>;
  isReadyForSale?: boolean;
  matrix: CompletenessRow[];
}

interface ProductTechnicalDrawingItem {
  id: string;
  productId: string;
  imageUrl: string;
  title: string;
  viewType: "FRONT" | "BACK" | "SIDE" | "DETAIL" | "CONSTRUCTION" | string;
  description: string | null;
  displayOrder: number;
  annotationsJson?: any;
  version?: number;
  status?: string;
  compositeImageUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ProductStorageDetails {
  id: string;
  title: string;
  slug: string;
  basePrice: number;
  bundlePrice: number | null;
  hasBundleOption: boolean;
  isActive: boolean;
  readinessStatus?: string;
  readiness?: ProductReadiness;
  technicalDrawingUrl: string | null;
  videoUrl: string | null;
  category: { id: string; title: string; slug: string };
  images: ProductImage[];
  variants: ProductVariant[];
  instructions?: ProductInstructionItem[];
  models3d?: ProductModel3DItem[];
  technicalDrawings?: ProductTechnicalDrawingItem[];
}

export interface BulkFileItem {
  id: string;
  file: File;
  fileName: string;
  fileSizeBytes: number;
  status:
    | "READY"
    | "WRONG_FILENAME"
    | "UNKNOWN_VARIANT"
    | "DUPLICATE"
    | "INVALID_PDF"
    | "ALREADY_EXISTS";
  statusText?: string;
  matchedVariant?: ProductVariant;
  expectedFileName?: string;
  allowOverwrite: boolean;
  serverResult?: {
    status: "SUCCESS" | "REJECTED";
    versionNumber?: number;
    errorCode?: string;
    errorMessage?: string;
  };
}

export default function ProductFilesPage({
  params,
}: {
  params?: { id: string };
}) {
  const routeParams = useParams();
  const searchParams = useSearchParams();
  const productId = (routeParams?.id as string) || (params as any)?.id || "";
  const tabQuery = searchParams?.get("tab");

  const [product, setProduct] = useState<ProductStorageDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"patterns" | "images" | "instructions" | "drawings" | "3d">(
    tabQuery === "images"
      ? "images"
      : tabQuery === "instructions"
      ? "instructions"
      : tabQuery === "drawings"
      ? "drawings"
      : tabQuery === "3d"
      ? "3d"
      : "patterns"
  );

  useEffect(() => {
    const tab = searchParams?.get("tab");
    if (tab === "images" || tab === "instructions" || tab === "patterns" || tab === "drawings" || tab === "3d") {
      setActiveTab(tab as any);
    }
  }, [searchParams]);

  // Matrix Filter State
  const [fileFilter, setFileFilter] = useState<"ALL" | "MISSING" | "HAS_FILE">("ALL");
  const [formatFilter, setFormatFilter] = useState<string>("ALL");
  const [heightFilter, setHeightFilter] = useState<string>("ALL");

  // Состояние загрузки изображения
  const [imageUploadType, setImageUploadType] = useState<"file" | "url">("file");
  const [imageFileBase64, setImageFileBase64] = useState<string>("");
  const [imageFileName, setImageFileName] = useState<string>("");
  const [imageContentType, setImageContentType] = useState<string>("");
  const [imageUrlInput, setImageUrlInput] = useState<string>("");
  const [imageIsCover, setImageIsCover] = useState<boolean>(false);
  const [isUploadingImage, setIsUploadingImage] = useState<boolean>(false);
  const [imageMessage, setImageMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Состояние модального окна загрузки PDF
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [pdfUploadType, setPdfUploadType] = useState<"file" | "url">("file");
  const [pdfFileBase64, setPdfFileBase64] = useState<string>("");
  const [pdfFileName, setPdfFileName] = useState<string>("");
  const [pdfUrlInput, setPdfUrlInput] = useState<string>("");
  const [pdfChangelog, setPdfChangelog] = useState<string>("");
  const [isUploadingPdf, setIsUploadingPdf] = useState<boolean>(false);
  const [pdfMessage, setPdfMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [downloadingVersionId, setDownloadingVersionId] = useState<string | null>(null);
  const [verifyingVersionId, setVerifyingVersionId] = useState<string | null>(null);

  // Состояние массовой загрузки (Bulk Upload - Stage 5.6)
  const [bulkFiles, setBulkFiles] = useState<BulkFileItem[]>([]);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isBulkUploading, setIsBulkUploading] = useState<boolean>(false);
  const [bulkChangelog, setBulkChangelog] = useState<string>("");
  const [bulkReport, setBulkReport] = useState<{
    total: number;
    successful: number;
    failed: number;
  } | null>(null);

  // Состояние инструкций по пошиву (Stage 5.23)
  const [instructionTitle, setInstructionTitle] = useState<string>("Инструкция по пошиву и сборке модели");
  const [instructionFileBase64, setInstructionFileBase64] = useState<string>("");
  const [instructionFileName, setInstructionFileName] = useState<string>("");
  const [instructionFileSize, setInstructionFileSize] = useState<number>(0);
  const [isUploadingInstruction, setIsUploadingInstruction] = useState<boolean>(false);
  const [instructionMessage, setInstructionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [testingInstructionId, setTestingInstructionId] = useState<string | null>(null);
  const [togglingInstructionId, setTogglingInstructionId] = useState<string | null>(null);
  const [deactivatingInstructionId, setDeactivatingInstructionId] = useState<string | null>(null);

  // Состояние дифференциальных цен (Stage 5.25)
  const [priceModalVariant, setPriceModalVariant] = useState<ProductVariant | null>(null);
  const [priceInputValue, setPriceInputValue] = useState<string>("");
  const [isSavingPrice, setIsSavingPrice] = useState<boolean>(false);
  const [priceError, setPriceError] = useState<string | null>(null);

  const [isFormatPriceModalOpen, setIsFormatPriceModalOpen] = useState<boolean>(false);
  const [selectedFormatForPricing, setSelectedFormatForPricing] = useState<string>("");
  const [formatPriceInputValue, setFormatPriceInputValue] = useState<string>("");
  const [isSavingFormatPrices, setIsSavingFormatPrices] = useState<boolean>(false);
  const [formatPriceError, setFormatPriceError] = useState<string | null>(null);
  const [autoCanonicalRename, setAutoCanonicalRename] = useState<boolean>(true);

  // Состояние 3D-моделей (Stage 7)
  const [models3dList, setModels3dList] = useState<ProductModel3DItem[]>([]);
  const [model3dTitle, setModel3dTitle] = useState<string>("3D-примерка базовой посадки");
  const [model3dSampleSize, setModel3dSampleSize] = useState<string>("44 / 170-176");
  const [model3dColorName, setModel3dColorName] = useState<string>("");
  const [model3dDescription, setModel3dDescription] = useState<string>("");
  const [model3dVariantId, setModel3dVariantId] = useState<string>("");
  const [model3dIsPublished, setModel3dIsPublished] = useState<boolean>(true);
  const [model3dIsDemo, setModel3dIsDemo] = useState<boolean>(false);
  const [replacingModelId, setReplacingModelId] = useState<string | null>(null);
  const [model3dFileBase64, setModel3dFileBase64] = useState<string>("");
  const [model3dFileName, setModel3dFileName] = useState<string>("");
  const [model3dFileSize, setModel3dFileSize] = useState<number>(0);
  const [model3dPosterBase64, setModel3dPosterBase64] = useState<string>("");
  const [model3dPosterFileName, setModel3dPosterFileName] = useState<string>("");
  const [isUploadingModel3d, setIsUploadingModel3d] = useState<boolean>(false);
  const [model3dMessage, setModel3dMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [previewingModel3d, setPreviewingModel3d] = useState<ProductModel3DItem | null>(null);
  const [togglingModelId, setTogglingModelId] = useState<string | null>(null);
  const [deletingModelId, setDeletingModelId] = useState<string | null>(null);

  // Состояние технических чертежей (Stage 7 & 7.1)
  const [technicalDrawingsList, setTechnicalDrawingsList] = useState<ProductTechnicalDrawingItem[]>([]);
  const [editingCadDrawing, setEditingCadDrawing] = useState<ProductTechnicalDrawingItem | null>(null);
  const [drawingTitle, setDrawingTitle] = useState<string>("");
  const [drawingViewType, setDrawingViewType] = useState<string>("FRONT");
  const [drawingDescription, setDrawingDescription] = useState<string>("");
  const [drawingDisplayOrder, setDrawingDisplayOrder] = useState<number>(1);
  const [drawingUploadType, setDrawingUploadType] = useState<"file" | "url">("file");
  const [drawingFileBase64, setDrawingFileBase64] = useState<string>("");
  const [drawingFileName, setDrawingFileName] = useState<string>("");
  const [drawingContentType, setDrawingContentType] = useState<string>("");
  const [drawingUrlInput, setDrawingUrlInput] = useState<string>("");
  const [isUploadingDrawing, setIsUploadingDrawing] = useState<boolean>(false);
  const [drawingMessage, setDrawingMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [deletingDrawingId, setDeletingDrawingId] = useState<string | null>(null);

  // Unique formats for bulk price setting (Stage 5.25)
  const variants = product?.variants || [];
  const uniqueFormats = useMemo(() => {
    const map = new Map<string, { id: string; code: string; label?: string }>();
    variants.forEach((v) => {
      if (v.format && !map.has(v.format.id)) {
        map.set(v.format.id, v.format);
      }
    });
    return Array.from(map.values());
  }, [variants]);

  const handleSaveVariantPrice = async (variantId: string, price: number | null) => {
    setIsSavingPrice(true);
    setPriceError(null);
    try {
      const res = await api.patch<{ success: boolean; data: any }>(
        `/api/v1/admin/products/${productId}/variants/${variantId}/price`,
        { price }
      );
      if (res.success) {
        setPriceModalVariant(null);
        await fetchDetails();
      }
    } catch (err: any) {
      setPriceError(err?.message || "Ошибка при сохранении цены варианта");
    } finally {
      setIsSavingPrice(false);
    }
  };

  const handleSaveFormatPrices = async (formatId: string, price: number | null) => {
    setIsSavingFormatPrices(true);
    setFormatPriceError(null);
    try {
      const res = await api.patch<{ success: boolean; data: any }>(
        `/api/v1/admin/products/${productId}/variants/prices-by-format`,
        { formatId, price }
      );
      if (res.success) {
        setIsFormatPriceModalOpen(false);
        await fetchDetails();
      }
    } catch (err: any) {
      setFormatPriceError(err?.message || "Ошибка при сохранении цен по формату");
    } finally {
      setIsSavingFormatPrices(false);
    }
  };

  const fetchDetails = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.get<{ success: boolean; data: ProductStorageDetails }>(
        `/api/v1/admin/storage/products/${productId}`
      );
      if (res.success && res.data) {
        setProduct(res.data);
        if (res.data.models3d) setModels3dList(res.data.models3d);
        if (res.data.technicalDrawings) setTechnicalDrawingsList(res.data.technicalDrawings);
      }
    } catch (err: any) {
      setError(err?.message || "Не удалось загрузить данные выкройки");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [productId]);

  // Обработка выбора изображения с диска
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setImageMessage({ type: "error", text: "Разрешены только форматы JPG, PNG и WebP" });
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setImageMessage({ type: "error", text: "Размер файла не должен превышать 10 МБ" });
      return;
    }

    setImageFileName(file.name);
    setImageContentType(file.type);

    const reader = new FileReader();
    reader.onload = (event) => {
      setImageFileBase64(event.target?.result as string);
      setImageMessage(null);
    };
    reader.readAsDataURL(file);
  };

  // Обработка выбора файла инструкции (Stage 5.23)
  const handleInstructionFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setInstructionMessage({ type: "error", text: "Разрешены только документы в формате PDF" });
      return;
    }

    if (file.size > 30 * 1024 * 1024) {
      setInstructionMessage({ type: "error", text: "Размер файла не должен превышать 30 МБ" });
      return;
    }

    setInstructionFileName(file.name);
    setInstructionFileSize(file.size);
    setInstructionMessage(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      setInstructionFileBase64(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Загрузка / замена инструкции
  const handleUploadInstruction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instructionFileBase64) {
      setInstructionMessage({ type: "error", text: "Пожалуйста, выберите PDF-файл инструкции" });
      return;
    }

    setIsUploadingInstruction(true);
    setInstructionMessage(null);

    try {
      const res = await api.post<{ success: boolean; message: string }>(
        "/api/v1/admin/storage/upload-instruction",
        {
          productId,
          title: instructionTitle.trim() || "Инструкция по пошиву",
          fileBase64: instructionFileBase64,
          fileName: instructionFileName,
          contentType: "application/pdf",
        }
      );

      if (res.success) {
        setInstructionMessage({ type: "success", text: res.message || "Инструкция успешно сохранена!" });
        setInstructionFileBase64("");
        setInstructionFileName("");
        setInstructionFileSize(0);
        await fetchDetails();
      }
    } catch (err: any) {
      setInstructionMessage({ type: "error", text: err?.message || "Ошибка при сохранении инструкции" });
    } finally {
      setIsUploadingInstruction(false);
    }
  };

  // Переключение активности инструкции
  const handleToggleInstructionActive = async (instructionId: string) => {
    setTogglingInstructionId(instructionId);
    try {
      await api.patch(`/api/v1/admin/storage/instructions/${instructionId}/toggle-active`, {});
      await fetchDetails();
    } catch (err: any) {
      alert(`Ошибка: ${err?.message || "Не удалось изменить статус инструкции"}`);
    } finally {
      setTogglingInstructionId(null);
    }
  };

  // Тестовое скачивание инструкции администратором
  const handleTestDownloadInstruction = async (instructionId: string) => {
    setTestingInstructionId(instructionId);
    try {
      const res = await api.get<{ success: boolean; data: { downloadUrl: string; fileName: string } }>(
        `/api/v1/admin/storage/instructions/${instructionId}/download-test`
      );
      if (res.success && res.data?.downloadUrl) {
        window.open(res.data.downloadUrl, "_blank");
      }
    } catch (err: any) {
      alert(`Ошибка ссылки: ${err?.message || "Не удалось сгенерировать ссылку для скачивания"}`);
    } finally {
      setTestingInstructionId(null);
    }
  };

  // Безопасная деактивация инструкции
  const handleDeactivateInstruction = async (instructionId: string) => {
    if (!window.confirm("Деактивировать эту версию инструкции? Файл останется в архиве, но станет недоступным для покупателей.")) {
      return;
    }
    setDeactivatingInstructionId(instructionId);
    try {
      await api.delete(`/api/v1/admin/storage/instructions/${instructionId}`);
      await fetchDetails();
    } catch (err: any) {
      alert(`Ошибка: ${err?.message || "Не удалось деактивировать инструкцию"}`);
    } finally {
      setDeactivatingInstructionId(null);
    }
  };

  // Отправка нового фото в S3
  const handleUploadImageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setImageMessage(null);
    setIsUploadingImage(true);

    try {
      const payload: any = {
        productId,
        isCover: imageIsCover,
      };

      if (imageUploadType === "file") {
        if (!imageFileBase64) {
          throw new Error("Пожалуйста, выберите файл изображения на компьютере");
        }
        payload.fileBase64 = imageFileBase64;
        payload.fileName = imageFileName;
        payload.contentType = imageContentType;
      } else {
        if (!imageUrlInput.trim()) {
          throw new Error("Пожалуйста, введите корректный URL изображения");
        }
        payload.url = imageUrlInput.trim();
      }

      await api.post("/api/v1/admin/storage/upload-image", payload);

      setImageMessage({ type: "success", text: "Изображение успешно загружено в хранилище!" });
      setImageFileBase64("");
      setImageFileName("");
      setImageUrlInput("");
      setImageIsCover(false);

      await fetchDetails();
    } catch (err: any) {
      setImageMessage({ type: "error", text: err?.message || "Ошибка загрузки изображения" });
    } finally {
      setIsUploadingImage(false);
    }
  };

  // Удаление фото
  const handleDeleteImage = async (imageId: string) => {
    if (!confirm("Вы уверены, что хотите удалить это фото из хранилища и каталога?")) return;
    try {
      await api.delete(`/api/v1/admin/storage/images/${imageId}`);
      await fetchDetails();
    } catch (err: any) {
      alert(`Ошибка удаления: ${err?.message || "Действие отклонено"}`);
    }
  };

  // Назначение обложки
  const handleSetCover = async (imageId: string) => {
    try {
      await api.patch(`/api/v1/admin/storage/images/${imageId}/cover`, {});
      await fetchDetails();
    } catch (err: any) {
      alert(`Ошибка назначения обложки: ${err?.message || "Действие отклонено"}`);
    }
  };

  // ==========================================
  // HANDLERS: 3D-МОДЕЛИ (STAGE 7)
  // ==========================================
  const handleModel3dFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".glb")) {
      setModel3dMessage({ type: "error", text: "Разрешены только двоичные файлы 3D-моделей формата .glb" });
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setModel3dMessage({ type: "error", text: "Размер 3D-модели не должен превышать 50 МБ" });
      return;
    }

    setModel3dFileName(file.name);
    setModel3dFileSize(file.size);
    setModel3dMessage(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      setModel3dFileBase64(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handlePosterFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setModel3dMessage({ type: "error", text: "Для постера разрешены только изображения JPG, PNG или WebP" });
      return;
    }

    setModel3dPosterFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      setModel3dPosterBase64(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadModel3dSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!model3dFileBase64) {
      setModel3dMessage({ type: "error", text: "Пожалуйста, выберите файл .glb" });
      return;
    }

    setIsUploadingModel3d(true);
    setModel3dMessage(null);

    try {
      const payload: any = {
        productId,
        variantId: model3dVariantId || undefined,
        title: model3dTitle.trim() || "3D-модель изделия",
        description: model3dDescription.trim() || undefined,
        sampleSize: model3dSampleSize.trim() || undefined,
        colorName: model3dColorName.trim() || undefined,
        isPublished: model3dIsPublished,
        isDemo: model3dIsDemo,
        replaceModelId: replacingModelId || undefined,
        fileBase64: model3dFileBase64,
        fileName: model3dFileName,
      };

      if (model3dPosterBase64) {
        payload.posterBase64 = model3dPosterBase64;
        payload.posterFileName = model3dPosterFileName;
      }

      const res = await api.post<{ success: boolean; message: string; data: ProductModel3DItem }>(
        "/api/v1/admin/storage/upload-model-3d",
        payload
      );

      if (res.success) {
        setModel3dMessage({ type: "success", text: res.message || "3D-модель успешно проверена и загружена!" });
        setModel3dFileBase64("");
        setModel3dFileName("");
        setModel3dFileSize(0);
        setModel3dPosterBase64("");
        setModel3dPosterFileName("");
        setReplacingModelId(null);
        setModel3dIsDemo(false);
        await fetchDetails();
      }
    } catch (err: any) {
      setModel3dMessage({ type: "error", text: err?.message || "Ошибка загрузки 3D-модели" });
    } finally {
      setIsUploadingModel3d(false);
    }
  };

  const handleTogglePublishModel3d = async (model: ProductModel3DItem) => {
    setTogglingModelId(model.id);
    try {
      await api.patch(`/api/v1/admin/storage/models-3d/${model.id}`, {
        isPublished: !model.isPublished,
      });
      await fetchDetails();
    } catch (err: any) {
      alert(`Ошибка: ${err?.message || "Не удалось изменить статус публикации 3D-модели"}`);
    } finally {
      setTogglingModelId(null);
    }
  };

  const handleDeleteModel3d = async (modelId: string) => {
    if (!window.confirm("Удалить эту 3D-модель из хранилища и каталога?")) return;
    setDeletingModelId(modelId);
    try {
      await api.delete(`/api/v1/admin/storage/models-3d/${modelId}`);
      await fetchDetails();
    } catch (err: any) {
      alert(`Ошибка удаления: ${err?.message || "Не удалось удалить 3D-модель"}`);
    } finally {
      setDeletingModelId(null);
    }
  };

  // ==========================================
  // HANDLERS: ТЕХНИЧЕСКИЕ ЧЕРТЕЖИ (STAGE 7)
  // ==========================================
  const handleDrawingFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type)) {
      setDrawingMessage({ type: "error", text: "Разрешены форматы PNG, JPG, WebP или PDF" });
      return;
    }

    setDrawingFileName(file.name);
    setDrawingContentType(file.type);
    setDrawingMessage(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      setDrawingFileBase64(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadDrawingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUploadingDrawing(true);
    setDrawingMessage(null);

    try {
      const payload: any = {
        productId,
        title: drawingTitle.trim() || "Технический чертеж (CAD)",
        viewType: drawingViewType,
        description: drawingDescription.trim() || undefined,
        displayOrder: Number(drawingDisplayOrder) || 0,
      };

      if (drawingUploadType === "file") {
        if (!drawingFileBase64) {
          throw new Error("Пожалуйста, выберите файл чертежа");
        }
        payload.fileBase64 = drawingFileBase64;
        payload.fileName = drawingFileName;
        payload.contentType = drawingContentType;
      } else {
        if (!drawingUrlInput.trim()) {
          throw new Error("Пожалуйста, введите URL чертежа");
        }
        payload.url = drawingUrlInput.trim();
      }

      const res = await api.post<{ success: boolean; message: string; data: ProductTechnicalDrawingItem }>(
        "/api/v1/admin/storage/upload-technical-drawing",
        payload
      );

      if (res.success) {
        setDrawingMessage({ type: "success", text: res.message || "Чертеж успешно сохранен!" });
        setDrawingFileBase64("");
        setDrawingFileName("");
        setDrawingUrlInput("");
        setDrawingTitle("");
        setDrawingDescription("");
        await fetchDetails();
      }
    } catch (err: any) {
      setDrawingMessage({ type: "error", text: err?.message || "Ошибка загрузки чертежа" });
    } finally {
      setIsUploadingDrawing(false);
    }
  };

  const handleDeleteDrawing = async (drawingId: string) => {
    if (!window.confirm("Удалить этот технический чертеж?")) return;
    setDeletingDrawingId(drawingId);
    try {
      await api.delete(`/api/v1/admin/storage/technical-drawings/${drawingId}`);
      await fetchDetails();
    } catch (err: any) {
      alert(`Ошибка удаления: ${err?.message || "Не удалось удалить чертеж"}`);
    } finally {
      setDeletingDrawingId(null);
    }
  };

  // Обработка выбора PDF с диска
  const handlePdfFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setPdfMessage({ type: "error", text: "Разрешены только файлы формата PDF (.pdf)" });
      return;
    }

    if (file.size > 30 * 1024 * 1024) {
      setPdfMessage({ type: "error", text: "Размер файла не должен превышать 30 МБ" });
      return;
    }

    setPdfFileName(file.name);

    const expectedName = (product && selectedVariant)
      ? `${product.slug}-${selectedVariant.size?.code}-${selectedVariant.height?.code}-${selectedVariant.format?.code}.pdf`
      : "";

    if (expectedName && file.name.trim().toLowerCase() !== expectedName.toLowerCase() && !autoCanonicalRename) {
      setPdfMessage({
        type: "error",
        text: `Несоответствие имени файла! Выбран "${file.name}", но для этого варианта требуется "${expectedName}". Включите автопереименование или назовите файл по стандарту.`
      });
    } else {
      setPdfMessage(null);
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setPdfFileBase64(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Отправка PDF в приватный S3 бакет
  const handleUploadPdfSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVariant || !product) return;

    setPdfMessage(null);
    setIsUploadingPdf(true);

    const expectedName = `${product.slug}-${selectedVariant.size?.code}-${selectedVariant.height?.code}-${selectedVariant.format?.code}.pdf`;

    try {
      const payload: any = {
        variantId: selectedVariant.id,
        productId,
        changelog: pdfChangelog.trim() || undefined,
      };

      if (pdfUploadType === "file") {
        if (!pdfFileBase64) {
          throw new Error("Пожалуйста, выберите файл PDF на компьютере");
        }
        const effectiveName = autoCanonicalRename ? expectedName : pdfFileName.trim();
        if (effectiveName.toLowerCase() !== expectedName.toLowerCase()) {
          throw new Error(`Имя файла "${pdfFileName}" не соответствует выбранному варианту SKU (${selectedVariant.sku}). Ожидалось: "${expectedName}". Загрузка отклонена.`);
        }
        payload.fileBase64 = pdfFileBase64;
        payload.fileName = effectiveName;
        payload.contentType = "application/pdf";
      } else {
        if (!pdfUrlInput.trim()) {
          throw new Error("Пожалуйста, введите URL для скачивания PDF");
        }
        const urlFileName = pdfUrlInput.trim().split("/").pop()?.split("?")[0] || "";
        const effectiveName = autoCanonicalRename ? expectedName : urlFileName;
        if (effectiveName.toLowerCase() !== expectedName.toLowerCase()) {
          throw new Error(`Имя файла в URL "${urlFileName}" не соответствует ожидаемому "${expectedName}".`);
        }
        payload.url = pdfUrlInput.trim();
        payload.fileName = effectiveName;
      }

      await api.post("/api/v1/admin/storage/upload-pattern", payload);

      setPdfMessage({ type: "success", text: "PDF-выкройка успешно загружена в защищенное хранилище!" });
      setTimeout(() => {
        setSelectedVariant(null);
        setPdfFileBase64("");
        setPdfFileName("");
        setPdfUrlInput("");
        setPdfChangelog("");
        setPdfMessage(null);
      }, 1400);

      await fetchDetails();
    } catch (err: any) {
      setPdfMessage({ type: "error", text: err?.message || "Ошибка загрузки PDF" });
    } finally {
      setIsUploadingPdf(false);
    }
  };

  // Тестовое скачивание PDF администратором
  const handleTestDownload = async (variantId: string, versionId: string) => {
    setDownloadingVersionId(versionId);
    try {
      const res = await api.get<{ success: boolean; data: { downloadUrl: string } }>(
        `/api/v1/admin/storage/variants/${variantId}/files/${versionId}/download-test`
      );
      if (res.success && res.data?.downloadUrl) {
        window.open(res.data.downloadUrl, "_blank");
      }
    } catch (err: any) {
      alert(`Ошибка получения ссылки: ${err?.message || "Действие отклонено"}`);
    } finally {
      setDownloadingVersionId(null);
    }
  };

  // Удаление версии PDF
  const handleDeleteFileVersion = async (variantId: string, versionId: string) => {
    if (!confirm("Удалить этот PDF-файл из защищенного хранилища?")) return;
    try {
      await api.delete(`/api/v1/admin/storage/variants/${variantId}/files/${versionId}`);
      await fetchDetails();
    } catch (err: any) {
      alert(`Ошибка удаления: ${err?.message || "Действие отклонено"}`);
    }
  };

  // Верификация масштаба печати и калибровочного квадрата администратором (P0-3)
  const handleToggleVerifyPattern = async (variantId: string, versionId: string, currentVerified: boolean) => {
    const nextVerified = !currentVerified;
    const promptMsg = nextVerified
      ? "Подтвердить масштаб 100% и правильность калибровочного квадрата (10x10 см / 5x5 см) для этого файла?"
      : "Отозвать верификацию файла? Вариант будет заблокирован от покупки до повторной проверки.";
    if (!confirm(promptMsg)) return;

    setVerifyingVersionId(versionId);
    try {
      const res = await api.patch<{ success: boolean; data: any; message: string }>(
        `/api/v1/admin/storage/variants/${variantId}/files/${versionId}/verify`,
        {
          isVerified: nextVerified,
          verificationNote: nextVerified
            ? "Масштаб 100% и калибровочный квадрат проверены администратором"
            : "Верификация отозвана для повторной проверки",
        }
      );
      if (res.success) {
        await fetchDetails();
      }
    } catch (err: any) {
      alert(`Ошибка верификации: ${err?.message || "Действие отклонено"}`);
    } finally {
      setVerifyingVersionId(null);
    }
  };

  // ---------------------------------------------------------------------------
  // МАССОВАЯ ЗАГРУЗКА (BULK PDF UPLOAD — STAGE 5.6)
  // ---------------------------------------------------------------------------

  const analyzeAndAddFiles = (incomingFiles: FileList | File[]) => {
    if (!product) return;
    const filesArray = Array.from(incomingFiles);
    if (filesArray.length === 0) return;

    setBulkReport(null);

    const existingNames = new Set(bulkFiles.map((b) => b.fileName));
    const newItems: BulkFileItem[] = [];

    const currentBatchNames = new Set<string>();
    const currentBatchVariantIds = new Set<string>();

    for (let i = 0; i < filesArray.length; i++) {
      const file = filesArray[i];
      const fileName = file.name.trim();
      const id = `${fileName}_${Date.now()}_${i}`;

      // 1. Проверка формата и размера
      const isPdfExt = fileName.toLowerCase().endsWith(".pdf");
      const isZeroBytes = file.size === 0;
      const isTooLarge = file.size > 30 * 1024 * 1024;

      if (!isPdfExt) {
        newItems.push({
          id,
          file,
          fileName,
          fileSizeBytes: file.size,
          status: "INVALID_PDF",
          statusText: "Файл не является PDF (.pdf)",
          allowOverwrite: false,
        });
        continue;
      }

      if (isZeroBytes) {
        newItems.push({
          id,
          file,
          fileName,
          fileSizeBytes: file.size,
          status: "INVALID_PDF",
          statusText: "Пустой файл (0 байт)",
          allowOverwrite: false,
        });
        continue;
      }

      if (isTooLarge) {
        newItems.push({
          id,
          file,
          fileName,
          fileSizeBytes: file.size,
          status: "INVALID_PDF",
          statusText: "Превышен лимит 30 МБ",
          allowOverwrite: false,
        });
        continue;
      }

      // 2. Проверка дубликатов в очереди
      if (existingNames.has(fileName) || currentBatchNames.has(fileName)) {
        newItems.push({
          id,
          file,
          fileName,
          fileSizeBytes: file.size,
          status: "DUPLICATE",
          statusText: "Дубликат имени файла в списке",
          allowOverwrite: false,
        });
        continue;
      }
      currentBatchNames.add(fileName);

      // 3. Проверка соответствия слагу товара
      if (!fileName.toLowerCase().startsWith(product.slug.toLowerCase() + "-")) {
        newItems.push({
          id,
          file,
          fileName,
          fileSizeBytes: file.size,
          status: "WRONG_FILENAME",
          statusText: `Не начинается со слага "${product.slug}"`,
          allowOverwrite: false,
        });
        continue;
      }

      // 4. Поиск соответствующего варианта в каталоге
      const matchedVariant = product.variants?.find((v) => {
        const expectedName = `${product.slug}-${v.size?.code}-${v.height?.code}-${v.format?.code}.pdf`;
        return expectedName.toLowerCase() === fileName.toLowerCase();
      });

      if (!matchedVariant) {
        newItems.push({
          id,
          file,
          fileName,
          fileSizeBytes: file.size,
          status: "UNKNOWN_VARIANT",
          statusText: "Размер, рост или формат не найден среди вариантов товара",
          allowOverwrite: false,
        });
        continue;
      }

      // 5. Проверка повторной привязки к одному и тому же варианту
      if (currentBatchVariantIds.has(matchedVariant.id)) {
        newItems.push({
          id,
          file,
          fileName,
          fileSizeBytes: file.size,
          status: "DUPLICATE",
          statusText: `Повторная привязка к SKU "${matchedVariant.sku}"`,
          matchedVariant,
          allowOverwrite: false,
        });
        continue;
      }
      currentBatchVariantIds.add(matchedVariant.id);

      // 6. Проверка наличия существующего файла (ALREADY_EXISTS)
      const patternFile =
        matchedVariant.digitalFiles?.find((f) => f.fileType === "PATTERN" && f.isActive) ||
        matchedVariant.digitalFiles?.[0];
      const existingVersion = patternFile?.versions?.[0];

      const expectedFileName = `${product.slug}-${matchedVariant.size?.code}-${matchedVariant.height?.code}-${matchedVariant.format?.code}.pdf`;

      if (existingVersion) {
        newItems.push({
          id,
          file,
          fileName,
          fileSizeBytes: file.size,
          status: "ALREADY_EXISTS",
          statusText: `Уже загружена v${existingVersion.versionNumber}`,
          matchedVariant,
          expectedFileName,
          allowOverwrite: false,
        });
      } else {
        newItems.push({
          id,
          file,
          fileName,
          fileSizeBytes: file.size,
          status: "READY",
          statusText: "Готов к загрузке",
          matchedVariant,
          expectedFileName,
          allowOverwrite: false,
        });
      }
    }

    setBulkFiles((prev) => [...prev, ...newItems]);
  };

  const handleRemoveBulkFile = (id: string) => {
    setBulkFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleToggleItemOverwrite = (id: string) => {
    setBulkFiles((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, allowOverwrite: !item.allowOverwrite } : item
      )
    );
  };

  const handleToggleAllOverwrite = (checked: boolean) => {
    setBulkFiles((prev) =>
      prev.map((item) =>
        item.status === "ALREADY_EXISTS" ? { ...item, allowOverwrite: checked } : item
      )
    );
  };

  const handleClearBulkList = () => {
    setBulkFiles([]);
    setBulkReport(null);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      analyzeAndAddFiles(e.dataTransfer.files);
    }
  };

  const readFileAsBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as string);
      reader.onerror = () => reject(new Error("Ошибка чтения файла"));
      reader.readAsDataURL(file);
    });
  };

  const handleStartBulkUpload = async () => {
    if (!product) return;

    // В партию включаются файлы READY и подтвержденные ALREADY_EXISTS
    const validItems = bulkFiles.filter(
      (item) => item.status === "READY" || (item.status === "ALREADY_EXISTS" && item.allowOverwrite)
    );

    if (validItems.length === 0) {
      alert("Нет готовых к отправке файлов. Ошибочные файлы не будут загружены.");
      return;
    }

    if (validItems.length > 50) {
      alert("В одной партии разрешено максимум 50 файлов. Удалите часть файлов.");
      return;
    }

    const MAX_BATCH_TOTAL_BYTES = 150 * 1024 * 1024; // 150 МБ суммарно на партию
    const MAX_CHUNK_RAW_BYTES = 35 * 1024 * 1024; // 35 МБ raw (~47 МБ Base64 JSON) < 55 МБ Fastify bodyLimit
    const totalBatchBytes = validItems.reduce((sum, item) => sum + item.file.size, 0);
    if (totalBatchBytes > MAX_BATCH_TOTAL_BYTES) {
      alert(
        `Суммарный размер партии (${Math.round(totalBatchBytes / (1024 * 1024))} МБ) превышает лимит 150 МБ.`
      );
      return;
    }

    setIsBulkUploading(true);
    setBulkReport(null);

    try {
      // Разбиваем партию на последовательные чанки <= 35 МБ raw (<= ~47 МБ Base64 JSON),
      // чтобы безопасно поддерживать партии до 150 МБ при ограниченном Fastify bodyLimit (55 МБ)
      const chunks: typeof validItems[] = [];
      let currentChunk: typeof validItems = [];
      let currentChunkBytes = 0;

      for (const item of validItems) {
        if (currentChunk.length > 0 && currentChunkBytes + item.file.size > MAX_CHUNK_RAW_BYTES) {
          chunks.push(currentChunk);
          currentChunk = [];
          currentChunkBytes = 0;
        }
        currentChunk.push(item);
        currentChunkBytes += item.file.size;
      }
      if (currentChunk.length > 0) {
        chunks.push(currentChunk);
      }

      let aggTotal = 0;
      let aggSuccessful = 0;
      let aggFailed = 0;
      const aggResults: Array<{
        fileName: string;
        variantId?: string;
        sku?: string;
        status: "SUCCESS" | "REJECTED";
        versionNumber?: number;
        errorCode?: string;
        errorMessage?: string;
      }> = [];

      for (const chunk of chunks) {
        const uploadPayloadItems = await Promise.all(
          chunk.map(async (item) => {
            const base64 = await readFileAsBase64(item.file);
            return {
              fileName: item.expectedFileName || item.fileName,
              fileBase64: base64,
              variantId: item.matchedVariant?.id,
              allowOverwrite: item.allowOverwrite,
              changelog: bulkChangelog.trim() || undefined,
            };
          })
        );

        const res = await api.post<{
          success: boolean;
          data: {
            total: number;
            successful: number;
            failed: number;
            results: typeof aggResults;
          };
        }>("/api/v1/admin/storage/upload-patterns-bulk", {
          productId: product.id,
          items: uploadPayloadItems,
        });

        if (res.success && res.data) {
          aggTotal += res.data.total;
          aggSuccessful += res.data.successful;
          aggFailed += res.data.failed;
          aggResults.push(...res.data.results);
        }
      }

      if (aggTotal > 0) {
        setBulkReport({
          total: aggTotal,
          successful: aggSuccessful,
          failed: aggFailed,
        });

        const serverResultsMap = new Map<string, any>();
        for (const r of aggResults) {
          serverResultsMap.set(r.fileName, r);
        }

        setBulkFiles((prev) =>
          prev.map((item) => {
            const serverRes = serverResultsMap.get(item.expectedFileName || item.fileName) || serverResultsMap.get(item.fileName);
            if (serverRes) {
              return {
                ...item,
                serverResult: serverRes,
              };
            }
            return item;
          })
        );

        await fetchDetails();
      }
    } catch (err: any) {
      alert(`Ошибка массовой загрузки: ${err?.message || "Действие отклонено"}`);
    } finally {
      setIsBulkUploading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-12 text-center text-xs text-atelier-muted space-y-2">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto text-brand-700" />
        <p>Загрузка менеджера файлов и матрицы вариантов...</p>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="p-8 max-w-xl mx-auto text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
        <div className="text-red-800 font-semibold">{error || "Выкройка не найдена"}</div>
        <Link href="/admin/products">
          <Button variant="outline" size="sm">Вернуться к списку выкроек</Button>
        </Link>
      </div>
    );
  }

  // Bundle Completeness Analysis
  const totalVariants = variants.length;
  const variantsWithFile = variants.filter((v) => {
    const file = v.digitalFiles?.find((f) => f.fileType === "PATTERN" && f.isActive) || v.digitalFiles?.[0];
    return !!file?.versions?.[0];
  });
  const variantsMissingFile = variants.filter((v) => {
    const file = v.digitalFiles?.find((f) => f.fileType === "PATTERN" && f.isActive) || v.digitalFiles?.[0];
    return !file?.versions?.[0];
  });

  const isBundleComplete = totalVariants > 0 && variantsMissingFile.length === 0;
  const bundleCompletionPercent = totalVariants > 0
    ? Math.round((variantsWithFile.length / totalVariants) * 100)
    : 0;

  // Filtered variants for table
  const filteredVariants = variants.filter((v) => {
    const file = v.digitalFiles?.find((f) => f.fileType === "PATTERN" && f.isActive) || v.digitalFiles?.[0];
    const hasFile = !!file?.versions?.[0];

    if (fileFilter === "MISSING" && hasFile) return false;
    if (fileFilter === "HAS_FILE" && !hasFile) return false;
    if (formatFilter !== "ALL" && v.format?.code !== formatFilter) return false;
    if (heightFilter !== "ALL" && v.height?.code !== heightFilter) return false;

    return true;
  });

  // Bulk upload counts (Stage 5.6)
  const readyCount = bulkFiles.filter((f) => f.status === "READY").length;
  const existsCount = bulkFiles.filter((f) => f.status === "ALREADY_EXISTS").length;
  const errorCount = bulkFiles.filter((f) =>
    ["WRONG_FILENAME", "UNKNOWN_VARIANT", "DUPLICATE", "INVALID_PDF"].includes(f.status)
  ).length;
  const confirmedCount = bulkFiles.filter(
    (f) => f.status === "ALREADY_EXISTS" && f.allowOverwrite
  ).length;
  const totalEligible = readyCount + confirmedCount;

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Шапка карточки товара */}
      <div className="bg-white border border-atelier-border rounded-sm p-4 sm:p-6 shadow-sm flex flex-col gap-4 overflow-hidden">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs mb-1">
            <Link
              href="/admin/products"
              className="text-atelier-muted hover:text-brand-950 flex items-center"
            >
              <ArrowLeft className="w-3.5 h-3.5 mr-1" />
              Каталог
            </Link>
            <span className="text-atelier-border">/</span>
            <Link
              href={`/admin/products/${productId}/edit`}
              className="text-brand-700 hover:text-brand-900 flex items-center font-medium"
            >
              <Edit2 className="w-3.5 h-3.5 mr-1" />
              Редактировать параметры
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="font-serif text-xl sm:text-2xl font-bold text-brand-950 break-words">
              {product.title}
            </h1>
            <Badge variant={product.isActive ? "success" : "neutral"} className="shrink-0">
              {product.isActive ? "Опубликована" : "В черновиках"}
            </Badge>
          </div>

          <p className="text-xs text-atelier-muted leading-relaxed break-words">
            Категория: <span className="text-brand-950 font-medium">{product.category?.title}</span> •
            Slug: <code className="bg-atelier-surface px-1.5 py-0.5 rounded text-[11px] font-mono break-all">{product.slug}</code> •
            Базовая цена: <span className="font-semibold text-brand-950">{Number(product.basePrice).toLocaleString("ru-RU")} KGS</span>
            {product.bundlePrice && (
              <> • Комплект ALL: <span className="font-semibold text-brand-950">{Number(product.bundlePrice).toLocaleString("ru-RU")} KGS</span></>
            )}
          </p>
        </div>

        {/* Переключатель вкладок */}
        <div className="flex flex-wrap gap-1 border border-atelier-border rounded-sm p-1 bg-atelier-surface w-full">
          <button
            onClick={() => setActiveTab("patterns")}
            className={`min-h-[40px] sm:min-h-0 px-3 sm:px-4 py-2 text-xs font-semibold rounded-sm transition-all flex items-center space-x-1.5 whitespace-nowrap ${
              activeTab === "patterns"
                ? "bg-white text-brand-950 shadow-sm"
                : "text-atelier-muted hover:text-brand-950"
            }`}
          >
            <FileText className="w-4 h-4 text-brand-700 shrink-0" />
            <span>PDF-выкройки ({product.readiness?.preparedVariants ?? variantsWithFile.length}/{totalVariants})</span>
          </button>
          <button
            onClick={() => setActiveTab("images")}
            className={`min-h-[40px] sm:min-h-0 px-3 sm:px-4 py-2 text-xs font-semibold rounded-sm transition-all flex items-center space-x-1.5 whitespace-nowrap ${
              activeTab === "images"
                ? "bg-white text-brand-950 shadow-sm"
                : "text-atelier-muted hover:text-brand-950"
            }`}
          >
            <ImageIcon className="w-4 h-4 text-brand-700 shrink-0" />
            <span>Фотографии ({product.images?.length || 0})</span>
          </button>
          <button
            onClick={() => setActiveTab("instructions")}
            className={`min-h-[40px] sm:min-h-0 px-3 sm:px-4 py-2 text-xs font-semibold rounded-sm transition-all flex items-center space-x-1.5 whitespace-nowrap ${
              activeTab === "instructions"
                ? "bg-white text-brand-950 shadow-sm"
                : "text-atelier-muted hover:text-brand-950"
            }`}
          >
            <BookOpen className="w-4 h-4 text-brand-700 shrink-0" />
            <span>Инструкции ({product.instructions?.length || 0})</span>
          </button>
          <button
            onClick={() => setActiveTab("drawings")}
            className={`min-h-[40px] sm:min-h-0 px-3 sm:px-4 py-2 text-xs font-semibold rounded-sm transition-all flex items-center space-x-1.5 whitespace-nowrap ${
              activeTab === "drawings"
                ? "bg-white text-brand-950 shadow-sm"
                : "text-atelier-muted hover:text-brand-950"
            }`}
          >
            <Compass className="w-4 h-4 text-brand-700 shrink-0" />
            <span>Чертежи ({technicalDrawingsList.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("3d")}
            className={`min-h-[40px] sm:min-h-0 px-3 sm:px-4 py-2 text-xs font-semibold rounded-sm transition-all flex items-center space-x-1.5 whitespace-nowrap ${
              activeTab === "3d"
                ? "bg-white text-brand-950 shadow-sm"
                : "text-atelier-muted hover:text-brand-950"
            }`}
          >
            <Box className="w-4 h-4 text-[#B77D78] shrink-0" />
            <span>3D-модели ({models3dList.length})</span>
          </button>
        </div>
      </div>

      {/* ВКЛАДКА 1: PDF-ВЫКРОЙКИ И МАТРИЦА */}
      {activeTab === "patterns" && (
        <div className="space-y-6">
          {/* STAGE 8: КАРТОЧКА ПРОИЗВОДСТВЕННОЙ ГОТОВНОСТИ */}
          <div className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-atelier-border">
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-atelier-muted">
                    Этап 8 • Производственный контроль
                  </span>
                  <span className="text-atelier-border">•</span>
                  <span className="text-[11px] text-atelier-muted font-mono">Purchase Guard v2.0</span>
                </div>
                <h2 className="font-serif text-lg font-bold text-brand-950 flex items-center gap-2">
                  <FileCheck className="w-5 h-5 text-brand-700" />
                  <span>Статус производственной готовности лекал</span>
                </h2>
                <p className="text-xs text-atelier-muted">
                  Серверная защита контролирует целостность PDF (ISO 32000-1) для каждого размера и ростовки. Покупка неполных выкроек аппаратно заблокирована.
                </p>
              </div>

              {/* Статус-бейдж */}
              <div className="shrink-0">
                {(product.readiness?.status === "NO_FILES" || (!product.readiness && variantsWithFile.length === 0)) && (
                  <div className="px-3.5 py-2 bg-rose-50 border border-rose-200 text-rose-900 rounded-sm flex items-center space-x-2 shadow-xs">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider">НЕТ ФАЙЛОВ (NO_FILES)</div>
                      <div className="text-[10px] text-rose-700">Покупка всех вариантов заблокирована на сервере</div>
                    </div>
                  </div>
                )}
                {(product.readiness?.status === "PARTIALLY_PREPARED" || (!product.readiness && variantsWithFile.length > 0 && variantsWithFile.length < totalVariants)) && (
                  <div className="px-3.5 py-2 bg-amber-50 border border-amber-300 text-amber-950 rounded-sm flex items-center space-x-2 shadow-xs">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider">НЕ ВСЕ ВАРИАНТЫ ПОДГОТОВЛЕНЫ</div>
                      <div className="text-[10px] text-amber-800">Доступны только загруженные размеры</div>
                    </div>
                  </div>
                )}
                {(product.readiness?.status === "READY_FOR_PUBLICATION" || (!product.readiness && variantsWithFile.length === totalVariants && totalVariants > 0 && !product.isActive)) && (
                  <div className="px-3.5 py-2 bg-blue-50 border border-blue-200 text-blue-950 rounded-sm flex items-center space-x-2 shadow-xs">
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider">ГОТОВ К ПУБЛИКАЦИИ</div>
                      <div className="text-[10px] text-blue-800">Все 100% файлов проверены и загружены</div>
                    </div>
                  </div>
                )}
                {(product.readiness?.status === "PUBLISHED" || (!product.readiness && variantsWithFile.length === totalVariants && totalVariants > 0 && product.isActive)) && (
                  <div className="px-3.5 py-2 bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-sm flex items-center space-x-2 shadow-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider">ОПУБЛИКОВАН И ГОТОВ</div>
                      <div className="text-[10px] text-emerald-800">Все варианты проверены и продаются</div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Метрики готовности (TASK 51: строгая серверная сводка 16 вариантов + 8 A4 + 8 Плоттер + Инструкция) */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-brand-950">
                  Прогресс готовности:{" "}
                  <span className="font-mono text-brand-700">
                    {product.readiness?.preparedVariants ?? 0}/{product.readiness?.totalVariants ?? totalVariants} вариантов проверены
                  </span>
                  {typeof product.readiness?.uploadedVariants === "number" &&
                    product.readiness.uploadedVariants > (product.readiness?.preparedVariants ?? 0) && (
                      <span className="ml-2 text-blue-700">
                        (загружено {product.readiness.uploadedVariants}, ожидают физической проверки 1:1)
                      </span>
                    )}
                </span>
                <span className="text-[11px] font-mono text-atelier-muted">
                  {product.readiness?.completionPercent ?? bundleCompletionPercent}%
                </span>
              </div>

              <div className="w-full bg-atelier-border h-2 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    (product.readiness?.completionPercent ?? bundleCompletionPercent) === 100 &&
                    product.readiness?.instructionStatus?.isAvailable
                      ? "bg-emerald-600"
                      : (product.readiness?.completionPercent ?? bundleCompletionPercent) > 0
                      ? "bg-amber-500"
                      : "bg-neutral-300"
                  }`}
                  style={{ width: `${product.readiness?.completionPercent ?? bundleCompletionPercent}%` }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-atelier-surface p-3.5 rounded-sm border border-atelier-border/60">
                  <div className="text-[11px] text-atelier-muted">Всего вариантов (сетка)</div>
                  <div className="text-xl font-serif font-bold text-brand-950 mt-1">
                    {product.readiness?.preparedVariants ?? 0} / {product.readiness?.totalVariants ?? totalVariants}
                  </div>
                  <div className="text-[10px] text-atelier-muted mt-0.5">
                    Загружено: {product.readiness?.uploadedVariants ?? variantsWithFile.length} • Проверено: {product.readiness?.preparedVariants ?? 0}
                  </div>
                </div>

                <div className="bg-atelier-surface p-3.5 rounded-sm border border-atelier-border/60">
                  <div className="text-[11px] text-atelier-muted">Формат A4 (принтер)</div>
                  <div className="text-xl font-serif font-bold text-brand-950 mt-1">
                    {product.readiness?.a4Summary?.ready ?? 0} / {product.readiness?.a4Summary?.total ?? 8}
                  </div>
                  <div className="text-[10px] text-atelier-muted mt-0.5">
                    Загружено: {product.readiness?.a4Summary?.uploaded ?? 0} • Ожидается: {product.readiness?.a4Summary?.missing ?? 8}
                  </div>
                </div>

                <div className="bg-atelier-surface p-3.5 rounded-sm border border-atelier-border/60">
                  <div className="text-[11px] text-atelier-muted">Формат PLOTTER_900</div>
                  <div className="text-xl font-serif font-bold text-brand-950 mt-1">
                    {product.readiness?.plotterSummary?.ready ?? 0} / {product.readiness?.plotterSummary?.total ?? 8}
                  </div>
                  <div className="text-[10px] text-atelier-muted mt-0.5">
                    Загружено: {product.readiness?.plotterSummary?.uploaded ?? 0} • Ожидается: {product.readiness?.plotterSummary?.missing ?? 8}
                  </div>
                </div>

                <div
                  className={`p-3.5 rounded-sm border ${
                    product.readiness?.instructionStatus?.isAvailable
                      ? "bg-emerald-50/60 border-emerald-200"
                      : "bg-rose-50/70 border-rose-200"
                  }`}
                >
                  <div className="text-[11px] font-medium text-brand-950">Инструкция по пошиву (PDF)</div>
                  <div className="text-base font-serif font-bold mt-1 flex items-center gap-1.5">
                    {product.readiness?.instructionStatus?.isAvailable ? (
                      <span className="text-emerald-900">Готова (v{product.readiness.instructionStatus.version})</span>
                    ) : (
                      <span className="text-rose-900">Отсутствует (0/1)</span>
                    )}
                  </div>
                  <div className="text-[10px] mt-0.5 text-atelier-muted">
                    {product.readiness?.instructionStatus?.isAvailable
                      ? product.readiness.instructionStatus.fileName
                      : "Обязательна для Purchase Guard"}
                  </div>
                </div>
              </div>

              {/* Причины блокировки Purchase Guard (backend-driven) */}
              {product.readiness?.blockingReasons && product.readiness.blockingReasons.length > 0 && (
                <div className="bg-rose-50/70 border border-rose-200 rounded-sm p-3.5 space-y-1.5">
                  <div className="text-xs font-bold text-rose-950 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Причины блокировки Purchase Guard (серверная проверка):</span>
                  </div>
                  <ul className="list-disc list-inside text-xs text-rose-900 space-y-0.5">
                    {product.readiness.blockingReasons.map((br, idx) => (
                      <li key={`${br.code}-${idx}`}>
                        <span className="font-mono text-[10px] bg-rose-100 px-1 py-0.5 rounded mr-1.5">{br.code}</span>
                        <span>{br.message}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* STAGE 8: МАТРИЦА ПОЛНОТЫ ЛЕКАЛ КОНСТРУКТОРА (GRID OVERVIEW) */}
          {product.readiness?.matrix && product.readiness.matrix.length > 0 && (
            <div className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-base font-bold text-brand-950 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-brand-700" />
                    <span>Матрица полноты лекал конструктора (Сетка Рост × Размер)</span>
                  </h3>
                  <p className="text-xs text-atelier-muted">
                    Каждая ячейка отражает наличие файлов формата А4 и плоттера. Нажмите на незагруженный формат для мгновенного добавления файла.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="flex items-center gap-1.5 text-emerald-800 font-medium">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                    Проверено и готово
                  </span>
                  <span className="flex items-center gap-1.5 text-amber-800 font-medium">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                    Ожидает конструктора
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto border border-atelier-border rounded-sm">
                <table className="w-full text-xs">
                  <thead className="bg-atelier-surface text-brand-950 font-semibold border-b border-atelier-border">
                    <tr>
                      <th className="py-2.5 px-3 text-left w-28 shrink-0">Рост \ Размер</th>
                      {product.readiness.matrix[0]?.sizes.map((s) => (
                        <th key={s.sizeId} className="py-2.5 px-3 text-center border-l border-atelier-border min-w-[120px]">
                          <div>Р-р {s.sizeCode}</div>
                          <div className="text-[10px] font-normal text-atelier-muted">{s.sizeLabel.replace(/^[0-9]+\s*/, "")}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-atelier-border">
                    {product.readiness.matrix.map((row) => (
                      <tr key={row.heightId} className="hover:bg-atelier-surface/30">
                        <td className="py-3 px-3 font-semibold text-brand-950 bg-atelier-surface/50 whitespace-nowrap">
                          {row.heightCode} см
                        </td>
                        {row.sizes.map((cell) => {
                          const matchedVariantA4 = cell.a4.variantId
                            ? product.variants.find((v) => v.id === cell.a4.variantId)
                            : null;
                          const matchedVariantPlotter = cell.plotter.variantId
                            ? product.variants.find((v) => v.id === cell.plotter.variantId)
                            : null;

                          return (
                            <td
                              key={cell.sizeId}
                              className={`py-2 px-2.5 border-l border-atelier-border text-center align-top transition-colors ${
                                cell.isComplete
                                  ? "bg-emerald-50/20"
                                  : "bg-white"
                              }`}
                            >
                              <div className="space-y-1.5">
                                {/* A4 Format */}
                                {cell.a4.hasFile ? (
                                  <div
                                    className="p-1.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-medium flex items-center justify-between cursor-pointer hover:bg-emerald-100/70"
                                    onClick={() => matchedVariantA4 && setSelectedVariant(matchedVariantA4)}
                                    title={`A4 v${cell.a4.versionNumber} (${Math.round((cell.a4.fileSizeBytes || 0) / 1024)} КБ) — нажмите для замены/скачивания`}
                                  >
                                    <span className="flex items-center gap-1 font-semibold">
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                      A4
                                    </span>
                                    <span className="text-[9px] text-emerald-700 font-mono">v{cell.a4.versionNumber}</span>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => matchedVariantA4 && setSelectedVariant(matchedVariantA4)}
                                    disabled={!matchedVariantA4}
                                    className="w-full p-1.5 rounded border border-dashed border-amber-300 bg-amber-50/60 hover:bg-amber-100 text-amber-900 text-[10px] font-medium flex items-center justify-center gap-1 transition-all"
                                    title="Нажмите для загрузки файла A4 от конструктора"
                                  >
                                    <Upload className="w-2.5 h-2.5 text-amber-700" />
                                    <span>+ A4</span>
                                  </button>
                                )}

                                {/* PLOTTER Format */}
                                {cell.plotter.hasFile ? (
                                  <div
                                    className="p-1.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-medium flex items-center justify-between cursor-pointer hover:bg-emerald-100/70"
                                    onClick={() => matchedVariantPlotter && setSelectedVariant(matchedVariantPlotter)}
                                    title={`Плоттер v${cell.plotter.versionNumber} (${Math.round((cell.plotter.fileSizeBytes || 0) / 1024)} КБ) — нажмите для замены/скачивания`}
                                  >
                                    <span className="flex items-center gap-1 font-semibold">
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                      Плоттер
                                    </span>
                                    <span className="text-[9px] text-emerald-700 font-mono">v{cell.plotter.versionNumber}</span>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => matchedVariantPlotter && setSelectedVariant(matchedVariantPlotter)}
                                    disabled={!matchedVariantPlotter}
                                    className="w-full p-1.5 rounded border border-dashed border-amber-300 bg-amber-50/60 hover:bg-amber-100 text-amber-900 text-[10px] font-medium flex items-center justify-center gap-1 transition-all"
                                    title="Нажмите для загрузки файла плоттера (900 мм) от конструктора"
                                  >
                                    <Upload className="w-2.5 h-2.5 text-amber-700" />
                                    <span>+ Плоттер</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ИНДИКАТОР ГОТОВНОСТИ КОМПЛЕКТА ALL */}
          {product.hasBundleOption && totalVariants > 0 && (
            <div
              className={`p-5 rounded-sm border transition-all ${
                isBundleComplete
                  ? "bg-emerald-50/80 border-emerald-300 text-emerald-950"
                  : "bg-amber-50/90 border-amber-300 text-amber-950"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start space-x-3">
                  {isBundleComplete ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <h3 className="font-serif font-bold text-sm">
                      {isBundleComplete
                        ? "Комплект ALL полностью укомплектован и готов к продаже"
                        : "Комплект ALL не укомплектован! Часть файлов отсутствует"}
                    </h3>
                    <p className="text-xs mt-0.5 opacity-90">
                      {isBundleComplete
                        ? `Все ${totalVariants} вариантов имеют загруженные PDF-файлы. При покупке комплекта клиент мгновенно получит полный доступ.`
                        : `Загружено файлов: ${variantsWithFile.length} из ${totalVariants} (${bundleCompletionPercent}%). Не хватает: ${variantsMissingFile.length} файлов.`}
                    </p>
                    {!isBundleComplete && (
                      <div className="mt-2 text-[11px] font-mono flex flex-wrap gap-1 items-center">
                        <span className="font-sans font-semibold">Требуется загрузить:</span>
                        {variantsMissingFile.slice(0, 6).map((v) => (
                          <span
                            key={v.id}
                            className="bg-white/80 border border-amber-300 px-1.5 py-0.5 rounded text-amber-900"
                          >
                            Р-р {v.size?.code} ({v.height?.code}, {v.format?.code})
                          </span>
                        ))}
                        {variantsMissingFile.length > 6 && (
                          <span className="text-amber-800 font-sans">
                            и ещё {variantsMissingFile.length - 6}...
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="shrink-0 flex items-center space-x-2">
                  {!isBundleComplete && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setFileFilter("MISSING")}
                      className="bg-white text-xs border-amber-300 text-amber-950 hover:bg-amber-100"
                    >
                      Показать недостающие ({variantsMissingFile.length})
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STAGE 8.3: РЕАЛЬНЫЙ ПРИЁМ МАТЕРИАЛОВ КОНСТРУКТОРА (ASSET INTAKE CHECKLIST) */}
          <div className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-atelier-border pb-4">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-brand-900 bg-brand-50 border border-brand-200 px-2 py-0.5 rounded">
                    Этап 8.3 • Чек-лист приёма материалов
                  </span>
                  <span className="text-atelier-border">•</span>
                  <span className="text-[11px] text-atelier-muted font-mono">16 PDF + 1 3D GLB + CAD</span>
                </div>
                <h2 className="font-serif text-lg font-bold text-brand-950 flex items-center gap-2 mt-1">
                  <FileCheck className="w-5 h-5 text-brand-800" />
                  <span>Приёмка исходных файлов от конструктора</span>
                </h2>
                <p className="text-xs text-atelier-muted mt-0.5">
                  Каждый файл проходит проверку структуры ISO 32000-1, соответствия формата (А4 / Плоттер) и ручную верификацию калибровочного квадрата (10x10 см / 5x5 см) перед допуском к продаже.
                </p>
              </div>

              {/* Сводка готовности материалов */}
              <div className="flex items-center gap-2">
                <div className="text-right">
                  <div className="text-xs font-semibold text-brand-950">
                    PDF: {variantsWithFile.length} / {totalVariants}
                  </div>
                  <div className="text-[10px] text-atelier-muted">
                    {variantsWithFile.length === totalVariants ? "Все 16 загружены" : `Ожидается ещё ${variantsMissingFile.length}`}
                  </div>
                </div>
              </div>
            </div>

            {/* Карточки смежных ассетов: 3D и Чертежи */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 3D-модель изделия */}
              <div className="border border-atelier-border rounded-sm p-4 bg-atelier-surface/30 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Box className="w-4 h-4 text-brand-800" />
                    <span className="text-xs font-bold text-brand-950">3D-модель (GLB из CLO3D/Style3D)</span>
                  </div>
                  <p className="text-[11px] text-atelier-muted">
                    {models3dList.length > 0 ? (
                      models3dList[0].isDemo ? (
                        <span className="text-amber-800 font-medium">Загружен демо-прототип (требуется чистовая модель)</span>
                      ) : (
                        <span className="text-emerald-800 font-medium">Чистовая производственная модель v{models3dList[0].version} ({models3dList[0].isPublished ? "Опубликована" : "Ожидает публикации"})</span>
                      )
                    ) : (
                      "Файл .glb пока не загружен"
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("3d")}
                  className="px-2.5 py-1 text-xs border border-atelier-border bg-white rounded-sm hover:bg-atelier-surface text-brand-950 font-medium shrink-0"
                >
                  Управление 3D →
                </button>
              </div>

              {/* Технические чертежи */}
              <div className="border border-atelier-border rounded-sm p-4 bg-atelier-surface/30 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <PenTool className="w-4 h-4 text-brand-800" />
                    <span className="text-xs font-bold text-brand-950">Технические чертежи & CAD-студия</span>
                  </div>
                  <p className="text-[11px] text-atelier-muted">
                    Векторные ракурсы и интерактивные аннотации узлов и прибавок.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("drawings")}
                  className="px-2.5 py-1 text-xs border border-atelier-border bg-white rounded-sm hover:bg-atelier-surface text-brand-950 font-medium shrink-0"
                >
                  Открыть CAD →
                </button>
              </div>
            </div>

            {/* Таблица 16 ожидаемых PDF-лекал */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-brand-950">
                  Реестр 16 файлов лекал для пальто «{product.title}»
                </h3>
                <span className="text-[11px] text-atelier-muted font-mono">
                  Формат: {product.slug}-[размер]-[рост]-[формат].pdf
                </span>
              </div>

              <div className="overflow-x-auto border border-atelier-border rounded-sm">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-atelier-surface border-b border-atelier-border text-atelier-muted font-mono uppercase text-[10px]">
                      <th className="py-2.5 px-3">Ожидаемое имя файла</th>
                      <th className="py-2.5 px-3">Размер / Рост</th>
                      <th className="py-2.5 px-3">Формат печати</th>
                      <th className="py-2.5 px-3">Статус приёмки</th>
                      <th className="py-2.5 px-3">Результат проверки / Калибровка</th>
                      <th className="py-2.5 px-3">Версия / Дата</th>
                      <th className="py-2.5 px-3 text-right">Действия</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-atelier-border">
                    {product.variants
                      .filter((v) => v.size?.code !== "ALL")
                      .map((v) => {
                        const expectedName = `${product.slug}-${v.size?.code}-${v.height?.code}-${v.format?.code}.pdf`;
                        const patternFile =
                          v.digitalFiles?.find((f) => f.fileType === "PATTERN" && f.isActive) ||
                          v.digitalFiles?.[0];
                        const currentVersion = patternFile?.versions?.[0];
                        const hasFile = !!currentVersion;
                        const isVerified = currentVersion ? currentVersion.isVerified !== false : false;

                        return (
                          <tr
                            key={v.id}
                            className={`transition-colors ${
                              !hasFile
                                ? "bg-amber-50/15 hover:bg-amber-50/30"
                                : isVerified
                                ? "bg-emerald-50/20 hover:bg-emerald-50/40"
                                : "bg-blue-50/20 hover:bg-blue-50/40"
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <div className="font-mono text-xs font-semibold text-brand-950">
                                {expectedName}
                              </div>
                              <div className="text-[10px] text-atelier-muted font-mono">
                                SKU: {v.sku}
                              </div>
                            </td>

                            <td className="py-2.5 px-3">
                              <div className="font-medium text-brand-950">
                                Р-р {v.size?.code}
                              </div>
                              <div className="text-[10px] text-atelier-muted">
                                {v.height?.code} см
                              </div>
                            </td>

                            <td className="py-2.5 px-3">
                              <span className="font-mono px-2 py-0.5 rounded text-[11px] bg-white border border-atelier-border font-medium whitespace-nowrap inline-block">
                                {v.format?.code === "A4" ? "A4 (принтер)" : "Плоттер 900 мм"}
                              </span>
                            </td>

                            <td className="py-2.5 px-3">
                              {!hasFile ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded border border-amber-300 whitespace-nowrap">
                                  <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" />
                                  Нет файла
                                </span>
                              ) : (v as any).readinessState === "VALIDATION_ERROR" ? (
                                <span
                                  className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-rose-800 bg-rose-100/80 px-2 py-0.5 rounded border border-rose-300 whitespace-nowrap"
                                  title={(v as any).readinessMessage || "Ошибка проверки файла"}
                                >
                                  <AlertCircle className="w-3 h-3 text-rose-600 shrink-0" />
                                  Ошибка проверки
                                </span>
                              ) : isVerified ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded border border-emerald-300 whitespace-nowrap">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                  {product.readiness?.instructionStatus?.isAvailable ? "Готов к продаже" : "Проверен"}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-blue-800 bg-blue-100/80 px-2 py-0.5 rounded border border-blue-300 whitespace-nowrap">
                                  <AlertTriangle className="w-3 h-3 text-blue-600 shrink-0" />
                                  Ожидает физической проверки
                                </span>
                              )}
                            </td>

                            <td className="py-2.5 px-3">
                              {hasFile && currentVersion ? (
                                <div className="space-y-0.5 text-[11px]">
                                  <div className="text-brand-950 font-medium">
                                    {Math.round(currentVersion.fileSizeBytes / 1024)} КБ
                                    {currentVersion.pdfPageCount ? ` • ${currentVersion.pdfPageCount} стр.` : ""}
                                  </div>
                                  <div className="text-[10px] text-atelier-muted font-mono truncate max-w-[180px]" title={currentVersion.checksumSha256}>
                                    sha256: {currentVersion.checksumSha256.slice(0, 12)}...
                                  </div>
                                </div>
                              ) : (
                                <span className="text-[11px] text-atelier-muted italic">
                                  Ожидается файл от конструктора
                                </span>
                              )}
                            </td>

                            <td className="py-2.5 px-3">
                              {hasFile && currentVersion ? (
                                <div className="space-y-0.5">
                                  <span className="font-mono text-xs font-semibold text-brand-950">
                                    v{currentVersion.versionNumber}
                                  </span>
                                  <div className="text-[10px] text-atelier-muted">
                                    {new Date(currentVersion.createdAt).toLocaleDateString("ru-RU")}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-[10px] text-atelier-muted">—</span>
                              )}
                            </td>

                            <td className="py-2.5 px-3 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setSelectedVariant(v)}
                                  className="h-7 px-2 text-xs border-atelier-border text-brand-950 hover:bg-atelier-surface"
                                  title={hasFile ? "Заменить файл новой версией" : "Загрузить файл для этого варианта"}
                                >
                                  <Upload className="w-3 h-3 mr-1" />
                                  <span>{hasFile ? "Заменить" : "Загрузить"}</span>
                                </Button>

                                {hasFile && currentVersion && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={isVerified ? "outline" : "primary"}
                                    disabled={verifyingVersionId === currentVersion.id}
                                    onClick={() => handleToggleVerifyPattern(v.id, currentVersion.id, isVerified)}
                                    className={`h-7 px-2 text-xs ${
                                      isVerified
                                        ? "text-emerald-800 border-emerald-300 hover:bg-emerald-50"
                                        : "bg-emerald-700 hover:bg-emerald-800 text-white"
                                    }`}
                                    title={isVerified ? "Отозвать верификацию" : "Подтвердить масштаб 100% и калибровочный квадрат"}
                                  >
                                    <Check className="w-3 h-3 mr-1" />
                                    <span>{verifyingVersionId === currentVersion.id ? "..." : isVerified ? "Отозвать" : "Верифицировать"}</span>
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* СЕКЦИЯ МАССОВОЙ ЗАГРУЗКИ (BULK UPLOAD — STAGE 5.6) */}
          <div className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-atelier-border pb-4">
              <div>
                <div className="flex items-center space-x-2">
                  <h2 className="font-serif text-lg font-bold text-brand-950 flex items-center space-x-2">
                    <Upload className="w-5 h-5 text-brand-700" />
                    <span>Массовая загрузка PDF-выкроек (Bulk Upload)</span>
                  </h2>
                  <span className="text-[11px] font-mono bg-brand-50 text-brand-900 border border-brand-200 px-2 py-0.5 rounded">
                    Партия до 50 файлов • макс. 150 МБ
                  </span>
                </div>
                <p className="text-xs text-atelier-muted mt-1">
                  Перетащите несколько PDF-файлов или выберите их на диске. Система автоматически сопоставит размеры, ростовки и форматы по каноническому стандарту.
                </p>
              </div>

              {bulkFiles.length > 0 && (
                <div className="flex items-center space-x-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleClearBulkList}
                    disabled={isBulkUploading}
                    className="text-xs text-atelier-muted hover:text-red-700 border-atelier-border"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1" />
                    Очистить список
                  </Button>
                </div>
              )}
            </div>

            {/* Зона Drag-and-Drop */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => {
                const el = document.getElementById("bulk-file-input");
                if (el) el.click();
              }}
              className={`border-2 border-dashed rounded-sm p-6 text-center cursor-pointer transition-all ${
                isDragging
                  ? "border-brand-600 bg-brand-50/80 scale-[1.005]"
                  : "border-atelier-border hover:border-brand-400 bg-atelier-surface/30"
              }`}
            >
              <input
                id="bulk-file-input"
                type="file"
                multiple
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) {
                    analyzeAndAddFiles(e.target.files);
                    e.target.value = "";
                  }
                }}
              />
              <div className="max-w-md mx-auto space-y-2 pointer-events-none">
                <Upload className="w-8 h-8 mx-auto text-brand-700 stroke-1" />
                <p className="text-xs font-semibold text-brand-950">
                  {isDragging ? "Отпустите файлы для анализа" : "Перетащите PDF-выкройки сюда или нажмите для выбора"}
                </p>
                <p className="text-[11px] text-atelier-muted font-mono">
                  Формат: {product.slug}-&#123;size&#125;-&#123;height&#125;-&#123;format&#125;.pdf (например, {product.slug}-42-164-170-A4.pdf)
                </p>
              </div>
            </div>

            {/* Итоговый отчет о пакетной загрузке от сервера */}
            {bulkReport && (
              <div
                className={`p-4 rounded-sm border text-xs flex items-start space-x-3 ${
                  bulkReport.failed === 0
                    ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                    : bulkReport.successful > 0
                    ? "bg-amber-50 border-amber-300 text-amber-950"
                    : "bg-red-50 border-red-300 text-red-950"
                }`}
              >
                {bulkReport.failed === 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="font-semibold text-sm">
                    Результат партии: успешно {bulkReport.successful} из {bulkReport.total} файлов
                    {bulkReport.failed > 0 && ` (${bulkReport.failed} отклонено)`}
                  </div>
                  <p className="text-[11px] opacity-90">
                    {bulkReport.failed === 0
                      ? "Все файлы проверены и сохранены в приватный бакет S3. Матрица вариантов обновлена."
                      : "Часть файлов была отклонена сервером из-за несовпадения структуры или имени. Успешные файлы зафиксированы."}
                  </p>
                </div>
              </div>
            )}

            {/* Таблица предварительного просмотра и действий */}
            {bulkFiles.length > 0 && (
              <div className="space-y-4">
                {/* Сводная статистика и панель действий */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-atelier-surface p-3 rounded-sm border border-atelier-border text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-semibold text-brand-950">
                      Выбрано: {bulkFiles.length}
                    </span>
                    <span className="text-emerald-700 font-medium">
                      Готовы: {readyCount}
                    </span>
                    {existsCount > 0 && (
                      <span className="text-amber-700 font-medium">
                        Уже загружены: {existsCount} ({confirmedCount} подтв.)
                      </span>
                    )}
                    {errorCount > 0 && (
                      <span className="text-red-700 font-medium">
                        Ошибки: {errorCount}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {existsCount > 0 && (
                      <label className="flex items-center space-x-1.5 text-[11px] text-amber-950 cursor-pointer bg-amber-50 px-2 py-1 rounded border border-amber-200">
                        <input
                          type="checkbox"
                          checked={bulkFiles.filter((f) => f.status === "ALREADY_EXISTS").every((f) => f.allowOverwrite)}
                          onChange={(e) => handleToggleAllOverwrite(e.target.checked)}
                          className="rounded text-brand-900 focus:ring-brand-900"
                        />
                        <span>Заменить все существующие</span>
                      </label>
                    )}

                    <Button
                      size="sm"
                      onClick={handleStartBulkUpload}
                      disabled={isBulkUploading || totalEligible === 0}
                      className="bg-brand-900 text-white hover:bg-brand-950 text-xs px-3 py-1.5 h-auto shadow-sm"
                    >
                      {isBulkUploading ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                          Загрузка партии в S3...
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5 mr-1.5" />
                          Загрузить проверенные файлы ({totalEligible})
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {/* Поле комментария к пакету */}
                <div className="flex items-center space-x-2 text-xs">
                  <span className="text-atelier-muted shrink-0">Комментарий к версии:</span>
                  <input
                    type="text"
                    value={bulkChangelog}
                    onChange={(e) => setBulkChangelog(e.target.value)}
                    placeholder="Например: Пакетный релиз выкроек v1 от конструктора"
                    className="flex-1 px-3 py-1.5 border border-atelier-border rounded-sm text-xs bg-white focus:outline-none focus:border-brand-700 font-mono"
                  />
                </div>

                {/* Таблица файлов */}
                <div className="overflow-x-auto border border-atelier-border rounded-sm">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-atelier-surface border-b border-atelier-border text-atelier-muted font-mono uppercase text-[10px]">
                        <th className="py-2.5 px-3">Файл</th>
                        <th className="py-2.5 px-3">Найденный вариант</th>
                        <th className="py-2.5 px-3">Проверка / Статус</th>
                        <th className="py-2.5 px-3 text-right">Действие</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-atelier-border">
                      {bulkFiles.map((item) => {
                        return (
                          <tr
                            key={item.id}
                            className={`transition-colors ${
                              item.serverResult?.status === "SUCCESS"
                                ? "bg-emerald-50/30"
                                : item.serverResult?.status === "REJECTED"
                                ? "bg-red-50/30"
                                : item.status === "READY"
                                ? "hover:bg-emerald-50/10"
                                : item.status === "ALREADY_EXISTS"
                                ? "bg-amber-50/20"
                                : "bg-red-50/20"
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <div className="font-mono text-xs font-medium text-brand-950 flex items-center space-x-1.5">
                                <FileText className="w-3.5 h-3.5 text-atelier-muted shrink-0" />
                                <span title={item.fileName}>{item.fileName}</span>
                              </div>
                              <div className="text-[10px] text-atelier-muted">
                                {Math.round(item.fileSizeBytes / 1024)} КБ
                              </div>
                            </td>

                            <td className="py-2.5 px-3">
                              {item.matchedVariant ? (
                                <div className="space-y-0.5">
                                  <div className="font-medium text-brand-950">
                                    Р-р {item.matchedVariant.size?.code} ({item.matchedVariant.height?.code} см, {item.matchedVariant.format?.code})
                                  </div>
                                  <div className="text-[10px] font-mono text-atelier-muted">
                                    {item.matchedVariant.sku}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-[11px] text-red-600 font-mono italic">
                                  Вариант не определен
                                </span>
                              )}
                            </td>

                            <td className="py-2.5 px-3">
                              {/* Серверный результат, если партия уже отправлена */}
                              {item.serverResult ? (
                                item.serverResult.status === "SUCCESS" ? (
                                  <span className="inline-flex items-center text-[10px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                                    ✓ Загружен (v{item.serverResult.versionNumber})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center text-[10px] font-semibold text-red-800 bg-red-100 px-2 py-0.5 rounded" title={item.serverResult.errorMessage}>
                                    ✕ Отклонен: {item.serverResult.errorCode}
                                  </span>
                                )
                              ) : (
                                /* Клиентский статус предварительной проверки */
                                <div>
                                  {item.status === "READY" && (
                                    <span className="inline-flex items-center text-[10px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                                      READY
                                    </span>
                                  )}
                                  {item.status === "ALREADY_EXISTS" && (
                                    <span className="inline-flex items-center text-[10px] font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                                      ALREADY_EXISTS
                                    </span>
                                  )}
                                  {item.status === "WRONG_FILENAME" && (
                                    <span className="inline-flex items-center text-[10px] font-semibold text-red-800 bg-red-100 px-2 py-0.5 rounded">
                                      WRONG_FILENAME
                                    </span>
                                  )}
                                  {item.status === "UNKNOWN_VARIANT" && (
                                    <span className="inline-flex items-center text-[10px] font-semibold text-red-800 bg-red-100 px-2 py-0.5 rounded">
                                      UNKNOWN_VARIANT
                                    </span>
                                  )}
                                  {item.status === "DUPLICATE" && (
                                    <span className="inline-flex items-center text-[10px] font-semibold text-orange-800 bg-orange-100 px-2 py-0.5 rounded">
                                      DUPLICATE
                                    </span>
                                  )}
                                  {item.status === "INVALID_PDF" && (
                                    <span className="inline-flex items-center text-[10px] font-semibold text-red-800 bg-red-100 px-2 py-0.5 rounded">
                                      INVALID_PDF
                                    </span>
                                  )}
                                  {item.statusText && (
                                    <div className="text-[10px] text-atelier-muted mt-0.5">
                                      {item.statusText}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>

                            <td className="py-2.5 px-3 text-right">
                              <div className="flex items-center justify-end space-x-2">
                                {item.status === "ALREADY_EXISTS" && !item.serverResult && (
                                  <label className="flex items-center space-x-1 text-[11px] text-amber-900 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={item.allowOverwrite}
                                      onChange={() => handleToggleItemOverwrite(item.id)}
                                      className="rounded text-brand-900 focus:ring-brand-900"
                                    />
                                    <span>Заменить</span>
                                  </label>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleRemoveBulkFile(item.id)}
                                  disabled={isBulkUploading}
                                  className="text-atelier-muted hover:text-red-700 p-1"
                                  title="Удалить из списка"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Фильтры матрицы и таблица вариантов */}
          <div className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-atelier-border pb-4">
              <div>
                <h2 className="font-serif text-lg font-bold text-brand-950 flex items-center space-x-2">
                  <FileText className="w-5 h-5 text-brand-700" />
                  <span>Матрица PDF-файлов выкроек</span>
                </h2>
                <p className="text-xs text-atelier-muted">
                  Защищенный приватный бакет <code>pattern-files</code>. Файлы отдаются только авторизованным покупателям по защищенным ссылкам.
                </p>
              </div>

              {/* Быстрые фильтры */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {/* Статус файла */}
                <div className="flex flex-wrap sm:flex-nowrap rounded-sm border border-atelier-border p-0.5 bg-atelier-surface gap-1">
                  <button
                    onClick={() => setFileFilter("ALL")}
                    className={`min-h-[44px] px-3.5 py-2 sm:min-h-0 sm:py-1 rounded-sm text-xs sm:text-[11px] font-semibold transition-colors flex items-center justify-center ${
                      fileFilter === "ALL" ? "bg-white text-brand-950 shadow-sm" : "text-atelier-muted"
                    }`}
                  >
                    Все ({totalVariants})
                  </button>
                  <button
                    onClick={() => setFileFilter("MISSING")}
                    className={`min-h-[44px] px-3.5 py-2 sm:min-h-0 sm:py-1 rounded-sm text-xs sm:text-[11px] font-semibold transition-colors flex items-center justify-center ${
                      fileFilter === "MISSING" ? "bg-white text-amber-700 shadow-sm" : "text-atelier-muted"
                    }`}
                  >
                    Без PDF ({variantsMissingFile.length})
                  </button>
                  <button
                    onClick={() => setFileFilter("HAS_FILE")}
                    className={`min-h-[44px] px-3.5 py-2 sm:min-h-0 sm:py-1 rounded-sm text-xs sm:text-[11px] font-semibold transition-colors flex items-center justify-center ${
                      fileFilter === "HAS_FILE" ? "bg-white text-emerald-700 shadow-sm" : "text-atelier-muted"
                    }`}
                  >
                    С файлами ({variantsWithFile.length})
                  </button>
                </div>

                {/* Формат */}
                <select
                  value={formatFilter}
                  onChange={(e) => setFormatFilter(e.target.value)}
                  className="min-h-[44px] sm:min-h-0 px-3 py-2 sm:px-2 sm:py-1 text-xs sm:text-[11px] border border-atelier-border rounded-sm bg-white"
                >
                  <option value="ALL">Все форматы</option>
                  <option value="A4">Только А4</option>
                  <option value="PLOTTER_900">Только Плоттер</option>
                </select>

                {/* Рост */}
                <select
                  value={heightFilter}
                  onChange={(e) => setHeightFilter(e.target.value)}
                  className="min-h-[44px] sm:min-h-0 px-3 py-2 sm:px-2 sm:py-1 text-xs sm:text-[11px] border border-atelier-border rounded-sm bg-white"
                >
                  <option value="ALL">Любой рост</option>
                  <option value="158-164">158-164 см</option>
                  <option value="164-170">164-170 см</option>
                  <option value="170-176">170-176 см</option>
                </select>

                {/* Кнопка пакетной установки цен по форматам (Stage 5.25) */}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setIsFormatPriceModalOpen(true);
                    setFormatPriceError(null);
                    setFormatPriceInputValue("");
                    setSelectedFormatForPricing(uniqueFormats[0]?.id || "");
                  }}
                  className="min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 sm:px-2.5 text-xs sm:text-[11px] border-atelier-border text-brand-900 hover:bg-brand-50"
                  title="Массово изменить цены по форматам (A4, Плоттер и др.)"
                >
                  <Tag className="w-3.5 h-3.5 mr-1" />
                  Цены по форматам
                </Button>
              </div>
            </div>

            {totalVariants === 0 ? (
              <div className="py-12 text-center text-atelier-muted border border-dashed border-atelier-border rounded-sm space-y-3">
                <Layers className="w-10 h-10 mx-auto text-atelier-muted stroke-1" />
                <p className="text-sm font-medium">Варианты выкройки еще не созданы</p>
                <p className="text-xs">
                  Перейдите в редактирование и сгенерируйте матрицу вариантов (размеры × рост × формат)
                </p>
                <Link href={`/admin/products/${productId}/edit`}>
                  <Button size="sm" variant="outline" className="text-xs">
                    Сгенерировать варианты
                  </Button>
                </Link>
              </div>
            ) : filteredVariants.length === 0 ? (
              <div className="py-8 text-center text-xs text-atelier-muted">
                Нет вариантов, соответствующих выбранным фильтрам
              </div>
            ) : (
              <div className="overflow-x-auto border border-atelier-border rounded-sm">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-atelier-surface border-b border-atelier-border text-atelier-muted font-mono uppercase text-[10px]">
                      <th className="py-3 px-4">Размер</th>
                      <th className="py-3 px-4">Рост</th>
                      <th className="py-3 px-4">Формат</th>
                      <th className="py-3 px-4">Артикул (SKU)</th>
                      <th className="py-3 px-4">Цена</th>
                      <th className="py-3 px-4">Статус PDF в S3</th>
                      <th className="py-3 px-4 text-right">Действия</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-atelier-border">
                    {filteredVariants.map((v) => {
                      const patternFile =
                        v.digitalFiles?.find((f) => f.fileType === "PATTERN" && f.isActive) ||
                        v.digitalFiles?.[0];
                      const currentVersion = patternFile?.versions?.[0];
                      const hasFile = !!currentVersion;

                      return (
                        <tr
                          key={v.id}
                          className={`transition-colors ${
                            !hasFile ? "bg-amber-50/20 hover:bg-amber-50/40" : "hover:bg-atelier-surface/40"
                          }`}
                        >
                          <td className="py-3 px-4 font-bold text-brand-950 font-mono">
                            {v.size?.code}
                          </td>
                          <td className="py-3 px-4 text-atelier-charcoal">
                            {v.height?.code} см
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-mono bg-atelier-surface px-1.5 py-0.5 rounded text-[11px] border border-atelier-border">
                              {v.format?.code}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-atelier-muted text-[11px]">
                            {v.sku}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-col gap-0.5">
                              <span className="font-semibold text-brand-950 font-mono">
                                {v.priceOverride !== null && v.priceOverride !== undefined
                                  ? `${v.priceOverride} сом`
                                  : (v.size?.code === "ALL" && product.bundlePrice
                                      ? `${product.bundlePrice} сом`
                                      : `${product.basePrice} сом`)}
                              </span>
                              {v.priceOverride !== null && v.priceOverride !== undefined ? (
                                <span className="inline-flex items-center text-[9px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 w-fit">
                                  Индивидуальная
                                </span>
                              ) : (
                                <span className="inline-flex items-center text-[9px] font-medium text-atelier-muted bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200 w-fit">
                                  Базовая (наследуется)
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {hasFile ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                  ✓ v{currentVersion.versionNumber} ({Math.round(currentVersion.fileSizeBytes / 1024)} КБ)
                                </span>
                                <div
                                  className="text-[10px] text-atelier-muted truncate max-w-xs font-mono"
                                  title={currentVersion.originalFileName}
                                >
                                  {currentVersion.originalFileName}
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                ⚠️ Файл отсутствует
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 px-3 py-2 sm:px-2 sm:py-1 text-xs sm:text-[11px] text-brand-800 hover:bg-brand-50"
                                onClick={() => {
                                  setPriceModalVariant(v);
                                  setPriceInputValue(v.priceOverride !== null && v.priceOverride !== undefined ? String(v.priceOverride) : "");
                                  setPriceError(null);
                                }}
                                title="Установить индивидуальную цену варианта"
                              >
                                <Edit2 className="w-3.5 h-3.5 mr-1" />
                                Цена
                              </Button>

                              {hasFile && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 px-3 py-2 sm:px-2 sm:py-1 text-xs sm:text-[11px] text-brand-800 hover:bg-brand-50"
                                  disabled={downloadingVersionId === currentVersion.id}
                                  onClick={() =>
                                    handleTestDownload(v.id, currentVersion.id)
                                  }
                                  title="Тестовое скачивание (проверка временной подписанной ссылки)"
                                >
                                  <Download className="w-3.5 h-3.5 mr-1" />
                                  {downloadingVersionId === currentVersion.id ? "Загрузка..." : "Тест ссылки"}
                                </Button>
                              )}

                              <Button
                                variant="outline"
                                size="sm"
                                className={`min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 px-3.5 py-2 sm:px-2 sm:py-1 text-xs sm:text-[11px] ${
                                  !hasFile
                                    ? "bg-brand-900 text-white hover:bg-brand-950 border-brand-900"
                                    : "border-atelier-border text-atelier-charcoal hover:text-brand-950"
                                }`}
                                onClick={() => {
                                  setSelectedVariant(v);
                                  setPdfMessage(null);
                                }}
                              >
                                <Upload className="w-3.5 h-3.5 mr-1" />
                                {hasFile ? "Заменить PDF" : "Загрузить PDF"}
                              </Button>

                              {hasFile && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 p-2.5 sm:px-2 sm:py-1 text-xs sm:text-[11px] text-red-600 hover:text-red-800 flex items-center justify-center"
                                  onClick={() => handleDeleteFileVersion(v.id, currentVersion.id)}
                                  title="Удалить версию файла"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ВКЛАДКА 2: ФОТОГАЛЕРЕЯ И МЕДИА */}
      {activeTab === "images" && (
        <div className="space-y-6">
          {/* Галерея существующих фото */}
          <div className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-brand-950">
                  Галерея фотографий изделия
                </h2>
                <p className="text-xs text-atelier-muted">
                  Публичные изображения, хранящиеся в облаке Supabase Storage (бакет <code>product-images</code>)
                </p>
              </div>
              <span className="text-xs text-atelier-muted">
                Всего фото: {product.images?.length || 0}
              </span>
            </div>

            {(!product.images || product.images.length === 0) ? (
              <div className="py-12 text-center text-atelier-muted border border-dashed border-atelier-border rounded-sm">
                <ImageIcon className="w-10 h-10 mx-auto text-atelier-muted mb-2 stroke-1" />
                <p className="text-sm font-medium">Нет загруженных фотографий</p>
                <p className="text-xs mt-1">Добавьте фотографии с компьютера или по прямой ссылке ниже</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {(product.images || []).map((img) => (
                  <div
                    key={img.id}
                    className={`group relative bg-atelier-surface border rounded-sm overflow-hidden flex flex-col justify-between transition-all ${
                      img.isCover
                        ? "border-amber-400 ring-2 ring-amber-400/20"
                        : "border-atelier-border hover:border-brand-500"
                    }`}
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden bg-white relative">
                      <img
                        src={img.imageUrl}
                        alt={img.altText || product.title}
                        className="w-full h-full object-cover"
                      />
                      {img.isCover && (
                        <div className="absolute top-2 left-2 bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm shadow-sm flex items-center space-x-1">
                          <Star className="w-3 h-3 fill-white" />
                          <span>Обложка</span>
                        </div>
                      )}
                    </div>

                    <div className="p-2.5 bg-white border-t border-atelier-border flex items-center justify-between gap-1 text-[11px]">
                      {!img.isCover ? (
                        <button
                          onClick={() => handleSetCover(img.id)}
                          className="text-amber-700 hover:text-amber-900 font-medium flex items-center"
                          title="Сделать главной обложкой"
                        >
                          <Star className="w-3.5 h-3.5 mr-1" />
                          На обложку
                        </button>
                      ) : (
                        <span className="text-atelier-muted font-medium">Главное фото</span>
                      )}

                      <button
                        onClick={() => handleDeleteImage(img.id)}
                        className="text-red-600 hover:text-red-800 p-1"
                        title="Удалить фото"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Технический рисунок и видео карточки */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-atelier-border rounded-sm p-4 shadow-sm space-y-2">
              <h3 className="font-serif font-bold text-sm text-brand-950 flex items-center space-x-2">
                <FileCheck className="w-4 h-4 text-brand-700" />
                <span>Технический рисунок</span>
              </h3>
              {product.technicalDrawingUrl ? (
                <div className="flex items-center space-x-3 p-3 bg-atelier-surface border border-atelier-border rounded-sm">
                  <img
                    src={product.technicalDrawingUrl}
                    alt="Технический рисунок"
                    className="w-20 h-20 object-contain bg-white rounded border border-atelier-border"
                  />
                  <div className="text-xs space-y-1">
                    <span className="font-semibold text-emerald-800 block">✓ Эскиз загружен</span>
                    <a
                      href={product.technicalDrawingUrl}
                      target="_blank"
                      className="text-brand-700 hover:underline text-[11px] font-mono break-all line-clamp-1"
                    >
                      {product.technicalDrawingUrl}
                    </a>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-atelier-muted">
                  Технический рисунок не указан. Добавьте его на странице редактирования.
                </p>
              )}
            </div>

            <div className="bg-white border border-atelier-border rounded-sm p-4 shadow-sm space-y-2">
              <h3 className="font-serif font-bold text-sm text-brand-950 flex items-center space-x-2">
                <Video className="w-4 h-4 text-brand-700" />
                <span>Видео готового изделия</span>
              </h3>
              {product.videoUrl ? (
                <div className="p-3 bg-atelier-surface border border-atelier-border rounded-sm text-xs space-y-1">
                  <span className="font-semibold text-emerald-800 block">✓ Видео прикреплено</span>
                  <a
                    href={product.videoUrl}
                    target="_blank"
                    className="text-brand-700 hover:underline text-[11px] font-mono break-all"
                  >
                    {product.videoUrl}
                  </a>
                </div>
              ) : (
                <p className="text-xs text-atelier-muted">
                  Видеоролик не прикреплен. Вы можете добавить ссылку в редактировании выкройки.
                </p>
              )}
            </div>
          </div>

          {/* Форма загрузки нового фото */}
          <div className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-4">
            <h2 className="font-serif text-lg font-bold text-brand-950 flex items-center space-x-2">
              <Upload className="w-5 h-5 text-brand-700" />
              <span>Загрузить новое фото в галерею</span>
            </h2>

            {imageMessage && (
              <div
                className={`p-3 rounded-sm text-xs flex items-center space-x-2 ${
                  imageMessage.type === "success"
                    ? "bg-green-50 text-green-800 border border-green-200"
                    : "bg-red-50 text-red-800 border border-red-200"
                }`}
              >
                {imageMessage.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <span>{imageMessage.text}</span>
              </div>
            )}

            <form onSubmit={handleUploadImageSubmit} className="space-y-4">
              <div className="flex border-b border-atelier-border space-x-4 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setImageUploadType("file")}
                  className={`pb-2 border-b-2 transition-all flex items-center space-x-1.5 ${
                    imageUploadType === "file"
                      ? "border-brand-900 text-brand-950"
                      : "border-transparent text-atelier-muted hover:text-brand-950"
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>С компьютера (JPEG, PNG, WebP)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImageUploadType("url")}
                  className={`pb-2 border-b-2 transition-all flex items-center space-x-1.5 ${
                    imageUploadType === "url"
                      ? "border-brand-900 text-brand-950"
                      : "border-transparent text-atelier-muted hover:text-brand-950"
                  }`}
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                  <span>По прямой ссылке (URL)</span>
                </button>
              </div>

              {imageUploadType === "file" ? (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-2">
                    Выберите файл (до 10 МБ) *
                  </label>
                  <div className="flex items-center space-x-4">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageFileChange}
                      className="text-xs text-atelier-charcoal file:mr-3 file:py-2 file:px-4 file:rounded-sm file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-900 hover:file:bg-brand-100 cursor-pointer"
                    />
                    {imageFileName && (
                      <span className="text-xs text-green-700 font-medium">
                        ✓ {imageFileName}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-2">
                    Прямая ссылка на изображение *
                  </label>
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="https://example.com/photos/dress-front.jpg"
                    className="w-full px-3 py-2 text-sm border border-atelier-border rounded-sm focus:outline-none focus:border-brand-500"
                  />
                </div>
              )}

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="imageIsCover"
                  checked={imageIsCover}
                  onChange={(e) => setImageIsCover(e.target.checked)}
                  className="rounded text-brand-900 focus:ring-brand-500"
                />
                <label htmlFor="imageIsCover" className="text-xs text-atelier-charcoal font-medium cursor-pointer">
                  Сделать это фото главной обложкой выкройки
                </label>
              </div>

              <Button
                type="submit"
                isLoading={isUploadingImage}
                disabled={isUploadingImage}
                className="text-xs bg-brand-900 hover:bg-brand-950 text-white"
              >
                <Upload className="w-3.5 h-3.5 mr-1.5" />
                Загрузить в Supabase Storage
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* ВКЛАДКА 3: ИНСТРУКЦИИ ПО ПОШИВУ (STAGE 5.23) */}
      {activeTab === "instructions" && (
        <div className="space-y-6">
          {/* Плашка текущего статуса инструкции */}
          {(() => {
            const instructions = product.instructions || [];
            const activeInstruction = instructions.find((i) => i.isActive) || instructions[0];
            const hasActive = Boolean(activeInstruction && activeInstruction.isActive);

            return (
              <div
                className={`p-5 rounded-sm border transition-all ${
                  hasActive
                    ? "bg-emerald-50/80 border-emerald-300 text-emerald-950"
                    : instructions.length > 0
                    ? "bg-amber-50/90 border-amber-300 text-amber-950"
                    : "bg-atelier-surface border-atelier-border text-atelier-charcoal"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start space-x-3">
                    {hasActive ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                    ) : instructions.length > 0 ? (
                      <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <BookOpen className="w-6 h-6 text-brand-700 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="flex items-center space-x-2">
                        <h3 className="font-serif font-bold text-sm">
                          {hasActive
                            ? `Актуальная инструкция: «${activeInstruction.title}» (v${activeInstruction.version})`
                            : instructions.length > 0
                            ? "Все загруженные инструкции деактивированы"
                            : "Инструкция по сборке и пошиву еще не загружена"}
                        </h3>
                        <Badge variant={hasActive ? "success" : instructions.length > 0 ? "warning" : "neutral"}>
                          {hasActive ? "Загружена и активна" : instructions.length > 0 ? "Неактивна" : "Отсутствует"}
                        </Badge>
                      </div>
                      <p className="text-xs mt-1 opacity-90 leading-relaxed">
                        {hasActive
                          ? `Файл: ${activeInstruction.fileName} • Размер: ${Math.round(activeInstruction.fileSizeBytes / 1024)} КБ • Загружена: ${new Date(activeInstruction.createdAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })} • SHA-256: ${activeInstruction.checksumSha256.slice(0, 12)}...`
                          : instructions.length > 0
                          ? "Покупателям выкройки временно недоступно скачивание руководства. Активируйте одну из версий ниже."
                          : "Загрузите производственное руководство в формате PDF. Покупатели получат доступ к нему сразу после оплаты выкройки в личном кабинете."}
                      </p>
                    </div>
                  </div>

                  {hasActive && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0 bg-white hover:bg-emerald-100/50 border-emerald-300 text-emerald-900"
                      disabled={testingInstructionId === activeInstruction.id}
                      onClick={() => handleTestDownloadInstruction(activeInstruction.id)}
                    >
                      <Download className="w-3.5 h-3.5 mr-1.5" />
                      {testingInstructionId === activeInstruction.id ? "Генерация ссылки..." : "Проверить скачивание (PDF)"}
                    </Button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Форма загрузки / обновления инструкции */}
          <div className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-4">
            <div>
              <h2 className="font-serif text-lg font-bold text-brand-950 flex items-center space-x-2">
                <Upload className="w-5 h-5 text-brand-700" />
                <span>Загрузить / обновить инструкцию по пошиву</span>
              </h2>
              <p className="text-xs text-atelier-muted mt-0.5">
                Файл сохраняется в защищенный приватный бакет <code>pattern-files</code>. При загрузке новой версии текущая автоматически архивируется, а номер версии инкрементируется.
              </p>
            </div>

            {instructionMessage && (
              <div
                className={`p-3 rounded text-xs flex items-center space-x-2 ${
                  instructionMessage.type === "success"
                    ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
                    : "bg-red-50 text-red-900 border border-red-200"
                }`}
              >
                {instructionMessage.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <span>{instructionMessage.text}</span>
              </div>
            )}

            <form onSubmit={handleUploadInstruction} className="space-y-4 max-w-xl">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                  Название руководства *
                </label>
                <input
                  type="text"
                  value={instructionTitle}
                  onChange={(e) => setInstructionTitle(e.target.value)}
                  placeholder="Например: Инструкция по пошиву и сборке модели «Пальто оверсайз Чолпон»"
                  className="w-full px-3 py-2 text-sm border border-atelier-border rounded-sm focus:outline-none focus:border-brand-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                  PDF-документ (до 30 МБ, проверка структуры и сигнатуры ISO 32000) *
                </label>
                <div className="flex items-center space-x-4">
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={handleInstructionFileChange}
                    className="text-xs text-atelier-charcoal file:mr-3 file:py-2 file:px-4 file:rounded-sm file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-900 hover:file:bg-brand-100 cursor-pointer"
                  />
                  {instructionFileName && (
                    <span className="text-xs text-emerald-700 font-medium">
                      ✓ {instructionFileName} ({Math.round(instructionFileSize / 1024)} КБ)
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  size="sm"
                  isLoading={isUploadingInstruction}
                  disabled={isUploadingInstruction || !instructionFileBase64}
                  className="bg-brand-900 hover:bg-brand-950 text-white disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5 mr-1.5" />
                  {product.instructions && product.instructions.length > 0
                    ? "Сохранить как новую версию инструкции"
                    : "Загрузить инструкцию в хранилище"}
                </Button>
              </div>
            </form>
          </div>

          {/* Таблица истории всех версий инструкций */}
          <div className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-brand-950">
                  История версий инструкций
                </h2>
                <p className="text-xs text-atelier-muted">
                  Полный неизменяемый аудит-лог версий. Безопасное отключение без удаления файлов.
                </p>
              </div>
              <span className="text-xs text-atelier-muted font-mono">
                Всего версий: {product.instructions?.length || 0}
              </span>
            </div>

            {(!product.instructions || product.instructions.length === 0) ? (
              <div className="py-12 text-center text-atelier-muted border border-dashed border-atelier-border rounded-sm">
                <BookOpen className="w-10 h-10 mx-auto text-atelier-muted mb-2 stroke-1" />
                <p className="text-sm font-medium">История версий пуста</p>
                <p className="text-xs mt-1">Загрузите первый PDF-файл инструкции с помощью формы выше</p>
              </div>
            ) : (
              <div className="border border-atelier-border rounded-sm overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-atelier-surface border-b border-atelier-border text-atelier-muted uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Версия</th>
                      <th className="py-2.5 px-3">Название</th>
                      <th className="py-2.5 px-3">Имя файла</th>
                      <th className="py-2.5 px-3">Размер</th>
                      <th className="py-2.5 px-3">SHA-256</th>
                      <th className="py-2.5 px-3">Дата загрузки</th>
                      <th className="py-2.5 px-3">Статус</th>
                      <th className="py-2.5 px-3 text-right">Действия</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-atelier-border">
                    {(product.instructions || []).map((inst) => (
                      <tr
                        key={inst.id}
                        className={`transition-colors ${
                          inst.isActive
                            ? "bg-emerald-50/20 hover:bg-emerald-50/40"
                            : "bg-atelier-surface/30 hover:bg-atelier-surface/60 opacity-80"
                        }`}
                      >
                        <td className="py-3 px-3 font-bold text-brand-950 font-mono">
                          v{inst.version}
                        </td>
                        <td className="py-3 px-3 font-medium text-brand-950">
                          {inst.title}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-atelier-charcoal max-w-[180px] truncate" title={inst.fileName}>
                          {inst.fileName}
                        </td>
                        <td className="py-3 px-3 font-mono text-atelier-muted">
                          {Math.round(inst.fileSizeBytes / 1024)} КБ
                        </td>
                        <td className="py-3 px-3 font-mono text-[10px] text-atelier-muted" title={inst.checksumSha256}>
                          {inst.checksumSha256.slice(0, 10)}...
                        </td>
                        <td className="py-3 px-3 text-atelier-muted text-[11px]">
                          {new Date(inst.createdAt).toLocaleDateString("ru-RU", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="py-3 px-3">
                          {inst.isActive ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
                              ✓ Активна
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200">
                              Архив
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 px-3 py-2 sm:px-2 sm:py-1 text-xs sm:text-[11px] text-brand-800 hover:bg-brand-50"
                              disabled={testingInstructionId === inst.id}
                              onClick={() => handleTestDownloadInstruction(inst.id)}
                              title="Тестовое скачивание (проверка временного подписанного URL)"
                            >
                              <Download className="w-3.5 h-3.5 mr-1" />
                              {testingInstructionId === inst.id ? "Тест..." : "Тест ссылки"}
                            </Button>

                            <Button
                              variant="outline"
                              size="sm"
                              className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 px-3 py-2 sm:px-2 sm:py-1 text-xs sm:text-[11px] border-atelier-border text-atelier-charcoal hover:text-brand-950"
                              disabled={togglingInstructionId === inst.id}
                              onClick={() => handleToggleInstructionActive(inst.id)}
                              title={inst.isActive ? "Отключить инструкцию" : "Сделать эту инструкцию активной"}
                            >
                              {togglingInstructionId === inst.id ? "..." : inst.isActive ? "Отключить" : "Включить"}
                            </Button>

                            {inst.isActive && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 p-2.5 sm:px-2 sm:py-1 text-xs sm:text-[11px] text-red-700 hover:bg-red-50 hover:text-red-900 flex items-center justify-center"
                                disabled={deactivatingInstructionId === inst.id}
                                onClick={() => handleDeactivateInstruction(inst.id)}
                                title="Безопасная деактивация"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ВКЛАДКА 4: ТЕХНИЧЕСКИЕ ЧЕРТЕЖИ (STAGE 7) */}
      {activeTab === "drawings" && (
        <div className="space-y-6">
          {/* Галерея существующих чертежей */}
          <div className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-brand-950 flex items-center gap-2">
                  <Compass className="w-5 h-5 text-brand-700" />
                  <span>Технические CAD-чертежи изделия</span>
                </h2>
                <p className="text-xs text-atelier-muted">
                  Конструктивные чертежи в разных проекциях (вид спереди, сзади, детали) для интерактивного Lightbox на витрине
                </p>
              </div>
              <span className="text-xs text-atelier-muted">
                Всего чертежей: {technicalDrawingsList.length}
              </span>
            </div>

            {technicalDrawingsList.length === 0 ? (
              <div className="py-12 text-center text-atelier-muted border border-dashed border-atelier-border rounded-sm">
                <Compass className="w-10 h-10 mx-auto text-atelier-muted mb-2 stroke-1" />
                <p className="text-sm font-medium">Нет загруженных технических чертежей</p>
                <p className="text-xs mt-1">Добавьте проекции (перед, спинка, узлы) через форму ниже</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {technicalDrawingsList.map((drw) => {
                  const viewLabels: Record<string, { label: string; badge: string }> = {
                    FRONT: { label: "Вид спереди", badge: "bg-blue-50 text-blue-800 border-blue-200" },
                    BACK: { label: "Вид сзади", badge: "bg-purple-50 text-purple-800 border-purple-200" },
                    SIDE: { label: "Вид сбоку", badge: "bg-slate-50 text-slate-800 border-slate-200" },
                    DETAIL: { label: "Узлы и детали", badge: "bg-amber-50 text-amber-800 border-amber-200" },
                    CONSTRUCTION: { label: "Схема сборки", badge: "bg-emerald-50 text-emerald-800 border-emerald-200" },
                  };
                  const meta = viewLabels[drw.viewType] || { label: drw.viewType, badge: "bg-neutral-50 text-neutral-800 border-neutral-200" };

                  return (
                    <div
                      key={drw.id}
                      className="group relative bg-atelier-surface border border-atelier-border rounded-lg overflow-hidden flex flex-col justify-between hover:border-brand-500 transition-all shadow-xs"
                    >
                      <div className="aspect-video w-full overflow-hidden bg-white relative flex items-center justify-center p-2 border-b border-atelier-border">
                        <img
                          src={drw.imageUrl}
                          alt={drw.title}
                          className="max-h-full max-w-full object-contain"
                        />
                        <div className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border shadow-xs ${meta.badge}`}>
                          {meta.label}
                        </div>
                      </div>

                      <div className="p-3.5 space-y-1.5 bg-white flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-semibold text-xs text-brand-950 truncate" title={drw.title}>
                              {drw.title}
                            </h3>
                            <span className="text-[10px] font-mono text-neutral-400">
                              #{drw.displayOrder}
                            </span>
                          </div>
                          {drw.description && (
                            <p className="text-[11px] text-neutral-500 line-clamp-2 mt-1">
                              {drw.description}
                            </p>
                          )}
                          <div className="mt-2 flex items-center gap-1.5">
                            {drw.status === "PUBLISHED" ? (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Опубликовано (v{drw.version || 1})
                              </span>
                            ) : drw.annotationsJson ? (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                Черновик CAD (v{drw.version || 1})
                              </span>
                            ) : (
                              <span className="text-[10px] text-neutral-400">
                                Без аннотаций
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-neutral-100 flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingCadDrawing(drw)}
                            className="text-[11px] bg-brand-50 hover:bg-brand-100 text-brand-900 px-2 py-1 rounded font-medium flex items-center gap-1 border border-brand-200 transition-colors shadow-xs"
                            title="Открыть CAD-студию для добавления аннотаций"
                          >
                            <PenTool className="w-3.5 h-3.5 text-brand-700" />
                            <span>CAD-студия</span>
                          </button>
                          <div className="flex items-center gap-1">
                            <a
                              href={drw.imageUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-brand-700 hover:text-brand-950 p-1 rounded hover:bg-neutral-50 transition-colors"
                              title="Просмотр исходного файла"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              disabled={deletingDrawingId === drw.id}
                              onClick={() => handleDeleteDrawing(drw.id)}
                              className="text-[11px] text-red-600 hover:text-red-800 p-1 rounded hover:bg-red-50 transition-colors"
                              title="Удалить чертеж"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Форма добавления нового чертежа */}
          <div className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-4">
            <h3 className="font-serif text-base font-bold text-brand-950 flex items-center gap-2">
              <Upload className="w-4 h-4 text-brand-700" />
              <span>Добавить технический чертеж</span>
            </h3>

            {drawingMessage && (
              <div
                className={`p-3 rounded text-xs flex items-center space-x-2 ${
                  drawingMessage.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-red-50 text-red-800 border border-red-200"
                }`}
              >
                {drawingMessage.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                )}
                <span>{drawingMessage.text}</span>
              </div>
            )}

            <form onSubmit={handleUploadDrawingSubmit} className="space-y-4 max-w-2xl">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                    Проекция / Тип чертежа *
                  </label>
                  <select
                    value={drawingViewType}
                    onChange={(e) => setDrawingViewType(e.target.value)}
                    className="w-full text-xs p-2.5 border border-atelier-border rounded bg-white text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  >
                    <option value="FRONT">Вид спереди (FRONT)</option>
                    <option value="BACK">Вид сзади (BACK)</option>
                    <option value="SIDE">Вид сбоку (SIDE)</option>
                    <option value="DETAIL">Узлы и конструктивные детали (DETAIL)</option>
                    <option value="CONSTRUCTION">Схема сборки / раскладки (CONSTRUCTION)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                    Порядок отображения
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={drawingDisplayOrder}
                    onChange={(e) => setDrawingDisplayOrder(parseInt(e.target.value) || 0)}
                    className="w-full text-xs p-2.5 border border-atelier-border rounded text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                  Название чертежа *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Например: Вид спереди — рельефы и лацканы"
                  value={drawingTitle}
                  onChange={(e) => setDrawingTitle(e.target.value)}
                  className="w-full text-xs p-2.5 border border-atelier-border rounded text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                  Описание конструктивных особенностей
                </label>
                <textarea
                  rows={2}
                  placeholder="Пояснение модельных линий, припусков, особенностей обработки..."
                  value={drawingDescription}
                  onChange={(e) => setDrawingDescription(e.target.value)}
                  className="w-full text-xs p-2.5 border border-atelier-border rounded text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>

              {/* Способ загрузки */}
              <div className="space-y-2">
                <div className="flex items-center space-x-4 text-xs">
                  <label className="flex items-center space-x-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="drawingUploadType"
                      checked={drawingUploadType === "file"}
                      onChange={() => setDrawingUploadType("file")}
                    />
                    <span>Загрузить файл с компьютера</span>
                  </label>
                  <label className="flex items-center space-x-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="drawingUploadType"
                      checked={drawingUploadType === "url"}
                      onChange={() => setDrawingUploadType("url")}
                    />
                    <span>Указать URL</span>
                  </label>
                </div>

                {drawingUploadType === "file" ? (
                  <div className="border border-dashed border-atelier-border p-4 rounded text-center">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      onChange={handleDrawingFileChange}
                      className="text-xs text-atelier-muted file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-950 hover:file:bg-brand-100"
                    />
                    <p className="text-[11px] text-atelier-muted mt-1">
                      Форматы: PNG, JPG, WebP или PDF (до 15 МБ)
                    </p>
                  </div>
                ) : (
                  <input
                    type="url"
                    placeholder="https://... или /images/products/..."
                    value={drawingUrlInput}
                    onChange={(e) => setDrawingUrlInput(e.target.value)}
                    className="w-full text-xs p-2.5 border border-atelier-border rounded text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  />
                )}
              </div>

              <Button
                type="submit"
                disabled={isUploadingDrawing || (drawingUploadType === "file" && !drawingFileBase64) || (drawingUploadType === "url" && !drawingUrlInput.trim())}
                isLoading={isUploadingDrawing}
                size="sm"
                className="w-full sm:w-auto"
              >
                Сохранить чертеж
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* ВКЛАДКА 5: 3D-МОДЕЛИ (STAGE 7) */}
      {activeTab === "3d" && (
        <div className="space-y-6">
          {/* Список существующих 3D-моделей */}
          <div className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-brand-950 flex items-center gap-2">
                  <Box className="w-5 h-5 text-[#B77D78]" />
                  <span>3D-модели изделия (GLB / glTF 2.0)</span>
                </h2>
                <p className="text-xs text-atelier-muted">
                  Бинарные 3D-модели одежды из CLO3D/Style3D. Хранятся в отдельном S3-бакете и отображаются во вьюере на странице изделия.
                </p>
              </div>
              <span className="text-xs text-atelier-muted">
                Всего моделей: {models3dList.length}
              </span>
            </div>

            {models3dList.length === 0 ? (
              <div className="py-12 text-center text-atelier-muted border border-dashed border-atelier-border rounded-sm">
                <Box className="w-10 h-10 mx-auto text-neutral-400 mb-2 stroke-1" />
                <p className="text-sm font-medium">Нет загруженных 3D-моделей</p>
                <p className="text-xs mt-1">Загрузите файл формата .glb (до 50 МБ) через форму ниже</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {models3dList.map((model) => (
                  <div
                    key={model.id}
                    className="border border-atelier-border rounded-xl p-4 bg-white flex flex-col justify-between hover:border-[#B77D78] transition-all shadow-xs"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 rounded-lg bg-[#B77D78]/10 text-[#B77D78] flex items-center justify-center font-bold text-xs shrink-0">
                            3D
                          </span>
                          <div>
                            <h3 className="font-semibold text-sm text-neutral-900 leading-snug">
                              {model.title}
                            </h3>
                            <div className="flex items-center gap-2 text-[11px] text-neutral-500 mt-0.5">
                              <span>v{model.version}</span>
                              <span>•</span>
                              <span>{model.format}</span>
                              <span>•</span>
                              <span>{(model.fileSizeBytes / (1024 * 1024)).toFixed(2)} МБ</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {model.isDemo ? (
                            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded border bg-amber-50 text-amber-900 border-amber-300">
                              Демо-прототип
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded border bg-emerald-50 text-emerald-900 border-emerald-300">
                              Производственная (REAL)
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded border ${
                              model.isPublished
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-neutral-100 text-neutral-600 border-neutral-200"
                            }`}
                          >
                            {model.isPublished ? "Опубликовано" : "Черновик"}
                          </span>
                        </div>
                      </div>

                      {/* Meta pills */}
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {model.sampleSize && (
                          <span className="px-2 py-0.5 bg-neutral-100 text-neutral-700 rounded-md">
                            Размер образца: <strong>{model.sampleSize}</strong>
                          </span>
                        )}
                        {model.colorName && (
                          <span className="px-2 py-0.5 bg-neutral-100 text-neutral-700 rounded-md">
                            Цвет: <strong>{model.colorName}</strong>
                          </span>
                        )}
                        {model.variant ? (
                          <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-md">
                            Привязка: {typeof model.variant.size === "object" ? (model.variant.size as any)?.code : model.variant.size} / {typeof model.variant.height === "object" ? (model.variant.height as any)?.code : model.variant.height} см
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-neutral-50 text-neutral-500 rounded-md">
                            Общая модель изделия
                          </span>
                        )}
                      </div>

                      {model.description && (
                        <p className="text-xs text-neutral-600 line-clamp-2">
                          {model.description}
                        </p>
                      )}
                    </div>

                    {/* Action Bar */}
                    <div className="pt-3 border-t border-neutral-100 flex items-center justify-between gap-2 mt-3">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setPreviewingModel3d(model)}
                        className="text-xs flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 text-[#B77D78]" />
                        <span>3D-просмотр</span>
                      </Button>

                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setReplacingModelId(model.id);
                            setModel3dTitle(model.title);
                            setModel3dSampleSize(model.sampleSize || "44 / 170-176");
                            setModel3dColorName(model.colorName || "");
                            setModel3dDescription(model.description || "");
                            setModel3dVariantId(model.variantId || "");
                            setModel3dIsDemo(Boolean(model.isDemo));
                            const formEl = document.getElementById("model-3d-upload-form");
                            formEl?.scrollIntoView({ behavior: "smooth" });
                          }}
                          className="text-xs text-brand-700 hover:text-brand-900 flex items-center gap-1"
                          title="Загрузить обновленный файл модели (версия v+1)"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Заменить</span>
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={togglingModelId === model.id}
                          onClick={() => handleTogglePublishModel3d(model)}
                          className="text-xs text-neutral-600 hover:text-neutral-900"
                        >
                          {togglingModelId === model.id
                            ? "..."
                            : model.isPublished
                            ? "Скрыть"
                            : "Опубликовать"}
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={deletingModelId === model.id}
                          onClick={() => handleDeleteModel3d(model.id)}
                          className="text-xs text-red-600 hover:text-red-800 hover:bg-red-50 p-2"
                          title="Удалить 3D-модель"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Форма загрузки новой 3D-модели */}
          <div id="model-3d-upload-form" className="bg-white border border-atelier-border rounded-sm p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base font-bold text-brand-950 flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#B77D78]" />
                <span>{replacingModelId ? "Загрузить замену 3D-модели (новая ревизия)" : "Загрузить новую 3D-модель (GLB)"}</span>
              </h3>
              {replacingModelId && (
                <button
                  type="button"
                  onClick={() => {
                    setReplacingModelId(null);
                    setModel3dTitle("3D-примерка базовой посадки");
                    setModel3dIsDemo(false);
                  }}
                  className="text-xs text-atelier-muted hover:text-brand-950 underline"
                >
                  Отменить режим замены
                </button>
              )}
            </div>

            {replacingModelId && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Внимание: режим замены модели.</span> Загруженный GLB-файл сохранит историю и создаст версию <strong>v+1</strong>. Предыдущая версия модели будет автоматически скрыта из публикации.
                </div>
              </div>
            )}

            {model3dMessage && (
              <div
                className={`p-3 rounded text-xs flex items-center space-x-2 ${
                  model3dMessage.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-red-50 text-red-800 border border-red-200"
                }`}
              >
                {model3dMessage.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                )}
                <span>{model3dMessage.text}</span>
              </div>
            )}

            <form onSubmit={handleUploadModel3dSubmit} className="space-y-4 max-w-2xl">
              {/* File input for GLB */}
              <div>
                <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                  Файл 3D-модели (.glb, Khronos glTF 2.0, до 50 МБ) *
                </label>
                <div className="border border-dashed border-atelier-border p-4 rounded-lg bg-atelier-surface/50 text-center">
                  <input
                    type="file"
                    accept=".glb,model/gltf-binary"
                    onChange={handleModel3dFileChange}
                    className="text-xs text-atelier-muted file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[#B77D78]/10 file:text-[#B77D78] hover:file:bg-[#B77D78]/20"
                  />
                  {model3dFileName && (
                    <div className="mt-2 text-xs text-neutral-800 font-mono flex items-center justify-center gap-2">
                      <span className="font-semibold">{model3dFileName}</span>
                      <span>({(model3dFileSize / (1024 * 1024)).toFixed(2)} МБ)</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Poster image file */}
              <div>
                <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                  Постер / Заглушка до загрузки 3D (PNG, JPG, WebP)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePosterFileChange}
                  className="text-xs text-atelier-muted file:mr-3 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:bg-neutral-100 hover:file:bg-neutral-200"
                />
              </div>

              {/* Title, sample size, color */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                    Название модели *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Например: Пальто Чолпон — Базовая 3D-посадка"
                    value={model3dTitle}
                    onChange={(e) => setModel3dTitle(e.target.value)}
                    className="w-full text-xs p-2.5 border border-atelier-border rounded text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                    Размер образца *
                  </label>
                  <input
                    type="text"
                    placeholder="Например: 44 / 170"
                    value={model3dSampleSize}
                    onChange={(e) => setModel3dSampleSize(e.target.value)}
                    className="w-full text-xs p-2.5 border border-atelier-border rounded text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                    Цвет / Материал симуляции
                  </label>
                  <input
                    type="text"
                    placeholder="Например: Терракотовый кашемир"
                    value={model3dColorName}
                    onChange={(e) => setModel3dColorName(e.target.value)}
                    className="w-full text-xs p-2.5 border border-atelier-border rounded text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                    Привязка к варианту изделия
                  </label>
                  <select
                    value={model3dVariantId}
                    onChange={(e) => setModel3dVariantId(e.target.value)}
                    className="w-full text-xs p-2.5 border border-atelier-border rounded bg-white text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  >
                    <option value="">Общая 3D-модель для всего изделия</option>
                    {product.variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.sku} (Размер {v.size?.code}, Рост {v.height?.code}, Формат {v.format?.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                  Заметки конструктора / Описание
                </label>
                <textarea
                  rows={2}
                  placeholder="Особенности кроя, посадки и динамики изделия в CLO3D..."
                  value={model3dDescription}
                  onChange={(e) => setModel3dDescription(e.target.value)}
                  className="w-full text-xs p-2.5 border border-atelier-border rounded text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="publishCheckbox"
                  checked={model3dIsPublished}
                  onChange={(e) => setModel3dIsPublished(e.target.checked)}
                  className="rounded border-atelier-border text-[#B77D78] focus:ring-[#B77D78]"
                />
                <label htmlFor="publishCheckbox" className="text-xs text-neutral-800 cursor-pointer">
                  Опубликовать на витрине сразу после проверки и загрузки
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isDemoCheckbox"
                  checked={model3dIsDemo}
                  onChange={(e) => setModel3dIsDemo(e.target.checked)}
                  className="rounded border-atelier-border text-amber-600 focus:ring-amber-500"
                />
                <label htmlFor="isDemoCheckbox" className="text-xs text-neutral-800 cursor-pointer">
                  Пометить как демонстрационный прототип (DEMO) — тест движка/рендера до готовности посадки в CLO3D
                </label>
              </div>

              <Button
                type="submit"
                disabled={isUploadingModel3d || !model3dFileBase64}
                isLoading={isUploadingModel3d}
                size="sm"
                className="w-full sm:w-auto"
              >
                Проверить и сохранить 3D-модель
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* МОДАЛЬНОЕ ОКНО ЗАГРУЗКИ / ЗАМЕНЫ PDF */}
      {selectedVariant && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-sm border border-atelier-border max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-atelier-border pb-3">
              <div>
                <h3 className="font-serif text-lg font-bold text-brand-950 flex items-center space-x-2">
                  <FileText className="w-5 h-5 text-brand-700" />
                  <span>Загрузка PDF-выкройки</span>
                </h3>
                <p className="text-xs text-atelier-muted">
                  Размер {selectedVariant.size?.code} • Рост {selectedVariant.height?.code} см • Формат {selectedVariant.format?.code}
                </p>
              </div>
              <button
                onClick={() => setSelectedVariant(null)}
                className="text-atelier-muted hover:text-brand-950 min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-sm"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Карточка ожидаемого имени файла (P0-3) */}
            {product && (
              <div className="p-3 bg-atelier-surface border border-atelier-border rounded-sm text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-atelier-charcoal">
                    Товар: {product.title}
                  </span>
                  <span className="font-mono text-[11px] text-atelier-muted">
                    SKU: {selectedVariant.sku}
                  </span>
                </div>
                <div>
                  <span className="text-atelier-muted block text-[11px]">
                    Ожидаемое каноническое имя файла (Стандарт Stage 5.1):
                  </span>
                  <code className="block mt-1 font-mono font-bold text-xs bg-white px-2 py-1 rounded border border-atelier-border text-brand-950 break-all select-all">
                    {`${product.slug}-${selectedVariant.size?.code}-${selectedVariant.height?.code}-${selectedVariant.format?.code}.pdf`}
                  </code>
                </div>
              </div>
            )}

            {pdfMessage && (
              <div
                className={`p-3 rounded-sm text-xs flex items-center space-x-2 ${
                  pdfMessage.type === "success"
                    ? "bg-green-50 text-green-800 border border-green-200"
                    : "bg-red-50 text-red-800 border border-red-200"
                }`}
              >
                {pdfMessage.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <span>{pdfMessage.text}</span>
              </div>
            )}

            <form onSubmit={handleUploadPdfSubmit} className="space-y-4">
              <div className="flex border-b border-atelier-border space-x-4 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setPdfUploadType("file")}
                  className={`pb-2 border-b-2 transition-all flex items-center space-x-1.5 ${
                    pdfUploadType === "file"
                      ? "border-brand-900 text-brand-950"
                      : "border-transparent text-atelier-muted hover:text-brand-950"
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Файл с компьютера (PDF)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPdfUploadType("url")}
                  className={`pb-2 border-b-2 transition-all flex items-center space-x-1.5 ${
                    pdfUploadType === "url"
                      ? "border-brand-900 text-brand-950"
                      : "border-transparent text-atelier-muted hover:text-brand-950"
                  }`}
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                  <span>Загрузить по ссылке (URL)</span>
                </button>
              </div>

              {pdfUploadType === "file" ? (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-2">
                    Выберите PDF-файл (до 30 МБ) *
                  </label>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handlePdfFileChange}
                    className="text-xs text-atelier-charcoal file:mr-3 file:py-2 file:px-4 file:rounded-sm file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-900 hover:file:bg-brand-100 cursor-pointer"
                  />
                  {pdfFileName && (
                    <p className="text-xs text-atelier-charcoal font-medium mt-1">
                      Выбран файл: <span className="font-mono font-bold">{pdfFileName}</span>
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-2">
                    Прямая ссылка на PDF-файл *
                  </label>
                  <input
                    type="url"
                    value={pdfUrlInput}
                    onChange={(e) => setPdfUrlInput(e.target.value)}
                    placeholder="https://example.com/files/pattern-42-164-A4.pdf"
                    className="w-full px-3 py-2 text-sm border border-atelier-border rounded-sm focus:outline-none focus:border-brand-500"
                  />
                </div>
              )}

              {/* Индикатор совпадения имени файла (P0-3) */}
              {(() => {
                const modalExpected = product && selectedVariant
                  ? `${product.slug}-${selectedVariant.size?.code}-${selectedVariant.height?.code}-${selectedVariant.format?.code}.pdf`
                  : "";
                const currentName = pdfUploadType === "file"
                  ? pdfFileName.trim()
                  : (pdfUrlInput.trim().split("/").pop()?.split("?")[0] || "").trim();

                if (!currentName || !modalExpected) return null;

                const isExactMatch = currentName === modalExpected;
                const isCaseMatch = currentName.toLowerCase() === modalExpected.toLowerCase();
                const isAllowed = isExactMatch || isCaseMatch || autoCanonicalRename;

                return (
                  <div className="space-y-2">
                    <div
                      className={`p-2.5 rounded text-xs flex items-center space-x-2 ${
                        isAllowed
                          ? "bg-emerald-50 text-emerald-900 border border-emerald-300"
                          : "bg-red-50 text-red-900 border border-red-300"
                      }`}
                    >
                      {isExactMatch ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>✓ Имя файла точно соответствует стандарту ({currentName})</span>
                        </>
                      ) : isAllowed ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>
                            ✓ Файл &quot;{currentName}&quot; будет сохранён как: <strong className="font-mono">{modalExpected}</strong>
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                          <span>
                            ❌ Несоответствие: выбран &quot;{currentName}&quot;, требуется &quot;{modalExpected}&quot;.
                          </span>
                        </>
                      )}
                    </div>

                    <label className="flex items-center space-x-2 text-xs text-atelier-charcoal cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoCanonicalRename}
                        onChange={(e) => setAutoCanonicalRename(e.target.checked)}
                        className="rounded border-atelier-border text-brand-900 focus:ring-brand-500"
                      />
                      <span>Привести имя файла к каноническому стандарту (<code className="font-mono font-bold text-[11px]">{modalExpected}</code>)</span>
                    </label>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                  Примечание к версии (Changelog)
                </label>
                <input
                  type="text"
                  value={pdfChangelog}
                  onChange={(e) => setPdfChangelog(e.target.value)}
                  placeholder="Например: Первоначальный релиз или Исправлена длина рукава"
                  className="w-full px-3 py-2 text-sm border border-atelier-border rounded-sm focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="flex flex-wrap sm:flex-nowrap justify-end gap-2 pt-2 border-t border-atelier-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-[44px] px-4 text-xs sm:h-9 sm:min-h-0 sm:px-3"
                  onClick={() => setSelectedVariant(null)}
                >
                  Отмена
                </Button>
                {(() => {
                  const modalExpected = product && selectedVariant
                    ? `${product.slug}-${selectedVariant.size?.code}-${selectedVariant.height?.code}-${selectedVariant.format?.code}.pdf`
                    : "";
                  const currentName = pdfUploadType === "file"
                    ? pdfFileName.trim()
                    : (pdfUrlInput.trim().split("/").pop()?.split("?")[0] || "").trim();
                  const isMatching = !currentName || (
                    currentName === modalExpected ||
                    currentName.toLowerCase() === modalExpected.toLowerCase() ||
                    autoCanonicalRename
                  );

                  return (
                    <Button
                      type="submit"
                      size="sm"
                      isLoading={isUploadingPdf}
                      disabled={
                        isUploadingPdf ||
                        !currentName ||
                        !isMatching ||
                        (pdfUploadType === "file" ? !pdfFileBase64 : !pdfUrlInput.trim())
                      }
                      className="min-h-[44px] px-5 text-xs sm:h-9 sm:min-h-0 sm:px-4 bg-brand-900 hover:bg-brand-950 text-white disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                    >
                      <Upload className="w-3.5 h-3.5 mr-1" />
                      Сохранить в хранилище
                    </Button>
                  );
                })()}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* МОДАЛЬНОЕ ОКНО РЕДАКТИРОВАНИЯ ЦЕНЫ ВАРИАНТА (Stage 5.25) */}
      {priceModalVariant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-sm border border-atelier-border max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-atelier-border pb-3">
              <div>
                <h3 className="font-serif text-base font-bold text-brand-950">
                  Установка цены варианта
                </h3>
                <p className="text-xs text-atelier-muted">
                  Размер {priceModalVariant.size?.code} | Рост {priceModalVariant.height?.code} см | Формат {priceModalVariant.format?.code}
                </p>
              </div>
              <button
                onClick={() => setPriceModalVariant(null)}
                className="text-atelier-muted hover:text-brand-950 min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-sm"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-atelier-charcoal space-y-2 bg-atelier-surface/60 p-3 rounded border border-atelier-border">
              <div className="flex justify-between">
                <span className="text-atelier-muted">Артикул (SKU):</span>
                <span className="font-mono font-bold">{priceModalVariant.sku}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-atelier-muted">Базовая цена выкройки:</span>
                <span className="font-semibold">{product?.basePrice} сом</span>
              </div>
              {product?.bundlePrice && priceModalVariant.size?.code === "ALL" && (
                <div className="flex justify-between">
                  <span className="text-atelier-muted">Цена комплекта (bundle):</span>
                  <span className="font-semibold">{product.bundlePrice} сом</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-atelier-muted">Текущая цена варианта:</span>
                <span className="font-semibold text-brand-950">
                  {priceModalVariant.priceOverride !== null && priceModalVariant.priceOverride !== undefined
                    ? `${priceModalVariant.priceOverride} сом (индивидуальная)`
                    : `${priceModalVariant.size?.code === "ALL" && product?.bundlePrice ? product.bundlePrice : product?.basePrice} сом (наследуется)`}
                </span>
              </div>
            </div>

            {priceError && (
              <div className="p-2.5 rounded text-xs bg-red-50 text-red-900 border border-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{priceError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const num = parseFloat(priceInputValue.trim());
                if (isNaN(num) || num <= 0) {
                  setPriceError("Введите корректную положительную цену больше нуля");
                  return;
                }
                handleSaveVariantPrice(priceModalVariant.id, num);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                  Индивидуальная цена (сом) *
                </label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  value={priceInputValue}
                  onChange={(e) => {
                    setPriceInputValue(e.target.value);
                    setPriceError(null);
                  }}
                  placeholder={`Например: ${product?.basePrice || 350}`}
                  className="w-full px-3 py-2 min-h-[44px] text-sm border border-atelier-border rounded-sm focus:outline-none focus:border-brand-500 font-mono"
                  autoFocus
                />
                <p className="text-[11px] text-atelier-muted mt-1">
                  Укажите индивидуальную цену для этого размера и формата.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row justify-between gap-2 pt-2 border-t border-atelier-border">
                {priceModalVariant.priceOverride !== null && priceModalVariant.priceOverride !== undefined ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSavingPrice}
                    className="min-h-[44px] px-4 text-xs sm:h-9 sm:min-h-0 sm:px-3 text-red-700 hover:bg-red-50 border-red-200"
                    onClick={() => handleSaveVariantPrice(priceModalVariant.id, null)}
                  >
                    Сбросить к базовой
                  </Button>
                ) : <span />}

                <div className="flex flex-wrap sm:flex-nowrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-[44px] px-4 text-xs sm:h-9 sm:min-h-0 sm:px-3"
                    onClick={() => setPriceModalVariant(null)}
                  >
                    Отмена
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    isLoading={isSavingPrice}
                    className="min-h-[44px] px-5 text-xs sm:h-9 sm:min-h-0 sm:px-4 bg-brand-900 hover:bg-brand-950 text-white font-medium"
                  >
                    Сохранить цену
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* МОДАЛЬНОЕ ОКНО МАССОВОЙ УСТАНОВКИ ЦЕН ПО ФОРМАТУ (Stage 5.25) */}
      {isFormatPriceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-sm border border-atelier-border max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-atelier-border pb-3">
              <div>
                <h3 className="font-serif text-base font-bold text-brand-950">
                  Установка цен по формату выкройки
                </h3>
                <p className="text-xs text-atelier-muted">
                  Массово обновить цену для всех размеров выбранного формата
                </p>
              </div>
              <button
                onClick={() => setIsFormatPriceModalOpen(false)}
                className="text-atelier-muted hover:text-brand-950 min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-sm"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formatPriceError && (
              <div className="p-2.5 rounded text-xs bg-red-50 text-red-900 border border-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{formatPriceError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!selectedFormatForPricing) {
                  setFormatPriceError("Выберите формат выкройки");
                  return;
                }
                const num = parseFloat(formatPriceInputValue.trim());
                if (isNaN(num) || num <= 0) {
                  setFormatPriceError("Введите корректную положительную цену больше нуля");
                  return;
                }
                handleSaveFormatPrices(selectedFormatForPricing, num);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                  Формат выкройки *
                </label>
                <select
                  value={selectedFormatForPricing}
                  onChange={(e) => {
                    setSelectedFormatForPricing(e.target.value);
                    setFormatPriceError(null);
                  }}
                  className="w-full px-3 py-2 min-h-[44px] text-sm border border-atelier-border rounded-sm bg-white focus:outline-none focus:border-brand-500"
                >
                  <option value="">-- Выберите формат --</option>
                  {uniqueFormats.map((fmt) => (
                    <option key={fmt.id} value={fmt.id}>
                      {fmt.label || fmt.code} ({fmt.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-atelier-charcoal mb-1">
                  Новая цена для всех размеров этого формата (сом) *
                </label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  value={formatPriceInputValue}
                  onChange={(e) => {
                    setFormatPriceInputValue(e.target.value);
                    setFormatPriceError(null);
                  }}
                  placeholder={`Например: 450`}
                  className="w-full px-3 py-2 min-h-[44px] text-sm border border-atelier-border rounded-sm focus:outline-none focus:border-brand-500 font-mono"
                />
                <p className="text-[11px] text-atelier-muted mt-1">
                  Цена будет установлена для всех вариантов указанного формата (например, Plotter 900).
                </p>
              </div>

              <div className="flex flex-col sm:flex-row justify-between gap-2 pt-2 border-t border-atelier-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSavingFormatPrices || !selectedFormatForPricing}
                  className="min-h-[44px] px-4 text-xs sm:h-9 sm:min-h-0 sm:px-3 text-red-700 hover:bg-red-50 border-red-200"
                  onClick={() => {
                    if (selectedFormatForPricing) {
                      handleSaveFormatPrices(selectedFormatForPricing, null);
                    }
                  }}
                >
                  Сбросить к базовой
                </Button>

                <div className="flex flex-wrap sm:flex-nowrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-[44px] px-4 text-xs sm:h-9 sm:min-h-0 sm:px-3"
                    onClick={() => setIsFormatPriceModalOpen(false)}
                  >
                    Отмена
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    isLoading={isSavingFormatPrices}
                    disabled={isSavingFormatPrices || !selectedFormatForPricing}
                    className="min-h-[44px] px-5 text-xs sm:h-9 sm:min-h-0 sm:px-4 bg-brand-900 hover:bg-brand-950 text-white font-medium"
                  >
                    Применить ко всем
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* МОДАЛЬНОЕ ОКНО ПРЕДПРОСМОТРА 3D-МОДЕЛИ (STAGE 7) */}
      {previewingModel3d && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-atelier-border max-w-3xl w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-atelier-border pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-[#B77D78]/10 text-[#B77D78] font-bold text-xs flex items-center justify-center">
                  3D
                </span>
                <div>
                  <h3 className="font-serif text-base font-bold text-brand-950">
                    {previewingModel3d.title}
                  </h3>
                  <p className="text-xs text-atelier-muted">
                    Размер образца: {previewingModel3d.sampleSize || "44"} • v{previewingModel3d.version}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewingModel3d(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl overflow-hidden">
              <GarmentModelViewer models={[previewingModel3d as any]} />
            </div>

            <div className="flex justify-end pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPreviewingModel3d(null)}
              >
                Закрыть предпросмотр
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* МОДАЛЬНЫЙ ПОЛНОЭКРАННЫЙ РЕДАКТОР CAD-СТУДИИ (STAGE 7.1) */}
      {editingCadDrawing && (
        <CadStudioEditor
          drawing={editingCadDrawing}
          onClose={() => setEditingCadDrawing(null)}
          onSaved={(updated) => {
            setTechnicalDrawingsList((prev) =>
              prev.map((d) => (d.id === updated.id ? { ...d, ...updated } : d))
            );
          }}
        />
      )}
    </div>
  );
}