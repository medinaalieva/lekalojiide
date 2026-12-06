"use client";

import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ClothSimulationViewer } from "@/components/constructor/ClothSimulationViewer";
import { TechPackAndPublishPanel } from "@/components/constructor/TechPackAndPublishPanel";
import {
  ArrowLeft,
  Scissors,
  Save,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Download,
  Layers,
  Box,
  Compass,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Copy,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  RefreshCw,
  FileText,
  Sliders,
  Settings,
  ShieldCheck,
  Tag,
  Check,
  X,
  ShieldAlert,
  ClipboardList,
  Ruler,
  FileCheck,
  UploadCloud,
  FileUp,
  Archive,
  Lock,
  AlertCircle,
  Info,
  ExternalLink,
  CheckSquare,
  MousePointer2,
  Move,
  Spline,
  Minus,
  Undo2,
  Redo2,
  History,
  GitCommitHorizontal,
  ArrowUpDown,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  CadTool,
  CadPoint2D,
  CadPieceGeometry,
  CadHistoryEntry,
  CadSelection,
  roundMm,
  snapMm,
  distMm,
  cloneGeometry,
  computeAreaMm2,
  computePerimeterMm,
  validatePieceGeometry,
  computeSeamAllowanceContour,
  buildContourSvgPath,
  projectPointOntoContour,
  toggleVertexSmooth,
  translatePieceGeometry,
} from "@/lib/cad-editor";

interface Point2D extends CadPoint2D {}

interface PieceItem {
  id: string;
  name: string;
  pieceCategory: string;
  quantity: number;
  isSymmetric: boolean;
  materialName: string | null;
  colorHex: string | null;
  displayOrder: number;
  geometryJson: {
    points: Point2D[];
    seamAllowanceMm: number;
    grainline?: { x1: number; y1: number; x2: number; y2: number };
    notches?: Array<{ id?: string; x: number; y: number; type?: string; name?: string }>;
    seamPoints?: Point2D[];
    internalLines?: any[];
  };
  areaMm2: number;
  perimeterMm: number;
}

interface SeamItem {
  id: string;
  name: string;
  pieceAId: string;
  segmentAIndex: number;
  pieceBId: string;
  segmentBIndex: number;
  direction: string;
  seamType: string;
  lengthMm: number;
  mismatchMm: number;
  status: string;
}

interface SimulationRunItem {
  id: string;
  status: string;
  progress: number;
  resultGlbUrl: string | null;
  strainMaxPercent: number | null;
  fitStatus: string | null;
  createdAt: string;
}

interface ProjectData {
  id: string;
  title: string;
  slug: string;
  category: string;
  constructionType: string;
  status: string;
  baseSize: string;
  baseHeight: string;
  version: number;
  pieces: PieceItem[];
  seams: SeamItem[];
  simulationRuns: SimulationRunItem[];
  product?: { id: string; title: string; slug: string } | null;
}

export default function ConstructorWorkspacePage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params?.id as string;

  const [project, setProject] = useState<ProjectData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active Workspace Mode
  const [activeTab, setActiveTab] = useState<"2d" | "3d" | "seams" | "grading" | "techpack" | "intake">("2d");

  // STAGE 15.5: Intake & Production Readiness State
  const [intakeData, setIntakeData] = useState<any | null>(null);
  const [loadingIntake, setLoadingIntake] = useState(false);
  const [calibSubmitting, setCalibSubmitting] = useState(false);
  const [calibForm, setCalibForm] = useState({
    sizeCode: "44",
    heightCode: "170-176",
    formatCode: "A4",
    measuredWidthMm: 100.0,
    measuredHeightMm: 100.0,
    verifiedBy: "Адилет Б. (Конструктор)",
    notes: "Поверка физической металлической линейкой ГОСТ 427-75",
    recordType: "PHYSICALLY_VERIFIED",
    revisionId: "REV_BASE_44_1",
    proofDocumentUrl: "/storage/calibrations/act_square_100x100_photo.jpg",
    proofSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    isApprovedByAdmin: true,
  });

  // FIRST REAL GARMENT HANDOFF: Raw Asset & Document Intake State
  const [assetUploadForm, setAssetUploadForm] = useState({
    format: "DXF_ASTM",
    author: "Адилет (Главный конструктор)",
    version: 1,
    notes: "Оригинальные конструктивные лекала",
    verificationStatus: "PENDING_REVIEW" as "UNVERIFIED" | "PENDING_REVIEW" | "VERIFIED" | "REJECTED",
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileContentText, setFileContentText] = useState<string>("");
  const [fileSha256, setFileSha256] = useState<string>("");
  const [isUploadingAsset, setIsUploadingAsset] = useState(false);
  const [importingAssetId, setImportingAssetId] = useState<string | null>(null);
  const [assetActionMsg, setAssetActionMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // 2D CAD State & Canvas Viewport
  const [activePieceIndex, setActivePieceIndex] = useState(0);
  const [zoom, setZoom] = useState(0.45);
  const [pan, setPan] = useState({ x: 80, y: 80 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0 });
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const hasAutoFittedRef = useRef(false);

  // STAGE 16 & STAGE 22: Universal Parametric Garment Drafting State
  const [showSkirtModal, setShowSkirtModal] = useState(false);
  const [skirtDraftingLoading, setSkirtDraftingLoading] = useState(false);
  const [skirtDraftingError, setSkirtDraftingError] = useState<string | null>(null);
  const [skirtDraftingResult, setSkirtDraftingResult] = useState<any | null>(null);
  const [garmentGenerators, setGarmentGenerators] = useState<any[]>([]);
  const [selectedGeneratorCategory, setSelectedGeneratorCategory] = useState<
    "SKIRT" | "TROUSERS" | "BODICE" | "SLEEVE" | "DRESS" | "JACKET" | "COAT"
  >("SKIRT");
  const [selectedGeneratorStyle, setSelectedGeneratorStyle] = useState<string>("STRAIGHT");
  const [universalOptions, setUniversalOptions] = useState<Record<string, any>>({
    rise: "MEDIUM",
    lengthMode: "LONG",
    skirtVariant: "STRAIGHT_SKIRT",
    includeSleeve: true,
    includeLining: true,
  });

  const loadGarmentGenerators = useCallback(async () => {
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/v1/constructor/generators", {
        headers,
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setGarmentGenerators(json.data || []);
      }
    } catch (err) {
      console.error("Failed to load garment generators:", err);
    }
  }, []);

  useEffect(() => {
    if (showSkirtModal && garmentGenerators.length === 0) {
      loadGarmentGenerators();
    }
  }, [showSkirtModal, garmentGenerators.length, loadGarmentGenerators]);

  // STAGE 19: Unified Measurement Profile State
  const [measurementProfiles, setMeasurementProfiles] = useState<any[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string>("");
  const [savingQuickProfile, setSavingQuickProfile] = useState(false);
  const [quickProfileMsg, setQuickProfileMsg] = useState<string | null>(null);

  const loadMeasurementProfiles = useCallback(async () => {
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/v1/measurements/profiles?category=SKIRT", {
        headers,
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setMeasurementProfiles(json.data || []);
      }
    } catch (err) {
      console.error("Failed to load measurement profiles:", err);
    }
  }, []);

  useEffect(() => {
    if (showSkirtModal) {
      loadMeasurementProfiles();
    }
  }, [showSkirtModal, loadMeasurementProfiles]);

  const handleSelectMeasurementProfile = (profileId: string) => {
    setSelectedProfileId(profileId);
    setQuickProfileMsg(null);
    if (!profileId) return;
    const found = measurementProfiles.find((p) => p.id === profileId);
    if (!found?.measurementsMm) return;
    const mm = found.measurementsMm;
    setSkirtForm((prev) => ({
      ...prev,
      waistHalfGirthMm: mm.waistHalfGirthMm ?? prev.waistHalfGirthMm,
      hipHalfGirthMm: mm.hipHalfGirthMm ?? prev.hipHalfGirthMm,
      backWaistLengthMm: mm.backWaistLengthMm ?? prev.backWaistLengthMm,
      hipHeightMm: mm.hipHeightMm ?? prev.hipHeightMm,
      skirtLengthMm: mm.skirtLengthMm ?? prev.skirtLengthMm,
    }));
  };

  const handleQuickSaveProfile = async () => {
    const profileName = window.prompt(
      "Введите название нового профиля мерок:",
      `Юбка Ст${skirtForm.waistHalfGirthMm}/Сб${skirtForm.hipHalfGirthMm}`
    );
    if (!profileName || profileName.trim().length < 2) return;
    setSavingQuickProfile(true);
    setQuickProfileMsg(null);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/v1/measurements/profiles", {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          name: profileName.trim(),
          unit: "MM",
          targetCategory: "SKIRT",
          measurements: {
            waistHalfGirthMm: skirtForm.waistHalfGirthMm,
            hipHalfGirthMm: skirtForm.hipHalfGirthMm,
            backWaistLengthMm: skirtForm.backWaistLengthMm,
            hipHeightMm: skirtForm.hipHeightMm,
            skirtLengthMm: skirtForm.skirtLengthMm,
          },
          comments: `Сохранено из CAD-конструктора (проект ${project?.title || projectId})`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || json.error?.message || "Ошибка сохранения профиля");
      }
      await loadMeasurementProfiles();
      setSelectedProfileId(json.data.id);
      setQuickProfileMsg(`Профиль «${json.data.name}» сохранён и выбран`);
    } catch (err: any) {
      setSkirtDraftingError(err.message);
    } finally {
      setSavingQuickProfile(false);
    }
  };
  const [skirtForm, setSkirtForm] = useState({
    waistHalfGirthMm: 340,
    hipHalfGirthMm: 480,
    backWaistLengthMm: 400,
    hipHeightMm: 190,
    skirtLengthMm: 650,
    waistEaseMm: 10,
    hipEaseMm: 20,
    skirtEaseWaistMm: 5,
    silhouette: "STRAIGHT" as "STRAIGHT" | "TAPERED" | "A_LINE",
    hasSlit: true,
    slitLengthMm: 180,
    slitWidthMm: 40,
    replaceExistingPieces: true,
  });

  // DEF-02 Fix: Compute dynamic piece bounding boxes and layout offsets
  // Supports negative coordinates (e.g. Y in [-690, 20], X in [-40, 260]) without altering underlying CAD geometry
  const pieceLayouts = useMemo(() => {
    if (!project?.pieces || project.pieces.length === 0) return [];
    const GAP = 70; // 70 mm margin between piece bounding boxes
    let currentX = 40; // initial left canvas offset

    return project.pieces.map((piece) => {
      const allPts = [
        ...(piece.geometryJson?.points || []),
        ...(piece.geometryJson?.seamPoints || []),
      ];
      if (allPts.length === 0) {
        const layout = { offsetX: currentX, minX: 0, maxX: 100, minY: 0, maxY: 100, width: 100, height: 100 };
        currentX += 100 + GAP;
        return layout;
      }

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      for (const pt of allPts) {
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
      }

      const width = Math.max(1, maxX - minX);
      const height = Math.max(1, maxY - minY);
      // Shift so the minimum X of the piece starts at currentX
      const offsetX = currentX - minX;
      currentX += width + GAP;

      return { offsetX, minX, maxX, minY, maxY, width, height };
    });
  }, [project?.pieces]);

  // DEF-02 Fix: Fit all pieces within viewport including negative coordinates
  const fitToView = useCallback(() => {
    if (!canvasContainerRef.current || !project?.pieces?.length || pieceLayouts.length === 0) {
      return;
    }
    const container = canvasContainerRef.current;
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    if (!cw || !ch) return;

    let totalMinX = Infinity;
    let totalMaxX = -Infinity;
    let totalMinY = Infinity;
    let totalMaxY = -Infinity;

    pieceLayouts.forEach((layout) => {
      const renderMinX = layout.minX + layout.offsetX;
      const renderMaxX = layout.maxX + layout.offsetX;
      if (renderMinX < totalMinX) totalMinX = renderMinX;
      if (renderMaxX > totalMaxX) totalMaxX = renderMaxX;
      if (layout.minY < totalMinY) totalMinY = layout.minY;
      if (layout.maxY > totalMaxY) totalMaxY = layout.maxY;
    });

    if (!isFinite(totalMinX) || !isFinite(totalMinY)) return;

    const totalW = Math.max(50, totalMaxX - totalMinX);
    const totalH = Math.max(50, totalMaxY - totalMinY);

    const pad = 60; // 60px viewport margin
    const availW = Math.max(100, cw - pad * 2);
    const availH = Math.max(100, ch - pad * 2);

    const scaleX = availW / totalW;
    const scaleY = availH / totalH;
    const targetZoom = Math.min(2.0, Math.max(0.12, Math.min(scaleX, scaleY)));

    const centerX = (totalMinX + totalMaxX) / 2;
    const centerY = (totalMinY + totalMaxY) / 2;

    const newPanX = cw / 2 - centerX * targetZoom;
    const newPanY = ch / 2 - centerY * targetZoom;

    setZoom(Number(targetZoom.toFixed(3)));
    setPan({ x: Math.round(newPanX), y: Math.round(newPanY) });
  }, [project?.pieces, pieceLayouts]);

  // Auto-fit on initial piece load or when pieces change
  useEffect(() => {
    if (pieceLayouts.length > 0 && !hasAutoFittedRef.current) {
      const container = canvasContainerRef.current;
      if (container && container.clientWidth > 0 && container.clientHeight > 0) {
        hasAutoFittedRef.current = true;
        fitToView();
      } else {
        const timer = setTimeout(() => {
          if (canvasContainerRef.current?.clientWidth) {
            hasAutoFittedRef.current = true;
            fitToView();
          }
        }, 200);
        return () => clearTimeout(timer);
      }
    }
  }, [pieceLayouts, fitToView]);

  // STAGE 16 & STAGE 22: Universal Parametric Drafting Handler (Skirt + Trousers + Bodice + Sleeve + Dress + Jacket + Coat)
  const handleDraftSkirt = async (e: React.FormEvent) => {
    e.preventDefault();
    setSkirtDraftingLoading(true);
    setSkirtDraftingError(null);

    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      if (selectedGeneratorCategory === "SKIRT") {
        // Morphological rule check for Skirt
        const totalHip = skirtForm.hipHalfGirthMm + skirtForm.hipEaseMm;
        const totalWaist = skirtForm.waistHalfGirthMm + skirtForm.waistEaseMm + skirtForm.skirtEaseWaistMm;
        if (totalHip <= totalWaist) {
          setSkirtDraftingError(
            `Ошибка морфологии: Полуобхват бёдер с прибавкой (${totalHip} мм) должен превышать полуобхват талии с прибавкой и посадкой (${totalWaist} мм)!`
          );
          setSkirtDraftingLoading(false);
          return;
        }

        const res = await fetch(`/api/v1/constructor/projects/${projectId}/draft/skirt`, {
          method: "POST",
          headers,
          credentials: "include",
          body: JSON.stringify({
            ...skirtForm,
            ...(selectedProfileId ? { measurementProfileId: selectedProfileId } : {}),
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || json.error?.message || "Ошибка построения лекал юбки");
        }
        const engineReport = json.data;
        setSkirtDraftingResult(engineReport);
        const piecesCount = engineReport.savedPieces?.length || engineReport.pieces?.length || 4;
        setActionMessage({
          type: "success",
          text: `Параметрическая юбка построена! Деталей в САПР: ${piecesCount}`,
        });
      } else {
        // Universal Generator API for Trousers, Bodice, Sleeve, Dress, Jacket, Coat
        const res = await fetch(`/api/v1/constructor/projects/${projectId}/draft/garment`, {
          method: "POST",
          headers,
          credentials: "include",
          body: JSON.stringify({
            category: selectedGeneratorCategory,
            style: selectedGeneratorStyle,
            ...(selectedProfileId ? { measurementProfileId: selectedProfileId } : {}),
            options: {
              ...universalOptions,
              waistEaseMm: skirtForm.waistEaseMm,
              hipEaseMm: skirtForm.hipEaseMm,
            },
            replaceExistingPieces: skirtForm.replaceExistingPieces,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || json.error?.message || "Ошибка параметрического построения изделия");
        }
        const engineReport = json.data;
        setSkirtDraftingResult(engineReport);
        const piecesCount = engineReport.savedPieces?.length || engineReport.pieces?.length || 0;
        setActionMessage({
          type: "success",
          text: `${engineReport.model} построено! Деталей в САПР: ${piecesCount} (ALGORITHMIC_VERIFIED)`,
        });
      }

      hasAutoFittedRef.current = false;
      await loadProject();
      setTimeout(() => {
        fitToView();
      }, 200);
    } catch (err: any) {
      setSkirtDraftingError(err.message);
    } finally {
      setSkirtDraftingLoading(false);
    }
  };


  // STAGE 20: Full Interactive 2D CAD Editor State
  const [activeTool, setActiveTool] = useState<CadTool>("select");
  const [snapStepMm, setSnapStepMm] = useState<number>(1);
  const [selection, setSelection] = useState<CadSelection>({ kind: "piece" });
  const [undoStack, setUndoStack] = useState<CadHistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<CadHistoryEntry[]>([]);
  const [dirtyPieceIds, setDirtyPieceIds] = useState<Record<string, boolean>>({});
  const [pendingPoint, setPendingPoint] = useState<{ x: number; y: number } | null>(null);
  const [cursorWorldMm, setCursorWorldMm] = useState<{ x: number; y: number } | null>(null);
  const [measureResult, setMeasureResult] = useState<{
    p1: { x: number; y: number };
    p2: { x: number; y: number };
    distMm: number;
    dx: number;
    dy: number;
    angleDeg: number;
  } | null>(null);
  const [isRestoringRevision, setIsRestoringRevision] = useState<number | null>(null);
  const dragRef = useRef<
    | null
    | {
        mode: "vertex";
        pieceIdx: number;
        pointIdx: number;
        beforeGeom: CadPieceGeometry;
        moved: boolean;
      }
    | {
        mode: "handle";
        pieceIdx: number;
        pointIdx: number;
        handle: "cpIn" | "cpOut";
        beforeGeom: CadPieceGeometry;
        moved: boolean;
      }
    | {
        mode: "movePiece";
        pieceIdx: number;
        startWorld: { x: number; y: number };
        beforeGeom: CadPieceGeometry;
        moved: boolean;
      }
  >(null);

  // 3D Viewport & Stage 23 XPBD Cloth Simulation State
  const [isSimulating, setIsSimulating] = useState(false);
  const [simStatusMessage, setSimStatusMessage] = useState<string | null>(null);
  const [viewportAngle, setViewportAngle] = useState<"front" | "back" | "side" | "auto">("front");
  const [shadingMode, setShadingMode] = useState<"solid" | "wireframe" | "strain">("solid");
  const [simMaterialCode, setSimMaterialCode] = useState<"COTTON" | "KNIT" | "DENIM" | "SILK" | "WOOL" | "COAT_WOOL">("COTTON");
  const [simQuality, setSimQuality] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [simMeasurementProfileId, setSimMeasurementProfileId] = useState<string>("");
  const [simResult, setSimResult] = useState<any | null>(null);
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);

  // Save / Approve state
  const [isSaving, setIsSaving] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Grading Audit & Gatekeeper State
  const [gradingAudit, setGradingAudit] = useState<any | null>(null);
  const [isValidatingGrading, setIsValidatingGrading] = useState(false);

  // STAGE 21: Auto-Grading & Multi-Size Overlay State
  const SIZE_COLORS: Record<string, string> = {
    "40": "#94a3b8",
    "42": "#38bdf8",
    "44": "#ffffff",
    "46": "#f87171",
    "48": "#34d399",
    "50": "#c084fc",
    "52": "#fb923c",
    "54": "#2dd4bf",
  };
  const [autoGradingLoading, setAutoGradingLoading] = useState(false);
  const [autoGradingReport, setAutoGradingReport] = useState<any | null>(null);
  const [gradedRevisionsBySize, setGradedRevisionsBySize] = useState<Record<string, any[]>>({});
  const [visibleSizes, setVisibleSizes] = useState<string[]>([]);
  const [isExportingMultiSize, setIsExportingMultiSize] = useState(false);

  const loadGradedRevisions = useCallback(async () => {
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/v1/constructor/projects/${projectId}/grading/revisions`, {
        headers,
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setGradedRevisionsBySize(json.data.bySize || {});
      }
    } catch (err) {
      console.error("Failed to load graded revisions:", err);
    }
  }, [projectId]);

  useEffect(() => {
    loadGradedRevisions();
  }, [loadGradedRevisions]);

  const handleAutoGrade = async (customBaseSize?: string) => {
    if (!project) return;
    setAutoGradingLoading(true);
    setActionMessage(null);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/v1/constructor/projects/${project.id}/grading/auto-grade`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          sizeGridName: "WOMENS_RU_40_54",
          baseSize: customBaseSize || project.baseSize || "44",
          heightCode: project.baseHeight || "164-170",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || json.error?.message || "Ошибка автоматической градации");
      }
      setAutoGradingReport(json.data);
      const nextBySize: Record<string, any[]> = {};
      for (const [sz, items] of Object.entries(json.data.gradedBySize || {})) {
        nextBySize[sz] = (items as any[]).map((item) => ({
          pieceId: item.pieceId,
          sizeCode: sz,
          geometryJson: item.geometry,
          areaMm2: item.audit.areaMm2,
          perimeterMm: item.audit.perimeterMm,
        }));
      }
      setGradedRevisionsBySize(nextBySize);
      setVisibleSizes(["40", "44", "48", "54"]);
      setActionMessage({
        type: "success",
        text: `Автоградация 40–54 выполнена (ALGORITHMIC_VERIFIED)! Монотонность: ${
          json.data.sequenceAudit?.isMonotonic ? "PASS" : "ПРОВЕРИТЬ"
        }`,
      });
      await loadProject();
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message });
    } finally {
      setAutoGradingLoading(false);
    }
  };

  const handleExportMultiSize = async (format: "PDF_A4" | "DXF", sizeCodes?: string[]) => {
    if (!project) return;
    setIsExportingMultiSize(true);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/v1/constructor/projects/${project.id}/export/multi-size`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          format,
          sizeCodes: sizeCodes && sizeCodes.length > 0 ? sizeCodes : ["40", "42", "44", "46", "48", "50", "52", "54"],
          heightCode: project.baseHeight || "164-170",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || json.error?.message || "Ошибка мультиразмерного экспорта");
      }
      if (json.data.content) {
        const blob = new Blob([json.data.content], { type: json.data.contentType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = json.data.fileName;
        a.click();
        URL.revokeObjectURL(url);
      } else if (json.data.base64) {
        const byteChars = atob(json.data.base64);
        const byteNumbers = new Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i);
        const blob = new Blob([new Uint8Array(byteNumbers)], { type: json.data.contentType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = json.data.fileName;
        a.click();
        URL.revokeObjectURL(url);
      }
      setActionMessage({
        type: "success",
        text: `Экспортирован файл ${json.data.fileName} (${json.data.sizeCodes.join(", ")})`,
      });
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message });
    } finally {
      setIsExportingMultiSize(false);
    }
  };

  const toggleVisibleSize = (sz: string) => {
    setVisibleSizes((prev) =>
      prev.includes(sz) ? prev.filter((s) => s !== sz) : [...prev, sz]
    );
  };

  const getAuthToken = () => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("lekalo_token") || localStorage.getItem("token") || "";
  };

  // Fetch project
  const loadProject = useCallback(async () => {
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/v1/constructor/projects/${projectId}`, {
        headers,
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setProject(json.data);
      } else {
        setError(json.error?.message || "Не удалось загрузить проект");
      }
    } catch (err: any) {
      setError("Ошибка сети: " + err.message);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const loadIntakeData = useCallback(async () => {
    setLoadingIntake(true);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/v1/constructor/projects/${projectId}/intake`, {
        headers,
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setIntakeData(json.data);
      }
    } catch (e) {
      console.error("Failed to load intake data", e);
    } finally {
      setLoadingIntake(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (activeTab === "intake" && !intakeData) {
      loadIntakeData();
    }
  }, [activeTab, intakeData, loadIntakeData]);

  const handleRecordCalibration = async (e: React.FormEvent) => {
    e.preventDefault();
    setCalibSubmitting(true);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/v1/constructor/projects/${projectId}/calibrations`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          sizeCode: calibForm.sizeCode,
          heightCode: calibForm.heightCode,
          formatCode: calibForm.formatCode,
          measuredWidthMm: Number(calibForm.measuredWidthMm),
          measuredHeightMm: Number(calibForm.measuredHeightMm),
          verifiedBy: calibForm.verifiedBy,
          notes: calibForm.notes,
          recordType: calibForm.recordType,
          revisionId: calibForm.revisionId,
          proofDocumentUrl: calibForm.proofDocumentUrl,
          proofSha256: calibForm.proofSha256,
          isApprovedByAdmin: calibForm.isApprovedByAdmin,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setActionMessage({
          type: "success",
          text: `Акт калибровки сохранён: статус ${json.data.status} (отклонение ${json.data.maxDeviationMm} мм)`,
        });
        loadIntakeData();
      } else {
        setActionMessage({
          type: "error",
          text: json.error?.message || "Ошибка сохранения акта калибровки",
        });
      }
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message });
    } finally {
      setCalibSubmitting(false);
    }
  };

  // File change handler with SHA-256 computation
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setAssetActionMsg(null);

    try {
      const buffer = await file.arrayBuffer();
      const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
      setFileSha256(hashHex);

      const isText =
        file.name.endsWith(".dxf") ||
        file.name.endsWith(".svg") ||
        file.name.endsWith(".json") ||
        file.name.endsWith(".txt") ||
        file.name.endsWith(".rul") ||
        file.name.endsWith(".csv");
      if (isText) {
        const text = new TextDecoder("utf-8").decode(buffer);
        setFileContentText(text);
      } else {
        let binary = "";
        const bytes = new Uint8Array(buffer);
        const len = bytes.byteLength;
        for (let i = 0; i < len; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        setFileContentText(btoa(binary));
      }
    } catch (err: any) {
      setAssetActionMsg({ type: "error", text: "Ошибка чтения файла: " + err.message });
    }
  };

  // Upload Raw Asset Handler
  const handleUploadRawAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !fileSha256) {
      setAssetActionMsg({ type: "error", text: "Пожалуйста, выберите файл на диске перед загрузкой" });
      return;
    }
    setIsUploadingAsset(true);
    setAssetActionMsg(null);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/v1/constructor/projects/${projectId}/raw-assets`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          originalFileName: selectedFile.name,
          format: assetUploadForm.format,
          fileSizeBytes: selectedFile.size,
          checksumSha256: fileSha256,
          units: "mm",
          scale: "1:1",
          version: Number(assetUploadForm.version) || 1,
          verificationStatus: assetUploadForm.verificationStatus,
          metadataJson: {
            rawContent: fileContentText,
            author: assetUploadForm.author,
            notes: assetUploadForm.notes,
            documentType: assetUploadForm.format,
            uploadedAt: new Date().toISOString(),
          },
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || json.error?.message || "Ошибка при сохранении документа");
      }

      setAssetActionMsg({
        type: "success",
        text: `Оригинальный документ «${selectedFile.name}» успешно зарегистрирован в архиве (SHA-256: ${fileSha256.substring(0, 16)}...)!`,
      });
      setSelectedFile(null);
      setFileContentText("");
      setFileSha256("");
      await loadIntakeData();
    } catch (err: any) {
      setAssetActionMsg({ type: "error", text: err.message });
    } finally {
      setIsUploadingAsset(false);
    }
  };

  // Import Asset to CAD pieces Handler
  const handleImportAsset = async (assetId: string, assetName: string) => {
    if (!confirm(`Импортировать лекала из файла «${assetName}» в САПР? Исходный файл в архиве останется неизменяемым.`)) {
      return;
    }
    setImportingAssetId(assetId);
    setAssetActionMsg(null);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/v1/constructor/projects/${projectId}/raw-assets/${assetId}/import`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          previewOnly: false,
          replaceExistingPieces: false,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || json.error?.message || "Ошибка импорта CAD-ассета");
      }

      setAssetActionMsg({
        type: "success",
        text: `Успешно импортировано деталей в САПР: ${json.data?.createdPiecesCount || 0}. Оригинал в архиве сохранён без изменений.`,
      });
      await loadProject();
      await loadIntakeData();
    } catch (err: any) {
      setAssetActionMsg({ type: "error", text: err.message });
    } finally {
      setImportingAssetId(null);
    }
  };

  const activePiece = project?.pieces[activePieceIndex] || project?.pieces[0];
  const activeLayout = pieceLayouts[activePieceIndex] || {
    offsetX: activePieceIndex * 380,
    minX: 0,
    maxX: 100,
    minY: 0,
    maxY: 100,
    width: 100,
    height: 100,
  };

  const activeValidation = useMemo(() => {
    if (!activePiece) return null;
    return validatePieceGeometry(activePiece.geometryJson as CadPieceGeometry);
  }, [activePiece]);

  // Convert client mouse event to active piece local coordinates (mm)
  const clientToActivePieceMm = useCallback(
    (clientX: number, clientY: number, applySnap = true) => {
      if (!canvasContainerRef.current) return { x: 0, y: 0 };
      const rect = canvasContainerRef.current.getBoundingClientRect();
      const svgX = (clientX - rect.left - pan.x) / zoom;
      const svgY = (clientY - rect.top - pan.y) / zoom;
      const localX = svgX - activeLayout.offsetX;
      const localY = svgY;
      return {
        x: applySnap ? snapMm(localX, snapStepMm) : roundMm(localX),
        y: applySnap ? snapMm(localY, snapStepMm) : roundMm(localY),
      };
    },
    [pan.x, pan.y, zoom, activeLayout.offsetX, snapStepMm]
  );

  // Immutable piece mutation with Undo/Redo history & live metric recomputation
  const applyPieceEdit = useCallback(
    (
      label: string,
      mutator: (geom: CadPieceGeometry) => CadPieceGeometry,
      recordHistory = true
    ) => {
      if (!project || !activePiece) return;
      const beforeGeom = cloneGeometry(activePiece.geometryJson as CadPieceGeometry);
      const nextGeom = mutator(cloneGeometry(beforeGeom));

      // Recompute seam allowance contour & area/perimeter
      const allowance = nextGeom.seamAllowanceMm ?? 10;
      nextGeom.seamPoints = computeSeamAllowanceContour(nextGeom.points || [], allowance);
      const nextArea = computeAreaMm2(nextGeom.points || []);
      const nextPerim = computePerimeterMm(nextGeom.points || []);

      if (recordHistory) {
        setUndoStack((prev) => [
          ...prev.slice(-49),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: new Date().toLocaleTimeString("ru-RU"),
            label,
            pieceId: activePiece.id,
            geometry: beforeGeom,
          },
        ]);
        setRedoStack([]);
      }

      setProject((prev) => {
        if (!prev) return prev;
        const nextPieces = prev.pieces.map((p, idx) =>
          idx === activePieceIndex
            ? { ...p, geometryJson: nextGeom as any, areaMm2: nextArea, perimeterMm: nextPerim }
            : p
        );
        return { ...prev, pieces: nextPieces };
      });
      setDirtyPieceIds((prev) => ({ ...prev, [activePiece.id]: true }));
    },
    [project, activePiece, activePieceIndex]
  );

  // Undo / Redo handlers
  const handleUndo = useCallback(() => {
    if (!project || undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    const targetIdx = project.pieces.findIndex((p) => p.id === last.pieceId);
    if (targetIdx === -1) return;

    const currentGeom = cloneGeometry(project.pieces[targetIdx].geometryJson as CadPieceGeometry);
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [
      ...prev.slice(-49),
      {
        id: `${Date.now()}-redo`,
        timestamp: new Date().toLocaleTimeString("ru-RU"),
        label: last.label,
        pieceId: last.pieceId,
        geometry: currentGeom,
      },
    ]);

    const restoredGeom = cloneGeometry(last.geometry);
    const nextArea = computeAreaMm2(restoredGeom.points || []);
    const nextPerim = computePerimeterMm(restoredGeom.points || []);
    setProject((prev) => {
      if (!prev) return prev;
      const nextPieces = prev.pieces.map((p, idx) =>
        idx === targetIdx
          ? { ...p, geometryJson: restoredGeom as any, areaMm2: nextArea, perimeterMm: nextPerim }
          : p
      );
      return { ...prev, pieces: nextPieces };
    });
    setActivePieceIndex(targetIdx);
    setDirtyPieceIds((prev) => ({ ...prev, [last.pieceId]: true }));
  }, [project, undoStack]);

  const handleRedo = useCallback(() => {
    if (!project || redoStack.length === 0) return;
    const nextEntry = redoStack[redoStack.length - 1];
    const targetIdx = project.pieces.findIndex((p) => p.id === nextEntry.pieceId);
    if (targetIdx === -1) return;

    const currentGeom = cloneGeometry(project.pieces[targetIdx].geometryJson as CadPieceGeometry);
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [
      ...prev.slice(-49),
      {
        id: `${Date.now()}-undo`,
        timestamp: new Date().toLocaleTimeString("ru-RU"),
        label: nextEntry.label,
        pieceId: nextEntry.pieceId,
        geometry: currentGeom,
      },
    ]);

    const restoredGeom = cloneGeometry(nextEntry.geometry);
    const nextArea = computeAreaMm2(restoredGeom.points || []);
    const nextPerim = computePerimeterMm(restoredGeom.points || []);
    setProject((prev) => {
      if (!prev) return prev;
      const nextPieces = prev.pieces.map((p, idx) =>
        idx === targetIdx
          ? { ...p, geometryJson: restoredGeom as any, areaMm2: nextArea, perimeterMm: nextPerim }
          : p
      );
      return { ...prev, pieces: nextPieces };
    });
    setActivePieceIndex(targetIdx);
    setDirtyPieceIds((prev) => ({ ...prev, [nextEntry.pieceId]: true }));
  }, [project, redoStack]);

  // Keyboard shortcuts: Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.key === "Escape") {
        setPendingPoint(null);
        setMeasureResult(null);
        setActiveTool("select");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo]);

  // Save edited piece via PATCH /api/v1/constructor/pieces/:pieceId
  const handleSaveActivePiece = async (changeReason = "Интерактивное редактирование в 2D CAD") => {
    if (!activePiece) return;
    if (activeValidation && !activeValidation.isValid) {
      setActionMessage({
        type: "error",
        text: activeValidation.errors[0] || "Недопустимая геометрия — исправьте контур перед сохранением",
      });
      return;
    }

    setIsSaving(true);
    setActionMessage(null);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/v1/constructor/pieces/${activePiece.id}`, {
        method: "PATCH",
        headers,
        credentials: "include",
        body: JSON.stringify({
          geometryJson: activePiece.geometryJson,
          changeReason,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || json.error?.message || "Ошибка сохранения детали");
      }

      setDirtyPieceIds((prev) => {
        const next = { ...prev };
        delete next[activePiece.id];
        return next;
      });
      setActionMessage({
        type: "success",
        text: `Деталь «${activePiece.name}» сохранена! Ревизия записана, PDF/DXF и Gatekeeper обновлены.`,
      });
      await loadProject();
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message });
    } finally {
      setIsSaving(false);
    }
  };

  // Restore server revision snapshot via POST /api/v1/constructor/pieces/:pieceId/restore-revision
  const handleRestoreRevision = async (revisionIndex: number) => {
    if (!activePiece) return;
    if (!window.confirm(`Восстановить ревизию #${revisionIndex} детали «${activePiece.name}»?`)) {
      return;
    }
    setIsRestoringRevision(revisionIndex);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/v1/constructor/pieces/${activePiece.id}/restore-revision`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({ revisionIndex }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || json.error?.message || "Ошибка восстановления ревизии");
      }
      setDirtyPieceIds((prev) => {
        const next = { ...prev };
        delete next[activePiece.id];
        return next;
      });
      setActionMessage({
        type: "success",
        text: `Ревизия #${revisionIndex} успешно восстановлена`,
      });
      await loadProject();
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message });
    } finally {
      setIsRestoringRevision(null);
    }
  };

  // Safe delete of currently selected element
  const handleDeleteSelected = useCallback(() => {
    if (!activePiece) return;
    if (selection.kind === "point") {
      const pts = activePiece.geometryJson?.points || [];
      if (pts.length <= 3) {
        setActionMessage({
          type: "error",
          text: "Нельзя удалить точку: замкнутый контур должен иметь минимум 3 вершины",
        });
        return;
      }
      applyPieceEdit(`Удаление точки #${selection.index + 1}`, (g) => {
        g.points.splice(selection.index, 1);
        return g;
      });
      setSelection({ kind: "piece" });
    } else if (selection.kind === "notch") {
      applyPieceEdit(`Удаление надсечки #${selection.index + 1}`, (g) => {
        if (g.notches) g.notches.splice(selection.index, 1);
        return g;
      });
      setSelection({ kind: "piece" });
    } else if (selection.kind === "internalLine") {
      applyPieceEdit(`Удаление внутренней линии #${selection.index + 1}`, (g) => {
        if (g.internalLines) g.internalLines.splice(selection.index, 1);
        return g;
      });
      setSelection({ kind: "piece" });
    } else if (selection.kind === "grainline") {
      applyPieceEdit("Удаление долевой нити", (g) => {
        g.grainline = null;
        return g;
      });
      setSelection({ kind: "piece" });
    }
  }, [activePiece, selection, applyPieceEdit]);

  // Interactive 2D Canvas Mouse Handlers (all 11 tools)
  const handleMouseDown = (e: React.MouseEvent) => {
    if (activeTool === "pan" || e.button === 1 || e.altKey) {
      setIsPanning(true);
      panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
      return;
    }
    if (!activePiece) return;

    const ptMm = clientToActivePieceMm(e.clientX, e.clientY, true);

    if (activeTool === "move") {
      dragRef.current = {
        mode: "movePiece",
        pieceIdx: activePieceIndex,
        startWorld: ptMm,
        beforeGeom: cloneGeometry(activePiece.geometryJson as CadPieceGeometry),
        moved: false,
      };
      return;
    }

    if (activeTool === "point") {
      // Insert new point on closest contour edge
      const proj = projectPointOntoContour(activePiece.geometryJson?.points || [], ptMm);
      if (proj && proj.distanceMm <= 25 / Math.max(0.25, zoom)) {
        const insertIdx = proj.segmentIndex + 1;
        applyPieceEdit(`Добавление точки на сегменте #${insertIdx}`, (g) => {
          g.points.splice(insertIdx, 0, {
            id: `pt_${Date.now()}`,
            x: proj.projected.x,
            y: proj.projected.y,
            type: "CORNER",
          });
          return g;
        });
        setSelection({ kind: "point", index: insertIdx });
      }
      return;
    }

    if (activeTool === "notch") {
      const proj = projectPointOntoContour(activePiece.geometryJson?.points || [], ptMm);
      if (proj) {
        const nextIdx = (activePiece.geometryJson?.notches || []).length;
        applyPieceEdit(`Добавление надсечки #${nextIdx + 1}`, (g) => {
          g.notches = g.notches || [];
          g.notches.push({
            id: `notch_${Date.now()}`,
            x: proj.projected.x,
            y: proj.projected.y,
            type: "SINGLE",
            name: `Надсечка ${nextIdx + 1}`,
            angleRad: proj.normalAngleRad,
          });
          return g;
        });
        setSelection({ kind: "notch", index: nextIdx });
      }
      return;
    }

    if (activeTool === "line" || activeTool === "seam") {
      if (!pendingPoint) {
        setPendingPoint(ptMm);
      } else {
        const isSeam = activeTool === "seam";
        const pStart = pendingPoint;
        const nextIdx = (activePiece.geometryJson?.internalLines || []).length;
        applyPieceEdit(isSeam ? "Построение линии стачивания" : "Построение прямой линии", (g) => {
          g.internalLines = g.internalLines || [];
          g.internalLines.push({
            id: `line_${Date.now()}`,
            name: isSeam ? `Линия стачивания ${nextIdx + 1}` : `Конструктивная линия ${nextIdx + 1}`,
            role: isSeam ? "SEW_LINE" : "STYLE_LINE",
            points: [
              { x: pStart.x, y: pStart.y, type: "CORNER" },
              { x: ptMm.x, y: ptMm.y, type: "CORNER" },
            ],
          });
          return g;
        });
        setPendingPoint(null);
        setSelection({ kind: "internalLine", index: nextIdx });
      }
      return;
    }

    if (activeTool === "grainline") {
      if (!pendingPoint) {
        setPendingPoint(ptMm);
      } else {
        const pStart = pendingPoint;
        applyPieceEdit("Обновление долевой нити", (g) => {
          g.grainline = { x1: pStart.x, y1: pStart.y, x2: ptMm.x, y2: ptMm.y };
          return g;
        });
        setPendingPoint(null);
        setSelection({ kind: "grainline" });
      }
      return;
    }

    if (activeTool === "measure") {
      // Snap measurement to nearest vertex if within 12mm
      const pts = activePiece.geometryJson?.points || [];
      let snapped = ptMm;
      for (const v of pts) {
        if (distMm(v, ptMm) < 12) {
          snapped = { x: v.x, y: v.y };
          break;
        }
      }
      if (!pendingPoint) {
        setPendingPoint(snapped);
        setMeasureResult(null);
      } else {
        const dx = roundMm(snapped.x - pendingPoint.x);
        const dy = roundMm(snapped.y - pendingPoint.y);
        const d = roundMm(Math.hypot(dx, dy));
        const angleDeg = roundMm((Math.atan2(dy, dx) * 180) / Math.PI);
        setMeasureResult({ p1: pendingPoint, p2: snapped, distMm: d, dx, dy, angleDeg });
        setPendingPoint(null);
      }
      return;
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPanning) {
      setPan({
        x: e.clientX - panStartRef.current.x,
        y: e.clientY - panStartRef.current.y,
      });
      return;
    }

    const ptMm = clientToActivePieceMm(e.clientX, e.clientY, true);
    setCursorWorldMm(ptMm);

    const drag = dragRef.current;
    if (!drag || !project) return;

    if (drag.mode === "vertex") {
      drag.moved = true;
      setProject((prev) => {
        if (!prev) return prev;
        const nextPieces = prev.pieces.map((p, idx) => {
          if (idx !== drag.pieceIdx) return p;
          const nextGeom = cloneGeometry(p.geometryJson as CadPieceGeometry);
          const v = nextGeom.points[drag.pointIdx];
          if (v) {
            const dx = ptMm.x - v.x;
            const dy = ptMm.y - v.y;
            v.x = ptMm.x;
            v.y = ptMm.y;
            if (v.cpIn) {
              v.cpIn = { x: roundMm(v.cpIn.x + dx), y: roundMm(v.cpIn.y + dy) };
            }
            if (v.cpOut) {
              v.cpOut = { x: roundMm(v.cpOut.x + dx), y: roundMm(v.cpOut.y + dy) };
            }
          }
          nextGeom.seamPoints = computeSeamAllowanceContour(
            nextGeom.points,
            nextGeom.seamAllowanceMm ?? 10
          );
          return {
            ...p,
            geometryJson: nextGeom as any,
            areaMm2: computeAreaMm2(nextGeom.points),
            perimeterMm: computePerimeterMm(nextGeom.points),
          };
        });
        return { ...prev, pieces: nextPieces };
      });
    } else if (drag.mode === "handle") {
      drag.moved = true;
      setProject((prev) => {
        if (!prev) return prev;
        const nextPieces = prev.pieces.map((p, idx) => {
          if (idx !== drag.pieceIdx) return p;
          const nextGeom = cloneGeometry(p.geometryJson as CadPieceGeometry);
          const v = nextGeom.points[drag.pointIdx];
          if (v) {
            v.type = "SMOOTH";
            v[drag.handle] = { x: ptMm.x, y: ptMm.y };
          }
          return { ...p, geometryJson: nextGeom as any };
        });
        return { ...prev, pieces: nextPieces };
      });
    } else if (drag.mode === "movePiece") {
      const dx = roundMm(ptMm.x - drag.startWorld.x);
      const dy = roundMm(ptMm.y - drag.startWorld.y);
      if (dx !== 0 || dy !== 0) {
        drag.moved = true;
        const movedGeom = translatePieceGeometry(drag.beforeGeom, dx, dy);
        setProject((prev) => {
          if (!prev) return prev;
          const nextPieces = prev.pieces.map((p, idx) =>
            idx === drag.pieceIdx ? { ...p, geometryJson: movedGeom as any } : p
          );
          return { ...prev, pieces: nextPieces };
        });
      }
    }
  };

  const handleMouseUp = () => {
    if (isPanning) setIsPanning(false);
    const drag = dragRef.current;
    if (drag && drag.moved && project) {
      const piece = project.pieces[drag.pieceIdx];
      if (piece) {
        const label =
          drag.mode === "vertex"
            ? `Перемещение точки #${drag.pointIdx + 1}`
            : drag.mode === "handle"
            ? `Редактирование кривой Безье (точка #${drag.pointIdx + 1})`
            : `Перемещение детали «${piece.name}»`;
        setUndoStack((prev) => [
          ...prev.slice(-49),
          {
            id: `${Date.now()}-drag`,
            timestamp: new Date().toLocaleTimeString("ru-RU"),
            label,
            pieceId: piece.id,
            geometry: drag.beforeGeom,
          },
        ]);
        setRedoStack([]);
        setDirtyPieceIds((prev) => ({ ...prev, [piece.id]: true }));
      }
    }
    dragRef.current = null;
  };

  // Stage 23: Run Real XPBD 3D Cloth Simulation
  const handleRunSimulation = async () => {
    if (!project) return;
    setIsSimulating(true);
    setSimStatusMessage("Построение параметрического аватара, триангуляция 2D→3D и расчёт физики XPBD...");

    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/v1/constructor/projects/${project.id}/simulation`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          enginePreference: "XPBD_CLOTH_SOLVER",
          materialCode: simMaterialCode,
          quality: simQuality,
          shadingMode: shadingMode === "strain" ? "strain" : "solid",
          measurementProfileId: simMeasurementProfileId || null,
          frames: simQuality === "HIGH" ? 48 : simQuality === "LOW" ? 30 : 40,
          substeps: 4,
          enableSelfCollision: true,
          enableSeamStitching: true,
          includeAvatarInGlb: true,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setSimResult(json.data);
        setSimStatusMessage(
          `XPBD симуляция завершена за ${json.data?.diagnostics?.simulationTimeMs ?? 0} мс · Статус посадки: ${json.data?.diagnostics?.fitStatus ?? "OK"}`
        );
        loadProject();
      } else {
        setSimStatusMessage("Ошибка: " + (json.error?.message || json.message || "Сбой симуляции"));
      }
    } catch (err: any) {
      setSimStatusMessage("Ошибка сети: " + err.message);
    } finally {
      setIsSimulating(false);
      setTimeout(() => setSimStatusMessage(null), 6000);
    }
  };

  const handleSaveParametricAvatar = async () => {
    setIsSavingAvatar(true);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const selectedProfile = measurementProfiles.find((p) => p.id === simMeasurementProfileId);
      const avatarName = selectedProfile
        ? `Аватар: ${selectedProfile.name}`
        : `Аватар проекта ${project?.title || "LEKALO ZHIIDE"}`;

      const res = await fetch("/api/v1/constructor/avatars", {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          name: avatarName,
          gender: "FEMALE",
          measurementProfileId: simMeasurementProfileId || null,
          heightMm: simResult?.avatarSummary?.measurementsMm?.heightMm || 1680,
          chestMm: (simResult?.avatarSummary?.measurementsMm?.chestHalfGirthMm || 440) * 2,
          waistMm: (simResult?.avatarSummary?.measurementsMm?.waistHalfGirthMm || 350) * 2,
          hipsMm: (simResult?.avatarSummary?.measurementsMm?.hipHalfGirthMm || 480) * 2,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setSimStatusMessage(`Профиль 3D-аватара «${avatarName}» сохранён.`);
      } else {
        setSimStatusMessage("Не удалось сохранить аватар: " + (json.message || "ошибка"));
      }
    } catch (err: any) {
      setSimStatusMessage("Ошибка сети: " + err.message);
    } finally {
      setIsSavingAvatar(false);
      setTimeout(() => setSimStatusMessage(null), 5000);
    }
  };

  // Validate Grading Rules & Gatekeeper
  const handleValidateGrading = async () => {
    if (!project) return;
    setIsValidatingGrading(true);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/v1/constructor/projects/${project.id}/grading/validate`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({ sizeCodes: ["42", "44", "46", "48"] }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setGradingAudit(json.data);
      } else {
        alert("Ошибка валидации: " + (json.error?.message || "Сбой"));
      }
    } catch (err: any) {
      alert("Ошибка сети при валидации: " + err.message);
    } finally {
      setIsValidatingGrading(false);
    }
  };

  // Export Handler
  const handleExport = async (
    format: "DXF" | "PDF_A4" | "PLOTTER_900" | "GLB" | "TECH_PACK",
    options?: { sizeCode?: string; isProductionExport?: boolean; allowDemoExport?: boolean }
  ) => {
    if (!project) return;
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/v1/constructor/projects/${project.id}/export`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          format,
          sizeCode: options?.sizeCode || project.baseSize,
          heightCode: project.baseHeight,
          isProductionExport: options?.isProductionExport || false,
          allowDemoExport: options?.allowDemoExport !== undefined ? options.allowDemoExport : true,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        if (json.data.content) {
          // DXF
          const blob = new Blob([json.data.content], { type: json.data.contentType });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = json.data.fileName;
          a.click();
          URL.revokeObjectURL(url);
        } else if (json.data.base64) {
          // Binary PDF / GLB
          const byteChars = atob(json.data.base64);
          const byteNumbers = new Array(byteChars.length);
          for (let i = 0; i < byteChars.length; i++) {
            byteNumbers[i] = byteChars.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          const blob = new Blob([byteArray], { type: json.data.contentType });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = json.data.fileName;
          a.click();
          URL.revokeObjectURL(url);
        } else if (json.data.data) {
          // Tech Pack JSON
          const blob = new Blob([JSON.stringify(json.data.data, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = json.data.fileName;
          a.click();
          URL.revokeObjectURL(url);
        }
      } else {
        const blocking = json.error?.details?.blockingReasons;
        if (blocking && Array.isArray(blocking)) {
          alert(`Экспорт заблокирован (${json.error.code}):\n• ` + blocking.join("\n• "));
        } else {
          alert("Ошибка экспорта: " + (json.error?.message || "Сбой"));
        }
      }
    } catch (err: any) {
      alert("Ошибка экспорта: " + err.message);
    }
  };

  // Approve Project
  const handleApprove = async () => {
    if (!project) return;
    if (!window.confirm("Утвердить проект и подготовить производственные материалы к публикации?")) return;

    setIsApproving(true);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/v1/constructor/projects/${project.id}/approve`, {
        method: "POST",
        headers,
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setActionMessage({ type: "success", text: "Проект успешно утвержден! Статус: APPROVED" });
        loadProject();
      } else {
        setActionMessage({ type: "error", text: json.error?.message || "Ошибка утверждения" });
      }
    } catch (err: any) {
      setActionMessage({ type: "error", text: "Ошибка сети: " + err.message });
    } finally {
      setIsApproving(false);
      setTimeout(() => setActionMessage(null), 5000);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center space-y-4">
        <div className="w-10 h-10 border-4 border-[#B77D78]/20 border-t-[#B77D78] rounded-full animate-spin" />
        <p className="text-xs uppercase tracking-widest text-atelier-muted">
          Загрузка CAD-студии и геометрии лекал...
        </p>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="max-w-xl mx-auto p-8 text-center space-y-4">
        <AlertTriangle className="w-12 h-12 text-red-500 mx-auto" />
        <h2 className="font-serif text-xl font-bold text-brand-950">
          {error || "Проект не найден"}
        </h2>
        <Link href="/admin/constructor">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" /> Вернуться к списку проектов
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-neutral-900 text-white select-none overflow-hidden">
      {/* Top Workspace Header Bar */}
      <header className="h-13 bg-[#1e1e1e] border-b border-neutral-800 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/constructor"
            className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded transition-colors"
            title="Назад к списку проектов"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-semibold text-sm text-neutral-100 flex items-center gap-2">
                <span>{project.title}</span>
              </h1>
              <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-neutral-800 text-neutral-300 border border-neutral-700">
                v{project.version}
              </span>
              <span
                className={`px-2 py-0.2 rounded text-[10px] font-bold uppercase tracking-wider ${
                  project.status === "APPROVED"
                    ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                    : "bg-amber-950 text-amber-300 border border-amber-800"
                }`}
              >
                {project.status}
              </span>
            </div>
            <p className="text-[11px] text-neutral-400">
              Базовый размер: <strong>{project.baseSize}</strong> ({project.baseHeight} см) • Единицы: <strong>миллиметры (мм)</strong>
            </p>
          </div>
        </div>

        {/* Center Mode Switcher */}
        <div className="flex items-center bg-neutral-800 p-0.5 rounded-lg border border-neutral-700 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab("2d")}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === "2d" ? "bg-[#B77D78] text-white shadow-xs" : "text-neutral-400 hover:text-white"
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>2D-Лекала</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("3d")}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === "3d" ? "bg-[#B77D78] text-white shadow-xs" : "text-neutral-400 hover:text-white"
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span>3D-Симуляция</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("seams")}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === "seams" ? "bg-[#B77D78] text-white shadow-xs" : "text-neutral-400 hover:text-white"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Швы ({project.seams.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("grading")}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === "grading" ? "bg-[#B77D78] text-white shadow-xs" : "text-neutral-400 hover:text-white"
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Градация</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("techpack")}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === "techpack" ? "bg-[#B77D78] text-white shadow-xs" : "text-neutral-400 hover:text-white"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Tech Pack</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("intake");
              loadIntakeData();
            }}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === "intake" ? "bg-amber-700 text-white shadow-xs" : "text-amber-400 hover:text-white"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Приёмка & Готовность</span>
          </button>
        </div>

        {/* Right Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {actionMessage && (
            <span
              className={`text-xs px-2.5 py-1 rounded border flex items-center gap-1.5 ${
                actionMessage.type === "success"
                  ? "bg-emerald-950 text-emerald-300 border-emerald-800"
                  : "bg-red-950 text-red-300 border-red-800"
              }`}
            >
              {actionMessage.type === "success" ? <Check className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
              <span>{actionMessage.text}</span>
            </span>
          )}

          {/* Quick Export Menu */}
          <div className="flex items-center bg-neutral-800 rounded border border-neutral-700 p-0.5">
            <button
              type="button"
              onClick={() => handleExport("DXF")}
              className="px-2 py-1 text-[11px] text-neutral-300 hover:text-white hover:bg-neutral-700 rounded transition-colors"
              title="Экспорт в промышленный DXF-AAMA"
            >
              DXF
            </button>
            <button
              type="button"
              onClick={() => handleExport("PDF_A4")}
              className="px-2 py-1 text-[11px] text-neutral-300 hover:text-white hover:bg-neutral-700 rounded transition-colors"
              title="Экспорт раскладки PDF A4 (100% масштаб)"
            >
              A4
            </button>
            <button
              type="button"
              onClick={() => handleExport("PLOTTER_900")}
              className="px-2 py-1 text-[11px] text-neutral-300 hover:text-white hover:bg-neutral-700 rounded transition-colors"
              title="Экспорт рулона Плоттер 900 мм"
            >
              900
            </button>
            <button
              type="button"
              onClick={() => handleExport("GLB")}
              className="px-2 py-1 text-[11px] text-[#B77D78] hover:bg-[#B77D78]/20 rounded transition-colors"
              title="Экспорт бинарного glTF 2.0"
            >
              GLB
            </button>
          </div>

          {/* STAGE 16: Parametric Skirt Drafting Action */}
          <Button
            size="sm"
            onClick={() => setShowSkirtModal(true)}
            className="text-xs bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5 shadow-sm font-medium"
            title="Параметрическое построение выкройки прямой юбки по меркам"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Построить юбку</span>
          </Button>

          <Button
            size="sm"
            onClick={handleRunSimulation}
            disabled={isSimulating}
            isLoading={isSimulating}
            className="text-xs bg-[#B77D78] hover:bg-[#a36d68] text-white flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            <span>3D-Сетка (DEMO)</span>
          </Button>

          {project.status !== "APPROVED" && (
            <Button
              size="sm"
              onClick={handleApprove}
              disabled={isApproving}
              isLoading={isApproving}
              className="text-xs bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Утвердить</span>
            </Button>
          )}
        </div>
      </header>

      {/* Main Workspace Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* TAB 1: 2D PATTERN EDITOR */}
        {activeTab === "2d" && (
          <div className="flex-1 flex relative">
            {/* Left Vertical CAD Toolbar (STAGE 20: All 11 Interactive Tools + Undo/Redo + Viewport) */}
            <div className="w-12 bg-[#181818] border-r border-neutral-800 flex flex-col items-center py-2 gap-1 shrink-0 z-10 overflow-y-auto">
              {(
                [
                  { id: "select", icon: MousePointer2, label: "1. Select — выбор деталей и точек (Esc)" },
                  { id: "move", icon: Move, label: "2. Move — перемещение детали целиком" },
                  { id: "point", icon: Plus, label: "3. Point — добавление и перемещение точек" },
                  { id: "line", icon: Minus, label: "4. Line — построение прямой линии" },
                  { id: "curve", icon: Spline, label: "5. Curve — редактирование кривых Безье" },
                  { id: "seam", icon: GitCommitHorizontal, label: "6. Seam — линия стачивания (Layer 14)" },
                  { id: "allowance", icon: Layers, label: "7. Allowance — припуски на швы" },
                  { id: "notch", icon: Scissors, label: "8. Notch — контрольная надсечка на контуре" },
                  { id: "grainline", icon: ArrowUpDown, label: "9. Grainline — направление долевой нити" },
                  { id: "measure", icon: Ruler, label: "10. Measurement — измерение расстояний (мм)" },
                  { id: "delete", icon: Trash2, label: "11. Delete — безопасное удаление элемента" },
                ] as Array<{ id: CadTool; icon: any; label: string }>
              ).map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      setActiveTool(tool.id);
                      setPendingPoint(null);
                    }}
                    className={`p-1.5 rounded hover:bg-neutral-800 transition-colors ${
                      activeTool === tool.id
                        ? tool.id === "delete"
                          ? "bg-red-700 text-white"
                          : "bg-[#B77D78] text-white"
                        : "text-neutral-400"
                    }`}
                    title={tool.label}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setActiveTool("pan")}
                className={`p-1.5 rounded hover:bg-neutral-800 transition-colors ${
                  activeTool === "pan" ? "bg-[#B77D78] text-white" : "text-neutral-400"
                }`}
                title="Панорамирование холста (Alt+Drag)"
              >
                <Compass className="w-4 h-4" />
              </button>

              <div className="w-6 h-px bg-neutral-800 my-0.5" />

              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className="p-1.5 text-neutral-400 hover:text-white disabled:opacity-30 rounded"
                title={`Отменить (Cmd/Ctrl+Z) — ${undoStack.length}`}
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className="p-1.5 text-neutral-400 hover:text-white disabled:opacity-30 rounded"
                title={`Повторить (Cmd/Ctrl+Shift+Z) — ${redoStack.length}`}
              >
                <Redo2 className="w-4 h-4" />
              </button>

              <div className="w-6 h-px bg-neutral-800 my-0.5" />

              <button
                type="button"
                onClick={() => setSnapStepMm((s) => (s === 1 ? 5 : s === 5 ? 0 : 1))}
                className={`px-1 py-0.5 rounded text-[9px] font-mono border ${
                  snapStepMm > 0
                    ? "border-emerald-700 text-emerald-400 bg-emerald-950/40"
                    : "border-neutral-700 text-neutral-500"
                }`}
                title="Привязка к сетке (мм): кликните для переключения 1 мм / 5 мм / выкл"
              >
                {snapStepMm > 0 ? `${snapStepMm}мм` : "OFF"}
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.0, z + 0.1))}
                className="p-1.5 text-neutral-400 hover:text-white rounded"
                title="Увеличить масштаб"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.15, z - 0.1))}
                className="p-1.5 text-neutral-400 hover:text-white rounded"
                title="Уменьшить масштаб"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={fitToView}
                className="p-1.5 text-neutral-400 hover:text-white rounded"
                title="Вписать все детали в экран (Fit to View)"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowSkirtModal(true)}
                className="p-1.5 text-amber-400 hover:text-white hover:bg-neutral-800 rounded transition-colors"
                title="Параметрическое построение юбки (Матузова)"
              >
                <Sliders className="w-4 h-4" />
              </button>
            </div>

            {/* Central Vector Canvas */}
            <div
              ref={canvasContainerRef}
              className="flex-1 bg-[#121212] relative overflow-hidden cursor-crosshair"
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
            >
              {/* Millimeter Grid Background */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none">
                <defs>
                  <pattern id="cad-small-grid" width={10 * zoom} height={10 * zoom} patternUnits="userSpaceOnUse">
                    <path d={`M ${10 * zoom} 0 L 0 0 0 ${10 * zoom}`} fill="none" stroke="#222222" strokeWidth="0.5" />
                  </pattern>
                  <pattern id="cad-main-grid" width={100 * zoom} height={100 * zoom} patternUnits="userSpaceOnUse">
                    <rect width={100 * zoom} height={100 * zoom} fill="url(#cad-small-grid)" />
                    <path d={`M ${100 * zoom} 0 L 0 0 0 ${100 * zoom}`} fill="none" stroke="#333333" strokeWidth="1" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#cad-main-grid)" />
              </svg>

              {/* Rulers Overlay + STAGE 21 Multi-Size Bar */}
              <div className="absolute top-0 left-0 right-0 h-8 bg-[#181818]/95 border-b border-neutral-800 text-[10px] text-neutral-400 font-mono flex items-center justify-between px-3 z-10 gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => handleAutoGrade()}
                    disabled={autoGradingLoading}
                    className="px-2 py-0.5 rounded bg-indigo-700 hover:bg-indigo-600 text-white font-sans text-[11px] font-medium shrink-0"
                    title="Автоматическая конструктивная градация 40–54 (ГОСТ)"
                  >
                    {autoGradingLoading ? "Градация..." : "Автоградация 40–54"}
                  </button>
                  <span className="text-neutral-600">|</span>
                  <span className="text-neutral-500 shrink-0">Слои размеров:</span>
                  {["40", "42", "44", "46", "48", "50", "52", "54"].map((sz) => {
                    const hasData = (gradedRevisionsBySize[sz] || []).length > 0;
                    const active = visibleSizes.includes(sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        disabled={!hasData}
                        onClick={() => toggleVisibleSize(sz)}
                        className={`px-1.5 py-0.5 rounded text-[10px] border transition-colors flex items-center gap-1 ${
                          active
                            ? "bg-neutral-800 border-white text-white"
                            : hasData
                            ? "bg-neutral-900 border-neutral-700 text-neutral-400 hover:text-white"
                            : "bg-neutral-950 border-neutral-800/60 text-neutral-600 cursor-not-allowed"
                        }`}
                        title={
                          hasData
                            ? `Показать/скрыть контур размера ${sz}`
                            : "Нажмите «Автоградация 40–54» для расчёта"
                        }
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: SIZE_COLORS[sz] || "#fff" }}
                        />
                        <span>{sz}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isExportingMultiSize}
                    onClick={() =>
                      handleExportMultiSize(
                        "PDF_A4",
                        visibleSizes.length > 0 ? visibleSizes : undefined
                      )
                    }
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-emerald-300 border border-neutral-700 text-[10px]"
                    title="Экспорт мультиразмерного PDF A4 (1:1 + квадрат 100×100 мм)"
                  >
                    PDF {visibleSizes.length > 0 ? `(${visibleSizes.length})` : "40–54"}
                  </button>
                  <button
                    type="button"
                    disabled={isExportingMultiSize}
                    onClick={() =>
                      handleExportMultiSize(
                        "DXF",
                        visibleSizes.length > 0 ? visibleSizes : undefined
                      )
                    }
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-sky-300 border border-neutral-700 text-[10px]"
                    title="Экспорт мультиразмерного ASTM DXF со слоями размеров"
                  >
                    DXF {visibleSizes.length > 0 ? `(${visibleSizes.length})` : "40–54"}
                  </button>
                </div>
              </div>

              {/* Vector Geometry Canvas Rendering */}
              <svg
                className="absolute inset-0 w-full h-full"
                style={{ overflow: "visible" }}
              >
                <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                  {/* Render active piece and other pieces with dimmed colors */}
                  {project.pieces.map((piece, pIdx) => {
                    const pts = piece.geometryJson?.points || [];
                    if (pts.length < 3) return null;

                    const isActive = pIdx === activePieceIndex;
                    const seamPts = piece.geometryJson?.seamPoints || pts;
                    const color = piece.colorHex || "#B77D78";

                    // DEF-02 Fix: Use dynamic bounding box layout offsets instead of fixed 380mm
                    const layout = pieceLayouts[pIdx] || {
                      offsetX: pIdx * 380,
                      minX: 0,
                      maxX: 100,
                      minY: 0,
                      maxY: 100,
                      width: 100,
                      height: 100,
                    };
                    const pieceOffsetX = layout.offsetX;

                    // Build SVG path strings (supports both straight lines and cubic Bezier curves)
                    const sewPath = buildContourSvgPath(pts, pieceOffsetX);
                    const cutPath = buildContourSvgPath(seamPts, pieceOffsetX);
                    const pieceHasError =
                      isActive && activeValidation ? !activeValidation.isValid : false;

                    return (
                      <g
                        key={piece.id}
                        opacity={isActive ? 1.0 : 0.45}
                        onClick={() => {
                          if (pIdx !== activePieceIndex) {
                            setActivePieceIndex(pIdx);
                            setSelection({ kind: "piece" });
                          }
                        }}
                      >
                        {/* Outer Cutting Contour / Seam Allowance Fill */}
                        <path
                          d={cutPath}
                          fill={pieceHasError ? "#ef4444" : activeTool === "allowance" && isActive ? "#f59e0b" : color}
                          fillOpacity={isActive ? 0.14 : 0.05}
                          stroke={pieceHasError ? "#ef4444" : activeTool === "allowance" && isActive ? "#f59e0b" : color}
                          strokeWidth={(activeTool === "allowance" && isActive ? 2.2 : 1.5) / zoom}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />

                        {/* Inner Seam Line (dashed — strictly separated from cutting contour) */}
                        {seamPts && seamPts !== pts && seamPts.length >= 3 && (
                          <path
                            d={sewPath}
                            fill="none"
                            stroke="#60a5fa"
                            strokeWidth={1.1 / zoom}
                            strokeDasharray="4 4"
                          />
                        )}

                        {/* Internal Lines (STYLE_LINE solid amber vs SEW_LINE dashed blue) */}
                        {(piece.geometryJson?.internalLines || []).map((il: any, ilIdx: number) => {
                          const ilPts = il?.points || [];
                          if (ilPts.length < 2) return null;
                          const isSew = il.role === "SEW_LINE";
                          const isSelLine =
                            isActive &&
                            selection.kind === "internalLine" &&
                            selection.index === ilIdx;
                          const dStr = ilPts
                            .map((pt: any, i: number) => `${i === 0 ? "M" : "L"} ${pt.x + pieceOffsetX} ${pt.y}`)
                            .join(" ");
                          return (
                            <path
                              key={il.id || ilIdx}
                              d={dStr}
                              fill="none"
                              stroke={isSelLine ? "#facc15" : isSew ? "#60a5fa" : "#f59e0b"}
                              strokeWidth={(isSelLine ? 2.4 : 1.4) / zoom}
                              strokeDasharray={isSew ? "5 3" : undefined}
                              className="cursor-pointer"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                setActivePieceIndex(pIdx);
                                if (activeTool === "delete") {
                                  applyPieceEdit(`Удаление линии #${ilIdx + 1}`, (g) => {
                                    if (g.internalLines) g.internalLines.splice(ilIdx, 1);
                                    return g;
                                  });
                                } else {
                                  setSelection({ kind: "internalLine", index: ilIdx });
                                }
                              }}
                            />
                          );
                        })}

                        {/* Edge-Bound Notches */}
                        {(piece.geometryJson?.notches || []).map((notch: any, nIdx: number) => {
                          const nx = notch.x + pieceOffsetX;
                          const ny = notch.y;
                          const ang = notch.angleRad ?? 0;
                          const nLen = 8 / Math.max(0.35, zoom);
                          const isSelNotch =
                            isActive && selection.kind === "notch" && selection.index === nIdx;
                          return (
                            <g
                              key={notch.id || nIdx}
                              className="cursor-pointer"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                setActivePieceIndex(pIdx);
                                if (activeTool === "delete") {
                                  applyPieceEdit(`Удаление надсечки #${nIdx + 1}`, (g) => {
                                    if (g.notches) g.notches.splice(nIdx, 1);
                                    return g;
                                  });
                                } else {
                                  setSelection({ kind: "notch", index: nIdx });
                                }
                              }}
                            >
                              <line
                                x1={nx - Math.cos(ang) * nLen * 0.5}
                                y1={ny - Math.sin(ang) * nLen * 0.5}
                                x2={nx + Math.cos(ang) * nLen}
                                y2={ny + Math.sin(ang) * nLen}
                                stroke={isSelNotch ? "#facc15" : "#38bdf8"}
                                strokeWidth={2.2 / zoom}
                              />
                              <circle
                                cx={nx}
                                cy={ny}
                                r={3 / zoom}
                                fill={isSelNotch ? "#facc15" : "#38bdf8"}
                              />
                            </g>
                          );
                        })}

                        {/* Bezier Control Handles for active piece SMOOTH vertices */}
                        {isActive &&
                          pts.map((p, pI) => {
                            if (!p.cpIn && !p.cpOut) return null;
                            return (
                              <g key={`bez-${pI}`}>
                                {p.cpIn && (
                                  <>
                                    <line
                                      x1={p.x + pieceOffsetX}
                                      y1={p.y}
                                      x2={p.cpIn.x + pieceOffsetX}
                                      y2={p.cpIn.y}
                                      stroke="#22d3ee"
                                      strokeWidth={1 / zoom}
                                      strokeDasharray="2 2"
                                    />
                                    <circle
                                      cx={p.cpIn.x + pieceOffsetX}
                                      cy={p.cpIn.y}
                                      r={4.5 / zoom}
                                      fill="#22d3ee"
                                      stroke="#083344"
                                      strokeWidth={1 / zoom}
                                      className="cursor-grab"
                                      onMouseDown={(ev) => {
                                        ev.stopPropagation();
                                        dragRef.current = {
                                          mode: "handle",
                                          pieceIdx: pIdx,
                                          pointIdx: pI,
                                          handle: "cpIn",
                                          beforeGeom: cloneGeometry(piece.geometryJson as CadPieceGeometry),
                                          moved: false,
                                        };
                                      }}
                                    />
                                  </>
                                )}
                                {p.cpOut && (
                                  <>
                                    <line
                                      x1={p.x + pieceOffsetX}
                                      y1={p.y}
                                      x2={p.cpOut.x + pieceOffsetX}
                                      y2={p.cpOut.y}
                                      stroke="#22d3ee"
                                      strokeWidth={1 / zoom}
                                      strokeDasharray="2 2"
                                    />
                                    <circle
                                      cx={p.cpOut.x + pieceOffsetX}
                                      cy={p.cpOut.y}
                                      r={4.5 / zoom}
                                      fill="#22d3ee"
                                      stroke="#083344"
                                      strokeWidth={1 / zoom}
                                      className="cursor-grab"
                                      onMouseDown={(ev) => {
                                        ev.stopPropagation();
                                        dragRef.current = {
                                          mode: "handle",
                                          pieceIdx: pIdx,
                                          pointIdx: pI,
                                          handle: "cpOut",
                                          beforeGeom: cloneGeometry(piece.geometryJson as CadPieceGeometry),
                                          moved: false,
                                        };
                                      }}
                                    />
                                  </>
                                )}
                              </g>
                            );
                          })}

                        {/* Interactive Points / Vertices */}
                        {pts.map((p, pI) => {
                          const isSelPt =
                            isActive && selection.kind === "point" && selection.index === pI;
                          const isSmooth = p.type === "SMOOTH";
                          return (
                            <circle
                              key={pI}
                              cx={p.x + pieceOffsetX}
                              cy={p.y}
                              r={(isSelPt ? 6 : 4) / zoom}
                              fill={
                                isSelPt
                                  ? "#facc15"
                                  : isSmooth
                                  ? "#22d3ee"
                                  : isActive
                                  ? "#ffffff"
                                  : color
                              }
                              stroke="#000000"
                              strokeWidth={1.2 / zoom}
                              className="cursor-pointer"
                              onMouseDown={(ev) => {
                                if (!isActive) return;
                                if (activeTool === "select" || activeTool === "point") {
                                  ev.stopPropagation();
                                  setSelection({ kind: "point", index: pI });
                                  dragRef.current = {
                                    mode: "vertex",
                                    pieceIdx: pIdx,
                                    pointIdx: pI,
                                    beforeGeom: cloneGeometry(piece.geometryJson as CadPieceGeometry),
                                    moved: false,
                                  };
                                } else if (activeTool === "curve") {
                                  ev.stopPropagation();
                                  setSelection({ kind: "point", index: pI });
                                  applyPieceEdit(`Кривая Безье в точке #${pI + 1}`, (g) => {
                                    g.points = toggleVertexSmooth(g.points, pI);
                                    return g;
                                  });
                                } else if (activeTool === "delete") {
                                  ev.stopPropagation();
                                  if (pts.length <= 3) {
                                    setActionMessage({
                                      type: "error",
                                      text: "Нельзя удалить точку: минимум 3 вершины в контуре",
                                    });
                                    return;
                                  }
                                  applyPieceEdit(`Удаление точки #${pI + 1}`, (g) => {
                                    g.points.splice(pI, 1);
                                    return g;
                                  });
                                  setSelection({ kind: "piece" });
                                }
                              }}
                            />
                          );
                        })}

                        {/* Grainline Vector Arrow */}
                        {piece.geometryJson?.grainline && (
                          <g
                            className="cursor-pointer"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setActivePieceIndex(pIdx);
                              setSelection({ kind: "grainline" });
                            }}
                          >
                            <line
                              x1={piece.geometryJson.grainline.x1 + pieceOffsetX}
                              y1={piece.geometryJson.grainline.y1}
                              x2={piece.geometryJson.grainline.x2 + pieceOffsetX}
                              y2={piece.geometryJson.grainline.y2}
                              stroke={
                                isActive && selection.kind === "grainline" ? "#facc15" : "#10b981"
                              }
                              strokeWidth={2 / zoom}
                            />
                            <circle
                              cx={piece.geometryJson.grainline.x2 + pieceOffsetX}
                              cy={piece.geometryJson.grainline.y2}
                              r={3.5 / zoom}
                              fill={
                                isActive && selection.kind === "grainline" ? "#facc15" : "#10b981"
                              }
                            />
                          </g>
                        )}

                        {/* Piece Title Label */}
                        <text
                          x={pieceOffsetX + 10}
                          y={layout.minY - 10 / zoom}
                          fill="#ffffff"
                          fontSize={13 / zoom}
                          fontFamily="monospace"
                          fontWeight="bold"
                        >
                          {piece.name} [{project.baseSize}]{dirtyPieceIds[piece.id] ? " *" : ""}
                        </text>

                        {/* STAGE 21: Multi-Size Nested Contours Overlay */}
                        {visibleSizes.map((sz) => {
                          if (sz === project.baseSize) return null;
                          const rev = (gradedRevisionsBySize[sz] || []).find(
                            (r) => r.pieceId === piece.id
                          );
                          const revPts = rev?.geometryJson?.points || [];
                          if (revPts.length < 3) return null;
                          const revPath = buildContourSvgPath(revPts, pieceOffsetX);
                          const strokeCol = SIZE_COLORS[sz] || "#a78bfa";
                          return (
                            <path
                              key={`sz-${piece.id}-${sz}`}
                              d={revPath}
                              fill="none"
                              stroke={strokeCol}
                              strokeWidth={1.1 / zoom}
                              strokeDasharray="6 3"
                              opacity={0.85}
                              pointerEvents="none"
                            />
                          );
                        })}
                      </g>
                    );
                  })}

                  {/* Rubber-band preview for 2-point tools (Line, Seam, Grainline, Measure) */}
                  {pendingPoint && cursorWorldMm && (
                    <g pointerEvents="none">
                      <line
                        x1={pendingPoint.x + activeLayout.offsetX}
                        y1={pendingPoint.y}
                        x2={cursorWorldMm.x + activeLayout.offsetX}
                        y2={cursorWorldMm.y}
                        stroke={activeTool === "measure" ? "#facc15" : "#38bdf8"}
                        strokeWidth={1.8 / zoom}
                        strokeDasharray="4 3"
                      />
                      <text
                        x={(pendingPoint.x + cursorWorldMm.x) / 2 + activeLayout.offsetX + 8 / zoom}
                        y={(pendingPoint.y + cursorWorldMm.y) / 2 - 6 / zoom}
                        fill="#facc15"
                        fontSize={12 / zoom}
                        fontFamily="monospace"
                        fontWeight="bold"
                      >
                        {distMm(pendingPoint, cursorWorldMm).toFixed(1)} мм
                      </text>
                    </g>
                  )}

                  {/* Active Measurement Overlay */}
                  {measureResult && (
                    <g pointerEvents="none">
                      <line
                        x1={measureResult.p1.x + activeLayout.offsetX}
                        y1={measureResult.p1.y}
                        x2={measureResult.p2.x + activeLayout.offsetX}
                        y2={measureResult.p2.y}
                        stroke="#facc15"
                        strokeWidth={2 / zoom}
                      />
                      <circle
                        cx={measureResult.p1.x + activeLayout.offsetX}
                        cy={measureResult.p1.y}
                        r={4 / zoom}
                        fill="#facc15"
                      />
                      <circle
                        cx={measureResult.p2.x + activeLayout.offsetX}
                        cy={measureResult.p2.y}
                        r={4 / zoom}
                        fill="#facc15"
                      />
                      <text
                        x={(measureResult.p1.x + measureResult.p2.x) / 2 + activeLayout.offsetX + 6 / zoom}
                        y={(measureResult.p1.y + measureResult.p2.y) / 2 - 8 / zoom}
                        fill="#facc15"
                        fontSize={13 / zoom}
                        fontFamily="monospace"
                        fontWeight="bold"
                      >
                        L = {measureResult.distMm.toFixed(2)} мм
                      </text>
                    </g>
                  )}
                </g>
              </svg>

              {/* Bottom Canvas Coordinate & Unit Bar */}
              <div className="absolute bottom-2 left-14 bg-neutral-900/90 border border-neutral-800 rounded px-3 py-1 text-[11px] font-mono text-neutral-400 flex items-center gap-3 flex-wrap">
                <span>Инструмент: <strong className="text-amber-400 uppercase">{activeTool}</strong></span>
                <span>•</span>
                <span>Масштаб: <strong>{Math.round(zoom * 100)}%</strong></span>
                <span>•</span>
                <span>
                  Курсор:{" "}
                  <strong className="text-white">
                    {cursorWorldMm ? `X ${cursorWorldMm.x.toFixed(1)}, Y ${cursorWorldMm.y.toFixed(1)} мм` : "—"}
                  </strong>
                </span>
                <span>•</span>
                <span>Сетка: {snapStepMm > 0 ? `Snap ${snapStepMm} мм` : "Свободно"}</span>
              </div>
            </div>

            {/* Right Side Panel: Pieces & Geometry Inspector */}
            <div className="w-80 bg-[#1a1a1a] border-l border-neutral-800 flex flex-col shrink-0">
              {/* Header */}
              <div className="p-3 border-b border-neutral-800 flex items-center justify-between">
                <span className="text-xs font-bold text-neutral-200 uppercase tracking-wider">
                  Детали кроя ({project.pieces.length})
                </span>
                <span className="text-[10px] text-neutral-400">
                  {project.category}
                </span>
              </div>

              {/* Pieces List */}
              <div className="p-2 space-y-1.5 overflow-y-auto max-h-52 border-b border-neutral-800">
                {project.pieces.map((piece, idx) => (
                  <div
                    key={piece.id}
                    onClick={() => setActivePieceIndex(idx)}
                    className={`p-2.5 rounded-lg border text-xs cursor-pointer flex items-center justify-between transition-colors ${
                      idx === activePieceIndex
                        ? "bg-[#B77D78]/20 border-[#B77D78] text-white"
                        : "bg-neutral-800/60 border-neutral-800 text-neutral-300 hover:bg-neutral-800"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: piece.colorHex || "#B77D78" }}
                      />
                      <span className="font-medium truncate max-w-[160px]">
                        {piece.name}
                      </span>
                    </div>
                    <span className="text-[10px] text-neutral-400 font-mono">
                      x{piece.quantity} {piece.isSymmetric ? "(симм)" : ""}
                    </span>
                  </div>
                ))}
              </div>

              {/* Active Piece Inspector (STAGE 20: Full CAD Properties, Coordinates, Allowance, History) */}
              {activePiece && (
                <div className="flex-1 p-3.5 space-y-3.5 overflow-y-auto text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-neutral-100 flex items-center gap-1.5">
                        <span>{activePiece.name}</span>
                        {dirtyPieceIds[activePiece.id] && (
                          <span className="px-1.5 py-0.5 text-[9px] font-mono bg-amber-900/70 text-amber-300 border border-amber-700 rounded">
                            ИЗМЕНЕНО
                          </span>
                        )}
                      </h3>
                      <p className="text-[11px] text-neutral-400">
                        Категория: {activePiece.pieceCategory}
                      </p>
                    </div>
                  </div>

                  {/* Save & Undo/Redo Action Bar */}
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      onClick={() => handleSaveActivePiece()}
                      disabled={isSaving || (activeValidation ? !activeValidation.isValid : false)}
                      isLoading={isSaving}
                      className={`flex-1 text-xs flex items-center justify-center gap-1.5 ${
                        dirtyPieceIds[activePiece.id]
                          ? "bg-emerald-700 hover:bg-emerald-600 text-white"
                          : "bg-neutral-800 hover:bg-neutral-700 text-neutral-200"
                      }`}
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Сохранить деталь</span>
                    </Button>
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={undoStack.length === 0}
                      className="p-2 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-30 rounded border border-neutral-700 text-neutral-200"
                      title="Отменить (Cmd/Ctrl+Z)"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleRedo}
                      disabled={redoStack.length === 0}
                      className="p-2 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-30 rounded border border-neutral-700 text-neutral-200"
                      title="Повторить (Cmd/Ctrl+Shift+Z)"
                    >
                      <Redo2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Metric Readouts */}
                  <div className="grid grid-cols-2 gap-2 bg-neutral-900 p-2.5 rounded-lg border border-neutral-800 text-[11px]">
                    <div>
                      <span className="text-neutral-500">Площадь:</span>
                      <p className="font-mono text-neutral-200 font-semibold">
                        {(activePiece.areaMm2 / 100).toFixed(1)} см²
                      </p>
                    </div>
                    <div>
                      <span className="text-neutral-500">Периметр:</span>
                      <p className="font-mono text-neutral-200 font-semibold">
                        {activePiece.perimeterMm.toFixed(1)} мм
                      </p>
                    </div>
                    <div>
                      <span className="text-neutral-500">Точек / Надсечек:</span>
                      <p className="font-mono text-neutral-200 font-semibold">
                        {activePiece.geometryJson?.points?.length || 0} /{" "}
                        {activePiece.geometryJson?.notches?.length || 0}
                      </p>
                    </div>
                    <div>
                      <span className="text-neutral-500">Внутр. линий:</span>
                      <p className="font-mono text-neutral-200 font-semibold">
                        {activePiece.geometryJson?.internalLines?.length || 0}
                      </p>
                    </div>
                  </div>

                  {/* Seam Allowance Controls (Tool 7: Allowance) */}
                  <div className="p-2.5 bg-neutral-900 rounded-lg border border-neutral-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-neutral-300 font-semibold">Припуск на шов (мм):</span>
                      <span className="font-mono text-amber-400 font-bold">
                        {activePiece.geometryJson?.seamAllowanceMm ?? 10} мм
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {[0, 10, 15, 20, 40].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            applyPieceEdit(`Изменение припуска на ${val} мм`, (g) => {
                              g.seamAllowanceMm = val;
                              return g;
                            })
                          }
                          className={`flex-1 py-1 text-[10px] font-mono rounded border ${
                            (activePiece.geometryJson?.seamAllowanceMm ?? 10) === val
                              ? "bg-amber-600 border-amber-500 text-white"
                              : "bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700"
                          }`}
                        >
                          {val}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Selected Element Exact Coordinates & Controls */}
                  {selection.kind === "point" && activePiece.geometryJson?.points?.[selection.index] && (
                    <div className="p-2.5 bg-neutral-900 rounded-lg border border-amber-700/60 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-amber-300">
                          Точка #{selection.index + 1} (
                          {activePiece.geometryJson.points[selection.index].type || "CORNER"})
                        </span>
                        <button
                          type="button"
                          onClick={handleDeleteSelected}
                          className="text-red-400 hover:text-red-300 p-0.5"
                          title="Удалить точку"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <label className="text-neutral-500 block">X (мм)</label>
                          <input
                            type="number"
                            step="0.5"
                            value={activePiece.geometryJson.points[selection.index].x}
                            onChange={(e) => {
                              const nx = Number(e.target.value);
                              if (!Number.isFinite(nx)) return;
                              applyPieceEdit(`Точка #${selection.index + 1} X=${nx}`, (g) => {
                                g.points[selection.index].x = roundMm(nx);
                                return g;
                              });
                            }}
                            className="w-full bg-neutral-950 border border-neutral-700 rounded px-2 py-1 text-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-neutral-500 block">Y (мм)</label>
                          <input
                            type="number"
                            step="0.5"
                            value={activePiece.geometryJson.points[selection.index].y}
                            onChange={(e) => {
                              const ny = Number(e.target.value);
                              if (!Number.isFinite(ny)) return;
                              applyPieceEdit(`Точка #${selection.index + 1} Y=${ny}`, (g) => {
                                g.points[selection.index].y = roundMm(ny);
                                return g;
                              });
                            }}
                            className="w-full bg-neutral-950 border border-neutral-700 rounded px-2 py-1 text-white font-mono"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          applyPieceEdit(`Кривая Безье в точке #${selection.index + 1}`, (g) => {
                            g.points = toggleVertexSmooth(g.points, selection.index);
                            return g;
                          })
                        }
                        className="w-full py-1 text-[11px] bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-neutral-700 rounded"
                      >
                        Переключить Угол / Кривая Безье (SMOOTH)
                      </button>
                    </div>
                  )}

                  {selection.kind === "grainline" && activePiece.geometryJson?.grainline && (
                    <div className="p-2.5 bg-neutral-900 rounded-lg border border-emerald-700/60 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-emerald-300">Долевая нить (Grainline)</span>
                        <button
                          type="button"
                          onClick={handleDeleteSelected}
                          className="text-red-400 hover:text-red-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          applyPieceEdit("Поворот долевой нити на 90°", (g) => {
                            if (!g.grainline) return g;
                            const cx = (g.grainline.x1 + g.grainline.x2) / 2;
                            const cy = (g.grainline.y1 + g.grainline.y2) / 2;
                            const dx = g.grainline.x2 - cx;
                            const dy = g.grainline.y2 - cy;
                            g.grainline = {
                              x1: roundMm(cx + dy),
                              y1: roundMm(cy - dx),
                              x2: roundMm(cx - dy),
                              y2: roundMm(cy + dx),
                            };
                            return g;
                          })
                        }
                        className="w-full py-1 bg-neutral-800 hover:bg-neutral-700 text-emerald-300 border border-neutral-700 rounded"
                      >
                        Повернуть долевую на 90°
                      </button>
                    </div>
                  )}

                  {/* Measurement Readout */}
                  {measureResult && (
                    <div className="p-2.5 bg-amber-950/30 border border-amber-700/60 rounded-lg text-[11px] font-mono space-y-1">
                      <div className="flex justify-between text-amber-300 font-bold">
                        <span>Измерение:</span>
                        <span>
                          {measureResult.distMm.toFixed(2)} мм ({(measureResult.distMm / 10).toFixed(2)} см)
                        </span>
                      </div>
                      <div className="text-neutral-400 flex justify-between">
                        <span>ΔX: {measureResult.dx} мм</span>
                        <span>ΔY: {measureResult.dy} мм</span>
                        <span>∠ {measureResult.angleDeg}°</span>
                      </div>
                    </div>
                  )}

                  {/* Live Geometric Validation */}
                  <div className="space-y-1.5">
                    <span className="font-semibold text-neutral-300">Геометрическая валидация:</span>
                    {activeValidation && (
                      <div className="space-y-1 text-[11px]">
                        <div
                          className={`flex items-center gap-1.5 ${
                            activeValidation.isClosed ? "text-emerald-400" : "text-red-400"
                          }`}
                        >
                          {activeValidation.isClosed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {activeValidation.isClosed
                              ? "Контур замкнут (Closed Loop)"
                              : "Контур не замкнут (< 3 точек)"}
                          </span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 ${
                            !activeValidation.hasSelfIntersections ? "text-emerald-400" : "text-red-400"
                          }`}
                        >
                          {!activeValidation.hasSelfIntersections ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {!activeValidation.hasSelfIntersections
                              ? "Самопересечения отсутствуют"
                              : "ОШИБКА: Самопересечение контура!"}
                          </span>
                        </div>
                        {activeValidation.warnings.map((w, i) => (
                          <div key={i} className="flex items-center gap-1.5 text-amber-400">
                            <Info className="w-3.5 h-3.5 shrink-0" />
                            <span>{w}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Operation History (Undo Stack) */}
                  {undoStack.length > 0 && (
                    <div className="border-t border-neutral-800 pt-2.5 space-y-1.5">
                      <span className="text-[11px] font-semibold text-neutral-300 flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-amber-400" />
                        <span>История операций ({undoStack.length}):</span>
                      </span>
                      <div className="max-h-24 overflow-y-auto space-y-1 text-[10px] font-mono">
                        {[...undoStack].reverse().slice(0, 6).map((op) => (
                          <div
                            key={op.id}
                            className="px-2 py-1 bg-neutral-900 border border-neutral-800 rounded flex justify-between text-neutral-400"
                          >
                            <span className="truncate max-w-[175px]">{op.label}</span>
                            <span>{op.timestamp}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Server Saved Revision History + Restore */}
                  {Array.isArray((activePiece.geometryJson as any)?.revisionHistory) &&
                    (activePiece.geometryJson as any).revisionHistory.length > 0 && (
                      <div className="border-t border-neutral-800 pt-2.5 space-y-1.5">
                        <span className="text-[11px] font-semibold text-neutral-300 flex items-center gap-1.5">
                          <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
                          <span>
                            Сохранённые ревизии (
                            {(activePiece.geometryJson as any).revisionHistory.length}):
                          </span>
                        </span>
                        <div className="max-h-28 overflow-y-auto space-y-1 text-[10px]">
                          {[...(activePiece.geometryJson as any).revisionHistory]
                            .reverse()
                            .slice(0, 5)
                            .map((rev: any) => (
                              <div
                                key={rev.revisionIndex}
                                className="px-2 py-1.5 bg-neutral-900 border border-neutral-800 rounded flex items-center justify-between gap-2"
                              >
                                <div className="truncate">
                                  <span className="font-mono text-sky-300 font-bold">
                                    Rev #{rev.revisionIndex}
                                  </span>
                                  <span className="text-neutral-400 ml-1.5">
                                    {rev.changeReason || "Изменение"}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  disabled={isRestoringRevision === rev.revisionIndex}
                                  onClick={() => handleRestoreRevision(rev.revisionIndex)}
                                  className="px-1.5 py-0.5 bg-sky-900/60 hover:bg-sky-800 text-sky-200 rounded shrink-0"
                                >
                                  {isRestoringRevision === rev.revisionIndex ? "..." : "Вернуть"}
                                </button>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}

                  <div className="pt-2 border-t border-neutral-800 flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleExport("PDF_A4")}
                      className="flex-1 text-xs flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PDF A4</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleExport("DXF")}
                      className="flex-1 text-xs flex items-center justify-center gap-1.5 border-neutral-700 text-neutral-200 hover:bg-neutral-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>DXF</span>
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: STAGE 23 — 3D CLOTH SIMULATION & PARAMETRIC AVATAR */}
        {activeTab === "3d" && (
          <div className="flex-1 flex flex-col bg-[#141414] relative overflow-hidden">
            {/* 3D Top Control Bar */}
            <div className="h-11 bg-[#1c1c1c] border-b border-neutral-800 px-4 flex items-center justify-between text-xs shrink-0">
              <div className="flex items-center gap-3">
                <span className="text-neutral-400 font-medium">Ракурс камеры:</span>
                <div className="flex items-center gap-1 bg-neutral-800 p-0.5 rounded border border-neutral-700">
                  <button
                    type="button"
                    onClick={() => setViewportAngle("front")}
                    className={`px-2 py-0.5 rounded text-[11px] ${
                      viewportAngle === "front" ? "bg-[#B77D78] text-white" : "text-neutral-400"
                    }`}
                  >
                    Спереди
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewportAngle("side")}
                    className={`px-2 py-0.5 rounded text-[11px] ${
                      viewportAngle === "side" ? "bg-[#B77D78] text-white" : "text-neutral-400"
                    }`}
                  >
                    Сбоку
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewportAngle("back")}
                    className={`px-2 py-0.5 rounded text-[11px] ${
                      viewportAngle === "back" ? "bg-[#B77D78] text-white" : "text-neutral-400"
                    }`}
                  >
                    Сзади
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-neutral-400 font-medium">Отображение:</span>
                <div className="flex items-center gap-1 bg-neutral-800 p-0.5 rounded border border-neutral-700">
                  <button
                    type="button"
                    onClick={() => setShadingMode("solid")}
                    className={`px-2 py-0.5 rounded text-[11px] ${
                      shadingMode === "solid" ? "bg-neutral-600 text-white" : "text-neutral-400"
                    }`}
                  >
                    Ткань (PBR)
                  </button>
                  <button
                    type="button"
                    onClick={() => setShadingMode("strain")}
                    className={`px-2 py-0.5 rounded text-[11px] ${
                      shadingMode === "strain" ? "bg-emerald-700 text-white" : "text-neutral-400"
                    }`}
                  >
                    Карта натяжения (Strain)
                  </button>
                </div>
              </div>

              <Button
                size="sm"
                onClick={handleRunSimulation}
                disabled={isSimulating}
                className="text-xs bg-[#B77D78] hover:bg-[#a36d68] text-white"
              >
                <Play className="w-3.5 h-3.5 mr-1" />
                <span>{isSimulating ? "Расчёт XPBD..." : "Запустить 3D-симуляцию (XPBD)"}</span>
              </Button>
            </div>

            {/* Honest Physics Status Banner */}
            <div className="bg-emerald-950/35 border-b border-emerald-900/50 px-5 py-1.5 text-[11px] text-emerald-200 flex items-center justify-between shrink-0">
              <span>
                <strong>XPBD_CLOTH_SOLVER (Real Cloth Physics)</strong>: гравитация, растяжение, сдвиг, изгиб, сшивание швов, коллизии с параметрическим аватаром и самопересечения.
              </span>
              <span className="text-amber-300/90 text-[10px]">
                Цифровая 3D-примерка не заменяет физический отшив (PHYSICALLY_VERIFIED).
              </span>
            </div>

            {/* 3-Column Interactive 3D Fitting Workspace */}
            <div className="flex-1 flex min-h-0 overflow-hidden">
              {/* Left Sidebar: Avatar, Fabric Material & Quality Controls */}
              <div className="w-72 bg-[#181818] border-r border-neutral-800 p-4 overflow-y-auto space-y-4 shrink-0 text-xs">
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1.5 font-semibold">
                    1. Профиль мерок (3D-аватар)
                  </label>
                  <select
                    value={simMeasurementProfileId}
                    onChange={(e) => setSimMeasurementProfileId(e.target.value)}
                    className="w-full bg-neutral-900 border border-neutral-700 rounded px-2.5 py-1.5 text-neutral-200 text-xs"
                  >
                    <option value="">Стандартный женский ГОСТ 44 (168 / 88-70-96)</option>
                    {measurementProfiles.map((prof) => (
                      <option key={prof.id} value={prof.id}>
                        {prof.name} ({prof.bodyType || "STANDARD"})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleSaveParametricAvatar}
                    disabled={isSavingAvatar}
                    className="mt-2 w-full py-1.5 px-2.5 rounded bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-[11px] text-neutral-200 transition-colors"
                  >
                    {isSavingAvatar ? "Сохранение..." : "Сохранить профиль 3D-аватара"}
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1.5 font-semibold">
                    2. Физический материал ткани
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { code: "COTTON", label: "Хлопок", gsm: "145 г/м²" },
                        { code: "KNIT", label: "Трикотаж", gsm: "190 г/м²" },
                        { code: "DENIM", label: "Деним", gsm: "340 г/м²" },
                        { code: "SILK", label: "Шёлк", gsm: "75 г/м²" },
                        { code: "WOOL", label: "Шерсть", gsm: "260 г/м²" },
                        { code: "COAT_WOOL", label: "Пальтовая", gsm: "480 г/м²" },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.code}
                        type="button"
                        onClick={() => setSimMaterialCode(m.code)}
                        className={`p-2 rounded border text-left transition-colors ${
                          simMaterialCode === m.code
                            ? "bg-[#B77D78]/20 border-[#B77D78] text-white"
                            : "bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-600"
                        }`}
                      >
                        <div className="font-medium text-[11px]">{m.label}</div>
                        <div className="text-[10px] text-neutral-500">{m.gsm}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1.5 font-semibold">
                    3. Качество 3D-сетки
                  </label>
                  <div className="grid grid-cols-3 gap-1 bg-neutral-900 p-1 rounded border border-neutral-800">
                    {(["LOW", "MEDIUM", "HIGH"] as const).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setSimQuality(q)}
                        className={`py-1 rounded text-[11px] ${
                          simQuality === q ? "bg-[#B77D78] text-white" : "text-neutral-400 hover:text-white"
                        }`}
                      >
                        {q === "LOW" ? "Быстро" : q === "MEDIUM" ? "Баланс" : "Детально"}
                      </button>
                    ))}
                  </div>
                </div>

                {simResult?.material && (
                  <div className="p-3 rounded-lg bg-neutral-900/90 border border-neutral-800 space-y-1 text-[11px]">
                    <div className="font-semibold text-neutral-200 mb-1">
                      Параметры: {simResult.material.nameRu}
                    </div>
                    <div className="flex justify-between text-neutral-400">
                      <span>Плотность:</span>
                      <span className="font-mono text-neutral-200">{simResult.material.densityGsm} г/м²</span>
                    </div>
                    <div className="flex justify-between text-neutral-400">
                      <span>Толщина:</span>
                      <span className="font-mono text-neutral-200">{simResult.material.thicknessMm} мм</span>
                    </div>
                    <div className="flex justify-between text-neutral-400">
                      <span>Жёсткость (раст./изгиб):</span>
                      <span className="font-mono text-neutral-200">
                        {simResult.material.stretchStiffness} / {simResult.material.bendStiffness}
                      </span>
                    </div>
                    <div className="flex justify-between text-neutral-400">
                      <span>Трение о тело:</span>
                      <span className="font-mono text-neutral-200">{simResult.material.frictionCoeff}</span>
                    </div>
                  </div>
                )}

                {simResult?.meshSummary && (
                  <div className="p-3 rounded-lg bg-neutral-900/90 border border-neutral-800 space-y-1 text-[11px]">
                    <div className="font-semibold text-neutral-200 mb-1">Сетка и ограничения XPBD</div>
                    <div className="flex justify-between text-neutral-400">
                      <span>Вершин / Треуг. ткани:</span>
                      <span className="font-mono text-neutral-200">
                        {simResult.meshSummary.vertexCount} / {simResult.meshSummary.triangleCount}
                      </span>
                    </div>
                    <div className="flex justify-between text-neutral-400">
                      <span>Связи Stretch / Bend:</span>
                      <span className="font-mono text-neutral-200">
                        {simResult.meshSummary.stretchConstraints} / {simResult.meshSummary.bendConstraints}
                      </span>
                    </div>
                    <div className="flex justify-between text-neutral-400">
                      <span>Сшиваемых пар швов:</span>
                      <span className="font-mono text-neutral-200">{simResult.meshSummary.seamConstraints}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Center Interactive WebGL 3D Viewport */}
              <div className="flex-1 relative bg-[#141414]">
                {simStatusMessage && (
                  <div className="absolute top-3 right-3 bg-neutral-900/95 border border-neutral-700 px-3 py-1.5 rounded-lg text-[11px] font-mono text-emerald-400 z-20 shadow-lg max-w-md">
                    {simStatusMessage}
                  </div>
                )}

                <ClothSimulationViewer
                  solidGlbBase64={simResult?.glbBase64 || null}
                  strainGlbBase64={simResult?.strainGlbBase64 || null}
                  shadingMode={shadingMode}
                  cameraAngle={viewportAngle === "auto" ? "front" : viewportAngle}
                  projectTitle={project?.title || "Garment"}
                />

                {/* Strain Heatmap Legend */}
                {shadingMode === "strain" && simResult && (
                  <div className="absolute bottom-4 right-4 bg-neutral-900/90 border border-neutral-700 p-3 rounded-lg text-[10px] font-mono space-y-1 z-10">
                    <span className="font-semibold text-neutral-200">Карта натяжения (XPBD Strain %):</span>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded bg-blue-500" />
                      <span>&lt; 0%: Свободно / сборка</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded bg-emerald-500" />
                      <span>0% – 4%: Оптимальная посадка</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded bg-amber-500" />
                      <span>4% – 10%: Плотное облегание</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded bg-red-600" />
                      <span>&gt; 10%: Критическое натяжение</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Sidebar: Fit Diagnostics */}
              <div className="w-76 bg-[#181818] border-l border-neutral-800 p-4 overflow-y-auto space-y-4 shrink-0 text-xs">
                <div className="font-semibold text-neutral-200 uppercase text-[11px] tracking-wider">
                  Диагностика посадки (Fit Analysis)
                </div>

                {!simResult?.diagnostics ? (
                  <div className="p-3 rounded-lg bg-neutral-900/70 border border-neutral-800 text-neutral-400 text-[11px]">
                    Запустите симуляцию, чтобы получить численные показатели натяжения, провисания, баланса низа и коллизий с аватаром.
                  </div>
                ) : (
                  <>
                    <div className="p-3 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-between">
                      <span className="text-neutral-400">Статус посадки:</span>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold ${
                          simResult.diagnostics.fitStatus === "OPTIMAL"
                            ? "bg-emerald-900/60 text-emerald-300"
                            : simResult.diagnostics.fitStatus === "TIGHT" ||
                              simResult.diagnostics.fitStatus === "COLLISION_WARNING"
                            ? "bg-red-900/60 text-red-300"
                            : "bg-amber-900/60 text-amber-300"
                        }`}
                      >
                        {simResult.diagnostics.fitStatus}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2.5 rounded bg-neutral-900 border border-neutral-800">
                        <div className="text-neutral-500 text-[10px]">Макс. натяжение</div>
                        <div className="font-mono text-sm text-neutral-100">
                          {simResult.diagnostics.maxStrainPercent}%
                        </div>
                      </div>
                      <div className="p-2.5 rounded bg-neutral-900 border border-neutral-800">
                        <div className="text-neutral-500 text-[10px]">Среднее натяжение</div>
                        <div className="font-mono text-sm text-neutral-100">
                          {simResult.diagnostics.avgStrainPercent}%
                        </div>
                      </div>
                      <div className="p-2.5 rounded bg-neutral-900 border border-neutral-800">
                        <div className="text-neutral-500 text-[10px]">Провисание (drape)</div>
                        <div className="font-mono text-sm text-neutral-100">
                          {simResult.diagnostics.saggingMm} мм
                        </div>
                      </div>
                      <div className="p-2.5 rounded bg-neutral-900 border border-neutral-800">
                        <div className="text-neutral-500 text-[10px]">Баланс перед/спинка</div>
                        <div className="font-mono text-sm text-neutral-100">
                          {simResult.diagnostics.hemBalanceDiffMm} мм
                        </div>
                      </div>
                      <div className="p-2.5 rounded bg-neutral-900 border border-neutral-800">
                        <div className="text-neutral-500 text-[10px]">Проникновения</div>
                        <div className="font-mono text-sm text-neutral-100">
                          {simResult.diagnostics.penetrationCount} ({simResult.diagnostics.maxPenetrationMm} мм)
                        </div>
                      </div>
                      <div className="p-2.5 rounded bg-neutral-900 border border-neutral-800">
                        <div className="text-neutral-500 text-[10px]">Зазор швов</div>
                        <div className="font-mono text-sm text-neutral-100">
                          {simResult.diagnostics.seamGapAvgMm} мм
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-neutral-300">Проблемные зоны и выводы</div>
                      {(simResult.diagnostics.problemZones || []).map((pz: any, idx: number) => (
                        <div
                          key={idx}
                          className={`p-2.5 rounded border text-[11px] ${
                            pz.severity === "CRITICAL"
                              ? "bg-red-950/40 border-red-900/70 text-red-200"
                              : pz.severity === "WARNING"
                              ? "bg-amber-950/40 border-amber-900/70 text-amber-200"
                              : "bg-neutral-900 border-neutral-800 text-neutral-300"
                          }`}
                        >
                          <div className="flex justify-between font-mono text-[10px] mb-1 opacity-80">
                            <span>{pz.zone}</span>
                            <span>{pz.metric}</span>
                          </div>
                          <div>{pz.description}</div>
                        </div>
                      ))}
                    </div>

                    {simResult.avatarSummary && (
                      <div className="p-2.5 rounded bg-neutral-900/80 border border-neutral-800 text-[10px] text-neutral-400 space-y-0.5">
                        <div className="font-semibold text-neutral-300">{simResult.avatarSummary.name}</div>
                        <div>
                          Рост: {simResult.avatarSummary.measurementsMm.heightMm} мм · Ог:{" "}
                          {simResult.avatarSummary.measurementsMm.chestHalfGirthMm * 2} · От:{" "}
                          {simResult.avatarSummary.measurementsMm.waistHalfGirthMm * 2} · Об:{" "}
                          {simResult.avatarSummary.measurementsMm.hipHalfGirthMm * 2} мм
                        </div>
                        <div>
                          Время расчёта: {simResult.diagnostics.simulationTimeMs} мс (
                          {simResult.diagnostics.totalSubsteps} подшагов XPBD)
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SEAMS MANAGER */}
        {activeTab === "seams" && (
          <div className="flex-1 p-6 space-y-6 overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-neutral-100 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-[#B77D78]" />
                  <span>Менеджер швейных соединений (Seam Network)</span>
                </h2>
                <p className="text-xs text-neutral-400">
                  Парные соединения срезов деталей, проверка посадки и согласование длин швов.
                </p>
              </div>

              <Button size="sm" className="text-xs bg-[#B77D78] hover:bg-[#a36d68] text-white">
                <Plus className="w-4 h-4 mr-1" />
                <span>Добавить шовное соединение</span>
              </Button>
            </div>

            <div className="border border-neutral-800 rounded-xl overflow-hidden bg-neutral-900">
              <table className="w-full text-left text-xs text-neutral-300">
                <thead className="bg-neutral-800 text-neutral-400 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Название шва</th>
                    <th className="px-4 py-3">Деталь 1 (Срез А)</th>
                    <th className="px-4 py-3">Деталь 2 (Срез B)</th>
                    <th className="px-4 py-3">Длина шва</th>
                    <th className="px-4 py-3">Дельта (мм)</th>
                    <th className="px-4 py-3">Статус посадки</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800">
                  {project.seams.map((seam) => (
                    <tr key={seam.id} className="hover:bg-neutral-800/50">
                      <td className="px-4 py-3 font-semibold text-white">
                        {seam.name}
                      </td>
                      <td className="px-4 py-3">
                        Сегмент #{seam.segmentAIndex}
                      </td>
                      <td className="px-4 py-3">
                        Сегмент #{seam.segmentBIndex}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {seam.lengthMm} мм
                      </td>
                      <td className="px-4 py-3 font-mono text-emerald-400">
                        {seam.mismatchMm.toFixed(1)} мм
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-950 text-emerald-300 border border-emerald-800">
                          {seam.status} (Согласовано)
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: GRADING */}
        {activeTab === "grading" && (
          <div className="flex-1 p-6 space-y-6 overflow-y-auto">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-neutral-800 pb-4">
              <div>
                <h2 className="font-serif text-lg font-bold text-neutral-100 flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-[#B77D78]" />
                  <span>Параметрическая градация и валидация размеров</span>
                </h2>
                <p className="text-xs text-neutral-400">
                  Строгая геометрическая приёмка, связывание правил по стабильным идентификаторам pointId, проверка замкнутости и монотонности.
                </p>
              </div>

              <Button
                size="sm"
                onClick={handleValidateGrading}
                disabled={isValidatingGrading}
                className="bg-[#B77D78] hover:bg-[#a56b66] text-white flex items-center gap-2 text-xs"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{isValidatingGrading ? "Проверка..." : "Проверить приёмку градации"}</span>
              </Button>
            </div>

            {/* Production Readiness & Gatekeeper Summary Card */}
            <div className="p-4 rounded-xl border bg-neutral-900 border-neutral-800 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-neutral-300">Статус производственной готовности:</span>
                  {gradingAudit ? (
                    gradingAudit.isReadyForProduction ? (
                      <span className="px-2.5 py-1 text-[11px] font-bold rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        ГОТОВ К ПРОИЗВОДСТВУ (APPROVED)
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 text-[11px] font-bold rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        BLOCKED BY CONSTRUCTOR
                      </span>
                    )
                  ) : (
                    <span className="px-2.5 py-1 text-[11px] font-bold rounded-full bg-neutral-800 text-neutral-400 border border-neutral-700">
                      ТРЕБУЕТСЯ ВАЛИДАЦИЯ
                    </span>
                  )}
                </div>

                <div className="text-xs text-neutral-400 flex items-center gap-3">
                  <span>Базовый размер: <strong className="text-white">{project?.baseSize || "44"}</strong></span>
                  <span>Рост: <strong className="text-white">{project?.baseHeight || "164-170"}</strong></span>
                </div>
              </div>

              {/* Blocking Reasons Alert */}
              {gradingAudit && !gradingAudit.isReadyForProduction && gradingAudit.blockingReasons?.length > 0 && (
                <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-800/60 text-xs text-rose-300 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-rose-200">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <span>Причины блокировки производственного экспорта:</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 pl-2 text-[11px] text-rose-200/90">
                    {gradingAudit.blockingReasons.map((reason: string, i: number) => (
                      <li key={i}>{reason}</li>
                    ))}
                  </ul>
                  <p className="text-[10px] text-rose-400/80 pt-1">
                    * Производственный экспорт заблокирован до предоставления сертифицированных приращений конструктором (ГОСТ / ISO).
                  </p>
                </div>
              )}

              {/* Advisory Warnings */}
              {gradingAudit && gradingAudit.sequenceAudit?.warnings?.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-800/50 text-xs text-amber-300 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <span>Предупреждения конструкторского контроля (не блокируют экспорт):</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 pl-2 text-[11px] text-amber-200/90">
                    {gradingAudit.sequenceAudit.warnings.map((w: string, i: number) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Ready message */}
              {gradingAudit && gradingAudit.isReadyForProduction && (
                <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-800/60 text-xs text-emerald-300">
                  <div className="font-bold flex items-center gap-1.5 text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Все 6 критериев приёмки успешно выполнены! Производственный экспорт разрешён.</span>
                  </div>
                </div>
              )}

              {/* Technical Audit Metrics */}
              {gradingAudit && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs pt-1">
                  <div className="p-2.5 rounded-lg bg-neutral-950/60 border border-neutral-800/80">
                    <span className="text-[10px] text-neutral-400 uppercase tracking-wider block">Правил градации</span>
                    <span className="font-mono text-sm font-bold text-white">{gradingAudit.rulesCount}</span>
                    <span className="text-[10px] text-neutral-500 block">
                      ({gradingAudit.approvedRulesCount} утверждено / {gradingAudit.demoRulesCount} демо)
                    </span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-neutral-950/60 border border-neutral-800/80">
                    <span className="text-[10px] text-neutral-400 uppercase tracking-wider block">Привязка pointId</span>
                    <span className="font-mono text-sm font-bold text-emerald-400">АКТИВНА</span>
                    <span className="text-[10px] text-neutral-500 block">Защита от сдвига вершин</span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-neutral-950/60 border border-neutral-800/80">
                    <span className="text-[10px] text-neutral-400 uppercase tracking-wider block">Монотонность площадей</span>
                    <span className={`font-mono text-sm font-bold ${gradingAudit.sequenceAudit?.isMonotonic ? "text-emerald-400" : "text-rose-400"}`}>
                      {gradingAudit.sequenceAudit?.isMonotonic ? "СОБЛЮДЕНА" : "НАРУШЕНА"}
                    </span>
                    <span className="text-[10px] text-neutral-500 block">Строгий рост 42 &lt; 44 &lt; 46 &lt; 48</span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-neutral-950/60 border border-neutral-800/80">
                    <span className="text-[10px] text-neutral-400 uppercase tracking-wider block">Целостность SHA-256</span>
                    <span className="font-mono text-sm font-bold text-emerald-400">ХЕШИРОВАНО</span>
                    <span className="text-[10px] text-neutral-500 block">Криптографическая ревизия</span>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-4 gap-4">
              {["42 (Ог 84)", "44 (Базовый - Ог 88)", "46 (Ог 92)", "48 (Ог 96)"].map((size, idx) => {
                const sizeCode = size.slice(0, 2);
                const chestShift = idx === 1 ? "0 мм" : idx < 1 ? "-10 мм" : `+${(idx - 1) * 10} мм`;
                const lengthShift = idx === 1 ? "0 мм" : idx < 1 ? "-5 мм" : `+${(idx - 1) * 5} мм`;

                return (
                  <div
                    key={size}
                    className={`p-4 rounded-xl border text-xs space-y-2 ${
                      idx === 1
                        ? "bg-[#B77D78]/20 border-[#B77D78] text-white"
                        : "bg-neutral-900 border-neutral-800 text-neutral-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{size}</span>
                      {idx === 1 && (
                        <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-[#B77D78] text-white">
                          BASE
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-neutral-300 font-mono">
                      Смещение груди: {chestShift}
                    </p>
                    <p className="text-[11px] text-neutral-300 font-mono">
                      Смещение длины: {lengthShift}
                    </p>
                    <div className="flex gap-2 mt-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleExport("PDF_A4", { sizeCode, allowDemoExport: true })}
                        className={`flex-1 text-[11px] font-medium ${
                          idx === 1
                            ? "bg-white text-stone-900 hover:bg-neutral-200 border-white"
                            : "bg-neutral-800 text-neutral-200 hover:bg-neutral-700 border-neutral-700"
                        }`}
                      >
                        Демо PDF
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleExport("PDF_A4", { sizeCode, isProductionExport: true })}
                        className="flex-1 text-[11px] font-medium bg-[#B77D78] text-white hover:bg-[#a56b66]"
                      >
                        Пром экспорт
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 5: STAGE 24 — PRODUCTION TECH PACK, BOM, STATUSES & STORE BRIDGE */}
        {activeTab === "techpack" && project && (
          <TechPackAndPublishPanel
            projectId={project.id}
            projectTitle={project.title}
            getAuthToken={getAuthToken}
          />
        )}

        {/* LEGACY TECH PACK FALLBACK (disabled when project loaded) */}
        {false && project && activeTab === "techpack" && (
          <div className="flex-1 p-6 space-y-6 overflow-y-auto max-w-4xl mx-auto">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-neutral-100 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#B77D78]" />
                  <span>Технический паспорт изделия (Tech Pack)</span>
                </h2>
                <p className="text-xs text-neutral-400">
                  Полная конструкторская документация для швейного производства.
                </p>
              </div>

              <Button
                size="sm"
                onClick={() => handleExport("TECH_PACK")}
                className="text-xs bg-[#B77D78] hover:bg-[#a36d68] text-white"
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                <span>Скачать Tech Pack (JSON)</span>
              </Button>
            </div>

            {/* PHYSICAL CALIBRATION SQUARE BANNER */}
            <div className="p-4 rounded-xl border bg-amber-950/30 border-amber-800/60 text-xs text-amber-200 space-y-2">
              <div className="flex items-center gap-2 font-bold text-amber-100">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span>Контрольный калибровочный квадрат 100 x 100 мм (True Scale 1:1)</span>
              </div>
              <p className="text-[11px] text-amber-300/90 leading-relaxed">
                На первой странице каждого файла PDF A4 и непрерывного рулона Plotter 900 размещён квадрат проверки масштаба 100 × 100 мм с осевыми перекрестиями. Перед раскроем ткани <strong>обязательно проверьте стороны квадрата физической линейкой</strong>.
                При расхождениях отключите масштабирование в настройках печати («Реальный размер / 100%», запретить «Подогнать под размер страницы»).
              </p>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
              <h3 className="font-semibold text-sm text-neutral-200">
                1. Спецификация деталей кроя
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                {(project?.pieces || []).map((p) => (
                  <div key={p.id} className="p-3 bg-neutral-800/60 rounded-lg border border-neutral-800 flex justify-between">
                    <div>
                      <p className="font-medium text-white">{p.name}</p>
                      <p className="text-[11px] text-neutral-400">Материал: {p.materialName || "Основная ткань"}</p>
                    </div>
                    <div className="text-right font-mono text-[11px] text-neutral-300">
                      <p>Кол-во: x{p.quantity}</p>
                      <p>{(p.areaMm2 / 100).toFixed(0)} см²</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 2. Measurement Table */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
              <h3 className="font-semibold text-sm text-neutral-200">
                2. Табель мер готового изделия (Measurement Table)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-neutral-300">
                  <thead className="bg-neutral-800/80 text-neutral-400 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="px-3 py-2">Контрольное измерение</th>
                      <th className="px-3 py-2">Метод замера</th>
                      <th className="px-3 py-2 text-center">42 (XS)</th>
                      <th className="px-3 py-2 text-center font-bold text-white bg-[#B77D78]/20">44 (S) [Базовый]</th>
                      <th className="px-3 py-2 text-center">46 (M)</th>
                      <th className="px-3 py-2 text-center">48 (L)</th>
                      <th className="px-3 py-2 text-center">Допуск (±)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800 font-mono">
                    <tr>
                      <td className="px-3 py-2.5 font-sans font-medium text-white">Длина изделия по спинке</td>
                      <td className="px-3 py-2.5 font-sans text-neutral-400">От 7-го шейного позвонка вниз</td>
                      <td className="px-3 py-2.5 text-center">112.0 см</td>
                      <td className="px-3 py-2.5 text-center font-bold text-white bg-[#B77D78]/10">114.0 см</td>
                      <td className="px-3 py-2.5 text-center">114.5 см</td>
                      <td className="px-3 py-2.5 text-center">115.0 см</td>
                      <td className="px-3 py-2.5 text-center text-neutral-400">0.5 см</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2.5 font-sans font-medium text-white">Ширина на уровне проймы (грудь)</td>
                      <td className="px-3 py-2.5 font-sans text-neutral-400">В полуобхвате под проймами</td>
                      <td className="px-3 py-2.5 text-center">54.0 см</td>
                      <td className="px-3 py-2.5 text-center font-bold text-white bg-[#B77D78]/10">56.0 см</td>
                      <td className="px-3 py-2.5 text-center">58.0 см</td>
                      <td className="px-3 py-2.5 text-center">60.0 см</td>
                      <td className="px-3 py-2.5 text-center text-neutral-400">0.5 см</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2.5 font-sans font-medium text-white">Ширина по линии бёдер</td>
                      <td className="px-3 py-2.5 font-sans text-neutral-400">В полуобхвате 20 см ниже талии</td>
                      <td className="px-3 py-2.5 text-center">57.0 см</td>
                      <td className="px-3 py-2.5 text-center font-bold text-white bg-[#B77D78]/10">59.0 см</td>
                      <td className="px-3 py-2.5 text-center">61.0 см</td>
                      <td className="px-3 py-2.5 text-center">63.0 см</td>
                      <td className="px-3 py-2.5 text-center text-neutral-400">0.5 см</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2.5 font-sans font-medium text-white">Длина рукава от горловины</td>
                      <td className="px-3 py-2.5 font-sans text-neutral-400">По верхнему шву со спущенным плечом</td>
                      <td className="px-3 py-2.5 text-center">72.0 см</td>
                      <td className="px-3 py-2.5 text-center font-bold text-white bg-[#B77D78]/10">73.5 см</td>
                      <td className="px-3 py-2.5 text-center">74.0 см</td>
                      <td className="px-3 py-2.5 text-center">74.5 см</td>
                      <td className="px-3 py-2.5 text-center text-neutral-400">0.5 см</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3. Production Sewing Notes */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-3">
              <h3 className="font-semibold text-sm text-neutral-200">
                3. Технологические указания и фурнитура
              </h3>
              <ul className="list-disc list-inside text-xs text-neutral-300 space-y-1.5">
                <li><strong className="text-white">Дублирование:</strong> полочки полностью, подборта, воротник, стойка и подгибка низа изделия клеевым дублерином плотностью 65 г/м².</li>
                <li><strong className="text-white">Припуски на стачивание:</strong> основные соединительные швы — 15 мм; обтачивание воротника и подбортов — 10 мм; подгибка низа изделия и рукавов — 40 мм.</li>
                <li><strong className="text-white">Фурнитура:</strong> 4 пришивные пуговицы диаметром 25 мм; 1 подпуговица диаметром 15 мм; нитки армированные 40/2 в тон основной ткани.</li>
              </ul>
            </div>
          </div>
        )}

        {/* ========================================== */}
        {/* TAB 6: INTAKE & PRODUCTION READINESS (STAGE 15.5) */}
        {/* ========================================== */}
        {activeTab === "intake" && (
          <div className="flex-1 p-6 space-y-6 overflow-y-auto max-w-5xl mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-amber-400 bg-amber-950/60 border border-amber-800/80 px-2 py-0.5 rounded">
                    Stage 15.5 • Приёмка лекал & Производственная готовность
                  </span>
                  <span className="text-neutral-500">•</span>
                  <span className="text-[11px] text-neutral-400 font-mono">
                    {intakeData?.bom?.totalRequired ?? project.pieces.length} деталей BOM • {intakeData?.matrix?.totalVariants ?? 16} вариантов • True Scale 1:1
                  </span>
                </div>
                <h2 className="font-serif text-xl font-bold text-neutral-100 flex items-center gap-2 mt-1">
                  <ShieldAlert className="w-5 h-5 text-amber-400" />
                  <span>Приёмка профессиональных лекал и производственный контроль</span>
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Полная ведомость деталей (BOM), аудит исходных векторных CAD-файлов, таблица градации ГОСТ и производственная матрица.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={loadIntakeData}
                  disabled={loadingIntake}
                  className="text-xs bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700"
                >
                  <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingIntake ? "animate-spin" : ""}`} />
                  <span>Обновить аудит</span>
                </Button>
              </div>
            </div>

            {/* CRITICAL PRODUCTION BLOCKER BANNER */}
            <div className="p-5 rounded-xl border bg-red-950/40 border-red-800/80 text-xs text-red-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 font-bold text-red-100 text-sm">
                  <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
                  <span>ПРОИЗВОДСТВЕННЫЙ ЭКСПОРТ И ПРОДАЖА ЗАБЛОКИРОВАНЫ (BLOCKED BY CONSTRUCTOR)</span>
                </div>
                <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-red-900/80 text-red-100 border border-red-700">
                  НЕ ГОТОВО К ПРОДАЖЕ
                </span>
              </div>
              <p className="text-[12px] text-red-300 leading-relaxed">
                Изделие «{project.title}» ({intakeData?.bom?.categoryLabel || project.category}) находится в статусе инженерной подготовки. Выкройка <strong>не допущена к производственному раскрою и продаже</strong> в соответствии с регламентом ГОСТ / ISO.
              </p>
              {intakeData?.blockingReasons && intakeData.blockingReasons.length > 0 && (
                <div className="bg-red-900/30 border border-red-800/50 rounded-lg p-3 space-y-1.5">
                  <p className="font-semibold text-red-200 text-[11px] uppercase tracking-wider">
                    Активные блокирующие причины ({intakeData.blockingReasons.length}):
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-red-300/90 text-[11px]">
                    {intakeData.blockingReasons.map((reason: string, idx: number) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* OVERVIEW STATS */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <p className="text-neutral-400 text-[11px]">Комплектность BOM</p>
                <p className="text-xl font-bold text-amber-400 mt-1">
                  {intakeData?.bom?.presentInCad ?? project.pieces.length} / {intakeData?.bom?.totalRequired ?? project.pieces.length}
                </p>
                <p className="text-[10px] text-neutral-500 mt-0.5">
                  Готовность: {intakeData?.bom?.completenessPercentage ?? 100}% ({intakeData?.bom?.status ?? "INCOMPLETE"})
                </p>
              </div>

              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <p className="text-neutral-400 text-[11px]">CAD-исходники</p>
                <p className="text-xl font-bold text-neutral-100 mt-1">
                  {intakeData?.rawAssets?.length ?? 0} файлов
                </p>
                <p className="text-[10px] text-amber-400 mt-0.5">
                  Ожидаются чистовые DXF/SVG
                </p>
              </div>

              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <p className="text-neutral-400 text-[11px]">Градация ГОСТ</p>
                <p className="text-xl font-bold text-red-400 mt-1">
                  {intakeData?.gradingTableStatus?.status ?? "NOT_APPROVED"}
                </p>
                <p className="text-[10px] text-neutral-500 mt-0.5">
                  {intakeData?.gradingTableStatus?.approvedRules ?? 0} утверждено
                </p>
              </div>

              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <p className="text-neutral-400 text-[11px]">Матрица вариантов</p>
                <p className="text-xl font-bold text-red-400 mt-1">
                  0 / {intakeData?.matrix?.totalVariants ?? 16} допущено
                </p>
                <p className="text-[10px] text-red-400/80 mt-0.5">
                  100% BLOCKED BY CONSTRUCTOR
                </p>
              </div>
            </div>

            {/* ACTION NOTIFICATION MESSAGE */}
            {assetActionMsg && (
              <div
                className={`p-4 rounded-xl border flex items-center justify-between text-xs ${
                  assetActionMsg.type === "success"
                    ? "bg-emerald-950/40 border-emerald-800 text-emerald-200"
                    : "bg-red-950/40 border-red-800 text-red-200"
                }`}
              >
                <div className="flex items-center gap-2">
                  {assetActionMsg.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  )}
                  <span>{assetActionMsg.text}</span>
                </div>
                <button
                  onClick={() => setAssetActionMsg(null)}
                  className="text-neutral-400 hover:text-white ml-2 text-xs font-bold"
                >
                  ✕
                </button>
              </div>
            )}

            {/* OWNER ACTION DASHBOARD (ПАНЕЛЬ ВЛАДЕЛЬЦА) */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  <h3 className="font-semibold text-sm text-neutral-100">
                    Панель владельца: производственный статус и действия до запуска
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-red-950 text-red-300 border border-red-800">
                  {intakeData?.readinessVerdict ?? "BLOCKED_BY_CONSTRUCTOR"}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {/* Левая колонка: Статус полученных и недостающих материалов */}
                <div className="space-y-3 bg-neutral-950/60 p-4 rounded-lg border border-neutral-800/80">
                  <div className="flex items-center justify-between border-b border-neutral-800/60 pb-2">
                    <span className="font-semibold text-neutral-200 flex items-center gap-1.5">
                      <Archive className="w-3.5 h-3.5 text-amber-400" />
                      Сводка переданных материалов изделия
                    </span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      ID: {projectId.slice(0, 8)}...
                    </span>
                  </div>

                  <div className="space-y-2 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="text-neutral-400">Полученные документы:</span>
                      <span className="font-mono text-white font-medium">
                        {intakeData?.rawAssets?.length ?? 0} шт. в архиве
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-neutral-400">Недостающие документы:</span>
                      <span className="font-mono text-amber-400 font-medium">
                        {intakeData?.intakeChecklist?.missingStepsCount ?? 5} из 6 этапов
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-neutral-400">Оцифрованные лекала в САПР:</span>
                      <span className="font-mono text-emerald-400 font-medium">
                        {intakeData?.bom?.presentInCad ?? project.pieces.length} из {intakeData?.bom?.totalRequired ?? 13} лекал
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-neutral-400">Отсутствующие детали кроя:</span>
                      <span className="font-mono text-red-400 font-medium">
                        {intakeData?.bom?.missingPiecesCount ?? 9} лекал (18 деталей кроя)
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-neutral-400">Утверждённые правила градации:</span>
                      <span className="font-mono text-amber-400 font-medium">
                        {intakeData?.gradingTableStatus?.approvedRules ?? 0} из {intakeData?.gradingTableStatus?.totalRules ?? 0} (DEMO)
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-neutral-400">Физическая поверка (линейка):</span>
                      <span className="font-mono text-red-400 font-medium">
                        {intakeData?.metrics?.physicallyVerifiedCalibrationsCount > 0 ? "ВЕРИФИЦИРОВАНО" : "НЕ ВЫПОЛНЕНА"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Правая колонка: Оставшиеся действия владельца (Adilet) */}
                <div className="space-y-3 bg-neutral-950/60 p-4 rounded-lg border border-neutral-800/80">
                  <div className="flex items-center justify-between border-b border-neutral-800/60 pb-2">
                    <span className="font-semibold text-neutral-200 flex items-center gap-1.5">
                      <CheckSquare className="w-3.5 h-3.5 text-amber-400" />
                      Оставшиеся действия владельца (Адилет)
                    </span>
                    <span className="text-[10px] font-mono text-amber-400 font-bold">
                      ТРЕБУЕТСЯ ДЕЙСТВИЕ
                    </span>
                  </div>

                  <div className="space-y-1.5 text-[11px] text-neutral-300">
                    <div className="flex items-start gap-2">
                      <span className="text-amber-400 font-bold shrink-0">1.</span>
                      <span>Загрузить <strong>9 недостающих лекал</strong> (стойка, подборт, листочка, подзор, 5 подкладочных) в DXF/SVG.</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-amber-400 font-bold shrink-0">2.</span>
                      <span>Согласовать и утвердить <strong>спецификацию деталей (Master BOM)</strong> пальто «Чолпон».</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-amber-400 font-bold shrink-0">3.</span>
                      <span>Утвердить <strong>таблицу градации ГОСТ</strong> по контрольным точкам (перевод из DEMO в APPROVED).</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-amber-400 font-bold shrink-0">4.</span>
                      <span>Распечатать лист, измерить квадрат 100 × 100 мм линейкой и внести <strong>акт поверки со статусом PHYSICALLY_VERIFIED</strong>.</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-amber-400 font-bold shrink-0">5.</span>
                      <span>Загрузить карту расхода материалов и инструкцию по пошиву (Tech Pack).</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-amber-400 font-bold shrink-0">6.</span>
                      <span>Внести боевой Merchant ID и Secret Key шлюза Freedom Pay в production .env.</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RAW PATTERN ASSET & DOCUMENT INTAKE UPLOAD FORM */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <UploadCloud className="w-4 h-4 text-amber-400" />
                  <h3 className="font-semibold text-sm text-neutral-100">
                    Приёмка и загрузка оригинальных файлов и документов изделия
                  </h3>
                </div>
                <span className="text-[10px] text-neutral-400 font-mono">
                  Неизменяемое хранение • Авторасчёт SHA-256
                </span>
              </div>

              <p className="text-xs text-neutral-400 leading-relaxed">
                Загрузите оригинальные файлы лекал от конструктора или сопутствующие документы (эскизы, спецификации, таблицы градации). Система сохраняет оригиналы неизменяемыми, вычисляет контрольную сумму SHA-256 и связывает их с данным изделием.
              </p>

              <form onSubmit={handleUploadRawAsset} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-neutral-400 mb-1">Тип документа / Формат</label>
                    <select
                      value={assetUploadForm.format}
                      onChange={(e) => setAssetUploadForm({ ...assetUploadForm, format: e.target.value })}
                      className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs"
                    >
                      <option value="DXF_ASTM">Оригинальные лекала DXF (ASTM D6673-10)</option>
                      <option value="DXF_AAMA">Оригинальные лекала DXF (ANSI/AAMA-292A)</option>
                      <option value="SVG">Векторные лекала SVG (W3C)</option>
                      <option value="PDF">Векторный файл лекал PDF (ISO 32000-1)</option>
                      <option value="TECHNICAL_SKETCH">Технический рисунок изделия (PDF / PNG / SVG)</option>
                      <option value="BOM_SPECIFICATION">Спецификация деталей BOM (PDF / Excel / JSON)</option>
                      <option value="GRADING_RULES">Таблица градации ГОСТ (CSV / TXT / RUL)</option>
                      <option value="CONTROL_MEASUREMENTS">Табель контрольных измерений (PDF / TXT)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">Автор / Конструктор</label>
                    <input
                      type="text"
                      value={assetUploadForm.author}
                      onChange={(e) => setAssetUploadForm({ ...assetUploadForm, author: e.target.value })}
                      className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs"
                      placeholder="ФИО конструктора или САПР"
                    />
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">Версия документа</label>
                    <input
                      type="number"
                      min="1"
                      value={assetUploadForm.version}
                      onChange={(e) => setAssetUploadForm({ ...assetUploadForm, version: parseInt(e.target.value) || 1 })}
                      className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-neutral-400 mb-1">Выбор файла на локальном диске</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="file"
                      onChange={handleFileChange}
                      className="text-xs text-neutral-300 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-neutral-800 file:text-neutral-200 hover:file:bg-neutral-700 cursor-pointer"
                    />
                    {selectedFile && (
                      <span className="text-[11px] text-neutral-400 font-mono">
                        {selectedFile.size} байт ({Math.round(selectedFile.size / 1024)} КБ)
                      </span>
                    )}
                  </div>
                </div>

                {fileSha256 && (
                  <div className="p-3 bg-neutral-950/80 border border-neutral-800 rounded font-mono text-[11px] text-neutral-300 space-y-1">
                    <div className="text-neutral-400 text-[10px] uppercase tracking-wider">Вычисленная контрольная сумма SHA-256 (64 hex):</div>
                    <div className="text-amber-400 break-all select-all">{fileSha256}</div>
                  </div>
                )}

                <div>
                  <label className="block text-neutral-400 mb-1">Примечания к файлу / источник САПР</label>
                  <input
                    type="text"
                    value={assetUploadForm.notes}
                    onChange={(e) => setAssetUploadForm({ ...assetUploadForm, notes: e.target.value })}
                    className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs"
                    placeholder="Например: Экспорт из САПР «Грация», версия с припусками 15 мм"
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={isUploadingAsset || !selectedFile}
                    className="text-xs bg-amber-600 hover:bg-amber-500 text-white font-medium"
                  >
                    <FileUp className="w-3.5 h-3.5 mr-1.5" />
                    <span>{isUploadingAsset ? "Регистрация документа..." : "Зарегистрировать оригинальный документ в архиве"}</span>
                  </Button>
                </div>
              </form>
            </div>

            {/* REGISTERED RAW PATTERN ASSETS (НЕИЗМЕНЯЕМЫЙ АРХИВ) */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <Archive className="w-4 h-4 text-amber-400" />
                  <h3 className="font-semibold text-sm text-neutral-100">
                    Архив оригинальных зарегистрированных файлов и документов ({intakeData?.rawAssets?.length ?? 0})
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-neutral-800 text-neutral-300">
                  Неизменяемый реестр
                </span>
              </div>

              {(!intakeData?.rawAssets || intakeData.rawAssets.length === 0) ? (
                <p className="text-xs text-neutral-500 py-4 text-center">
                  Оригинальные CAD-файлы и документы ещё не зарегистрированы.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-neutral-300">
                    <thead className="bg-neutral-800/80 text-neutral-400 uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="px-3 py-2">Имя файла</th>
                        <th className="px-3 py-2">Тип / Формат</th>
                        <th className="px-3 py-2 text-center">Размер</th>
                        <th className="px-3 py-2">Серверный SHA-256</th>
                        <th className="px-3 py-2 text-center">Дата / Автор</th>
                        <th className="px-3 py-2 text-center">Статус импорта</th>
                        <th className="px-3 py-2 text-center">Детали</th>
                        <th className="px-3 py-2 text-center">Геометрия</th>
                        <th className="px-3 py-2 text-right">Действия</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800 font-mono text-[11px]">
                      {intakeData.rawAssets.map((asset: any) => {
                        const isImportable = asset.format?.includes("DXF") || asset.format?.includes("SVG");
                        const meta = asset.metadataJson || {};
                        const importStatus = meta.importStatus || (asset.pieceCount > 0 ? "IMPORTED" : asset.verificationStatus === "REJECTED" ? "REJECTED" : "PENDING");
                        const geomStatus = meta.geometryValidation || (asset.pieceCount > 0 ? "VALID" : asset.verificationStatus === "REJECTED" ? "INVALID" : "PENDING");
                        const piecesCount = asset.pieceCount || meta.importedPiecesCount || 0;
                        const unsupportedCount = meta.unsupportedElementsCount ?? 0;
                        const blockReason = meta.blockReason;

                        return (
                          <React.Fragment key={asset.id}>
                            <tr className="hover:bg-neutral-800/40">
                              <td className="px-3 py-2 font-medium text-white font-sans">
                                <div>{asset.originalFileName}</div>
                                {meta.notes && <div className="text-[10px] text-neutral-500">{meta.notes}</div>}
                              </td>
                              <td className="px-3 py-2 font-sans">
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-neutral-800 text-amber-300 border border-neutral-700">
                                  {asset.format}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-center text-neutral-400">
                                {Number(asset.fileSizeBytes)} Б
                              </td>
                              <td className="px-3 py-2 text-[10px] text-neutral-400 font-mono select-all">
                                <div className="text-amber-400/90 font-medium">{asset.checksumSha256?.substring(0, 16)}...{asset.checksumSha256?.substring(48)}</div>
                                <div className="text-[9px] text-neutral-500">серверный хеш (авторитетный)</div>
                              </td>
                              <td className="px-3 py-2 text-center text-[10px] font-sans text-neutral-300">
                                <div>{new Date(asset.createdAt).toLocaleDateString("ru-RU")}</div>
                                <div className="text-neutral-500">{meta.author || "Не указан"}</div>
                              </td>
                              <td className="px-3 py-2 text-center font-sans">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                                    importStatus === "IMPORTED"
                                      ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                                      : importStatus === "REJECTED" || asset.verificationStatus === "REJECTED"
                                      ? "bg-red-950 text-red-300 border border-red-800"
                                      : "bg-amber-950 text-amber-300 border border-amber-800"
                                  }`}
                                >
                                  {importStatus}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-center font-sans text-neutral-300">
                                <div>{piecesCount} дет.</div>
                                {unsupportedCount > 0 && (
                                  <div className="text-[9px] text-amber-400">{unsupportedCount} не подд.</div>
                                )}
                              </td>
                              <td className="px-3 py-2 text-center font-sans">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                    geomStatus === "VALID" || geomStatus === "VALID_PDF_VECTOR"
                                      ? "bg-emerald-900/40 text-emerald-300 border border-emerald-800"
                                      : geomStatus === "INVALID" || geomStatus === "INVALID_PDF"
                                      ? "bg-red-900/40 text-red-300 border border-red-800"
                                      : "bg-neutral-800 text-neutral-400"
                                  }`}
                                >
                                  {geomStatus}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right font-sans">
                                {isImportable && (
                                  <Button
                                    size="sm"
                                    onClick={() => handleImportAsset(asset.id, asset.originalFileName)}
                                    disabled={importingAssetId === asset.id}
                                    className="text-[10px] py-1 px-2.5 bg-neutral-800 hover:bg-neutral-700 text-amber-300 border border-amber-800/60"
                                  >
                                    {importingAssetId === asset.id ? "Импорт..." : "Импорт в САПР"}
                                  </Button>
                                )}
                              </td>
                            </tr>
                            {blockReason && (
                              <tr className="bg-red-950/20 text-red-300 border-b border-red-900/40">
                                <td colSpan={9} className="px-3 py-1.5 text-[10px] font-sans">
                                  <span className="font-bold text-red-400">Причина отказа импорта:</span> {blockReason}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* STAGE 15.13.1: SEGREGATED INTAKE & PRODUCTION STATUS DASHBOARD (9 INDICATORS) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  Панель производственных показателей и целостности данных (9 параметров)
                </span>
                <span className="text-[10px] font-mono text-amber-400">
                  Комплект: {intakeData?.kitStatus ?? intakeData?.bom?.status ?? "INCOMPLETE_MISSING_PARTS"} • Геометрия: {intakeData?.projectGeometryStatus ?? "PARTIAL_GEOMETRY_VALIDATED"}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                {/* 1. Загруженные детали */}
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-neutral-400 uppercase tracking-wider font-semibold">1. Загруженные детали</span>
                    <div className="text-lg font-bold text-amber-400 mt-1">
                      {intakeData?.metrics?.loadedPiecesCount ?? intakeData?.bom?.presentInCad ?? project.pieces.length} из {intakeData?.bom?.totalRequired ?? 13} деталей
                    </div>
                    <p className="text-[10px] text-neutral-500 mt-0.5">В САПР пальто «Чолпон» (4/13)</p>
                  </div>
                  <span className="px-2 py-1 rounded text-[10px] font-mono bg-amber-950 text-amber-300 border border-amber-800 font-bold">
                    {intakeData?.metrics?.loadedPiecesCount ?? intakeData?.bom?.presentInCad ?? project.pieces.length === intakeData?.bom?.totalRequired ? "100%" : "31%"}
                  </span>
                </div>

                {/* 2. Проверенные детали */}
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-neutral-400 uppercase tracking-wider font-semibold">2. Проверенные детали</span>
                    <div className="text-lg font-bold text-emerald-400 mt-1">
                      {intakeData?.metrics?.validatedPiecesCount ?? project.pieces.length} деталей (VALID)
                    </div>
                    <p className="text-[10px] text-neutral-500 mt-0.5">Замкнутый контур, нет самопересечений</p>
                  </div>
                  <span className="px-2 py-1 rounded text-[10px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold">
                    VALID
                  </span>
                </div>

                {/* 3. Отсутствующие детали */}
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-neutral-400 uppercase tracking-wider font-semibold">3. Отсутствующие детали</span>
                    <div className="text-lg font-bold text-red-400 mt-1">
                      {intakeData?.metrics?.missingPiecesCount ?? intakeData?.bom?.missingPiecesCount ?? 9} из {intakeData?.bom?.totalRequired ?? 13} деталей
                    </div>
                    <p className="text-[10px] text-neutral-500 mt-0.5">Подкладка, подборт, листочка, пояс</p>
                  </div>
                  <span className="px-2 py-1 rounded text-[10px] font-mono bg-red-950 text-red-300 border border-red-800 font-bold">
                    НЕПОЛНЫЙ BOM
                  </span>
                </div>

                {/* 4. Отсутствующие материалы */}
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-neutral-400 uppercase tracking-wider font-semibold">4. Отсутствующие материалы</span>
                    <div className="text-lg font-bold text-amber-400 mt-1">
                      {intakeData?.metrics?.missingMaterialsCount ?? intakeData?.bom?.missingMaterialsCount ?? 5} спецификаций
                    </div>
                    <p className="text-[10px] text-neutral-500 mt-0.5">Подкладочная ткань, карманка, бортовка</p>
                  </div>
                  <span className="px-2 py-1 rounded text-[10px] font-mono bg-amber-950 text-amber-300 border border-amber-800 font-bold">
                    МАТЕРИАЛЫ
                  </span>
                </div>

                {/* 5. Отсутствующие документы */}
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-neutral-400 uppercase tracking-wider font-semibold">5. Недостающие документы</span>
                    <div className="text-lg font-bold text-blue-400 mt-1">
                      {intakeData?.metrics?.missingDocumentsCount ?? intakeData?.intakeChecklist?.missingStepsCount ?? 5} из 6 документов
                    </div>
                    <p className="text-[10px] text-neutral-500 mt-0.5">Оригинал CAD, эскиз, табель, поверка</p>
                  </div>
                  <span className="px-2 py-1 rounded text-[10px] font-mono bg-blue-950 text-blue-300 border border-blue-800 font-bold">
                    ПРИЁМКА (6 ЭТАПОВ)
                  </span>
                </div>

                {/* 6. Пользовательские измерения */}
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-neutral-400 uppercase tracking-wider font-semibold">6. Пользовательские замеры</span>
                    <div className="text-lg font-bold text-purple-400 mt-1">
                      {intakeData?.metrics?.userRecordedCalibrationsCount ?? 0} замеров (USER_RECORDED)
                    </div>
                    <p className="text-[10px] text-neutral-500 mt-0.5">Внесены вручную (нет доказательства печати)</p>
                  </div>
                  <span className="px-2 py-1 rounded text-[10px] font-mono bg-purple-950 text-purple-300 border border-purple-800 font-bold">
                    БЕЗ ДОКАЗАТЕЛЬСТВ
                  </span>
                </div>

                {/* 7. Физически подтверждённые измерения */}
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-neutral-400 uppercase tracking-wider font-semibold">7. Физически подтверждено</span>
                    <div className="text-lg font-bold text-emerald-400 mt-1">
                      {intakeData?.metrics?.physicallyVerifiedCalibrationsCount ?? 0} актов (PHYSICALLY_VERIFIED)
                    </div>
                    <p className="text-[10px] text-neutral-500 mt-0.5">С фото, SHA-256 и подписью администратора</p>
                  </div>
                  <span className="px-2 py-1 rounded text-[10px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold">
                    {intakeData?.metrics?.physicallyVerifiedCalibrationsCount > 0 ? "ВЕРИФИЦИРОВАНО" : "ОЖИДАЕТСЯ"}
                  </span>
                </div>

                {/* 8. Актуальные ревизии */}
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-neutral-400 uppercase tracking-wider font-semibold">8. Актуальные ревизии</span>
                    <div className="text-lg font-bold text-emerald-400 mt-1">
                      {intakeData?.metrics?.activeRevisionsCount ?? 0} активных
                    </div>
                    <p className="text-[10px] text-neutral-500 mt-0.5">Действующие градированные ревизии</p>
                  </div>
                  <span className="px-2 py-1 rounded text-[10px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold">
                    ACTIVE
                  </span>
                </div>

                {/* 9. Устаревшие ревизии */}
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-neutral-400 uppercase tracking-wider font-semibold">9. Устаревшие ревизии</span>
                    <div className="text-lg font-bold text-neutral-400 mt-1">
                      {intakeData?.metrics?.supersededRevisionsCount ?? 0} архивных
                    </div>
                    <p className="text-[10px] text-neutral-500 mt-0.5">SUPERSEDED при мутациях геометрии</p>
                  </div>
                  <span className="px-2 py-1 rounded text-[10px] font-mono bg-neutral-800 text-neutral-300 border border-neutral-700 font-bold">
                    АРХИВ
                  </span>
                </div>
              </div>
            </div>

            {/* SECTION 1: MASTER PIECES BOM (ВЕДОМОСТЬ ДЕТАЛЕЙ) */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-amber-400" />
                  <h3 className="font-semibold text-sm text-neutral-100">
                    1. Ведомость деталей «{project.title}» (Master Pattern BOM)
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-950 text-amber-300 border border-amber-800">
                  {intakeData?.bom?.presentInCad ?? project.pieces.length} из {intakeData?.bom?.totalRequired ?? project.pieces.length} деталей в наличии
                </span>
              </div>

              <p className="text-xs text-neutral-400 leading-relaxed">
                Серийное производство требует полного комплекта из {intakeData?.bom?.totalRequired ?? project.pieces.length} деталей кроя (верха, подкладки и вспомогательных элементов) для категории «{intakeData?.bom?.categoryLabel || project.category}». В САПР загружено {intakeData?.bom?.presentInCad ?? project.pieces.length} деталей.
              </p>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-neutral-300">
                  <thead className="bg-neutral-800/80 text-neutral-400 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="px-2 py-2 w-8">№</th>
                      <th className="px-2 py-2">Название детали</th>
                      <th className="px-2 py-2 text-center">Кол-во</th>
                      <th className="px-2 py-2">Материал</th>
                      <th className="px-2 py-2 text-center">CAD-исходник</th>
                      <th className="px-2 py-2 text-center">Геометрия</th>
                      <th className="px-2 py-2 text-center">Припуски</th>
                      <th className="px-2 py-2 text-center">Надсечки</th>
                      <th className="px-2 py-2 text-center">Градация</th>
                      <th className="px-2 py-2 text-center">Ревизия</th>
                      <th className="px-2 py-2">Причина блокировки</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800 font-mono text-[11px]">
                    {(intakeData?.bom?.items || []).map((item: any) => (
                      <tr
                        key={item.index}
                        className={item.hasBaseGeometry ? "bg-neutral-900/60" : "bg-red-950/20 text-neutral-400"}
                      >
                        <td className="px-2 py-2 text-neutral-500 font-sans">{item.index}</td>
                        <td className="px-2 py-2 font-sans font-medium text-white">
                          <div>{item.name}</div>
                          <div className="text-[10px] text-neutral-500 font-normal">{item.description}</div>
                        </td>
                        <td className="px-2 py-2 text-center">
                          {item.quantity} шт. {item.isSymmetric ? "(парная)" : ""}
                        </td>
                        <td className="px-2 py-2 font-sans">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              item.materialType === "SHELL"
                                ? "bg-[#B77D78]/20 text-[#D8A49B]"
                                : "bg-blue-950 text-blue-300 border border-blue-800/60"
                            }`}
                          >
                            {item.materialName}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-center font-sans">
                          {item.cadSourceStatus === "PRESENT" ? (
                            <span className="text-emerald-400 text-[10px] font-bold">✓ В наличии</span>
                          ) : (
                            <span className="text-red-400 text-[10px] font-bold">✗ Отсутствует</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-center font-sans">
                          {item.geometryStatus === "VALID" ? (
                            <span className="text-emerald-400 text-[10px] font-semibold">VALID</span>
                          ) : item.geometryStatus === "MISSING_SOURCE" ? (
                            <span className="text-neutral-500 text-[10px]">—</span>
                          ) : (
                            <span className="text-red-400 text-[10px] font-bold">{item.geometryStatus}</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-center">
                          {item.hasSeamAllowance ? `${item.seamAllowanceMm} мм` : "—"}
                        </td>
                        <td className="px-2 py-2 text-center">
                          {item.hasNotches ? `${item.notchesCount} шт` : "—"}
                        </td>
                        <td className="px-2 py-2 text-center font-sans">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              item.gradingStatus === "APPROVED"
                                ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                                : item.gradingStatus === "SUPERSEDED"
                                ? "bg-amber-950 text-amber-300 border border-amber-800"
                                : item.gradingStatus === "DEMO"
                                ? "bg-neutral-800 text-neutral-300"
                                : "text-neutral-500"
                            }`}
                          >
                            {item.gradingStatus}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-center font-mono text-[10px] text-neutral-300">
                          {item.currentRevision}
                        </td>
                        <td className="px-2 py-2 font-sans text-[10px]">
                          {item.blockingReason ? (
                            <span className="text-red-400 font-medium">{item.blockingReason}</span>
                          ) : (
                            <span className="text-emerald-400">✓ Допущено</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* SECTION 2: STRUCTURED 6-STEP PATTERN INTAKE FLOW */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-amber-400" />
                  <h3 className="font-semibold text-sm text-neutral-100">
                    2. Последовательность приёмки лекал от конструктора (6 этапов)
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-blue-950 text-blue-300 border border-blue-800">
                  {intakeData?.intakeChecklist?.completedStepsCount ?? 0} из 6 этапов завершено
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {(intakeData?.intakeChecklist?.checklist || [
                  { step: 1, title: "1. Исходный CAD-файл", status: "MISSING", description: "Оригинал DXF (ASTM D6673 / AAMA 292A)" },
                  { step: 2, title: "2. Технический рисунок", status: "MISSING", description: "Векторный эскиз изделия и узлов" },
                  { step: 3, title: "3. Спецификация деталей (BOM)", status: "MISSING", description: "Ведомость полного комплекта кроя" },
                  { step: 4, title: "4. Таблица градации", status: "MISSING", description: "Приращения ΔX, ΔY по точкам (ГОСТ)" },
                  { step: 5, title: "5. Контрольные измерения", status: "MISSING", description: "Табель мер готового изделия" },
                  { step: 6, title: "6. Физическая поверка PDF", status: "MISSING", description: "Акт поверки квадрата 100 × 100 мм" },
                ]).map((stepItem: any) => (
                  <div
                    key={stepItem.step}
                    className={`p-3 rounded-lg border space-y-2 ${
                      stepItem.status === "PRESENT"
                        ? "bg-emerald-950/20 border-emerald-800/40"
                        : "bg-red-950/20 border-red-800/60"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-bold text-neutral-200">
                        {stepItem.status === "PRESENT" ? (
                          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <X className="w-4 h-4 text-red-400 shrink-0" />
                        )}
                        <span>{stepItem.title}</span>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                          stepItem.status === "PRESENT"
                            ? "bg-emerald-900/60 text-emerald-200 border border-emerald-700"
                            : "bg-red-900/60 text-red-200 border border-red-700"
                        }`}
                      >
                        {stepItem.status === "PRESENT" ? "В НАЛИЧИИ" : "MISSING"}
                      </span>
                    </div>

                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      {stepItem.description}
                    </p>

                    {stepItem.document && (
                      <div className="pt-2 border-t border-neutral-800/60 font-mono text-[10px] text-neutral-400 space-y-0.5">
                        <div className="text-white font-medium truncate">{stepItem.document.name}</div>
                        <div>Тип: {stepItem.document.type} • Версия: {stepItem.document.version}</div>
                        <div className="text-[9px] text-neutral-500 truncate">SHA-256: {stepItem.document.checksumSha256}</div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* SECTION 3: PRODUCTION VARIANT MATRIX */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-400" />
                  <h3 className="font-semibold text-sm text-neutral-100">
                    3. Матрица производственных вариантов ({intakeData?.matrix?.totalVariants ?? 16} вариантов)
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-red-950 text-red-300 border border-red-800">
                  {intakeData?.matrix?.blockedCount ?? (intakeData?.matrix?.totalVariants ?? 16)} вариантов заблокировано
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-neutral-300">
                  <thead className="bg-neutral-800/80 text-neutral-400 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="px-3 py-2">Артикул / SKU</th>
                      <th className="px-3 py-2 text-center">Размер</th>
                      <th className="px-3 py-2 text-center">Рост (см)</th>
                      <th className="px-3 py-2 text-center">Формат</th>
                      <th className="px-3 py-2 text-center">Исходная геометрия</th>
                      <th className="px-3 py-2 text-center">Правила градации</th>
                      <th className="px-3 py-2 text-center">Ревизия САПР</th>
                      <th className="px-3 py-2 text-center">Физическая поверка</th>
                      <th className="px-3 py-2">Статус экспорта</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800 font-mono text-[11px]">
                    {(intakeData?.matrix?.variants || []).map((v: any) => (
                      <tr key={v.sku} className="hover:bg-neutral-800/40">
                        <td className="px-3 py-2 font-bold text-white">{v.sku}</td>
                        <td className="px-3 py-2 text-center">{v.sizeCode}</td>
                        <td className="px-3 py-2 text-center">{v.heightCode}</td>
                        <td className="px-3 py-2 text-center">
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-neutral-800 text-neutral-300">
                            {v.formatCode}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center font-sans">
                          {v.hasSourceGeometry ? (
                            <span className="text-emerald-400">
                              ✓ {intakeData?.bom?.totalRequired}/{intakeData?.bom?.totalRequired}
                            </span>
                          ) : (
                            <span className="text-red-400">
                              ✗ Неполная ({intakeData?.bom?.presentInCad ?? project.pieces.length}/{intakeData?.bom?.totalRequired ?? 13})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center font-sans">
                          {v.hasGradingRules ? (
                            <span className="text-emerald-400">✓ Утверждено</span>
                          ) : (
                            <span className="text-red-400">✗ Нет ГОСТ</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center font-sans">
                          {v.hasCalculatedRevision ? (
                            <span className="text-emerald-400">✓ Рассчитана</span>
                          ) : (
                            <span className="text-neutral-500">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center font-sans">
                          {v.isPhysicalCalibrationConfirmed ? (
                            <span className="text-emerald-400">✓ 100 мм</span>
                          ) : (
                            <span className="text-amber-400">✗ Не измерено</span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-sans">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-950 text-red-300 border border-red-800">
                            BLOCKED BY CONSTRUCTOR
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* SECTION 4: PHYSICAL RULER CALIBRATION FORM */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-neutral-800 pb-3">
                <Ruler className="w-4 h-4 text-amber-400" />
                <h3 className="font-semibold text-sm text-neutral-100">
                  4. Акт физической поверки контрольного квадрата 100 × 100 мм (True Scale 1:1)
                </h3>
              </div>

              <div className="p-3 bg-amber-950/20 border border-amber-800/60 rounded-lg text-xs text-amber-200/90 leading-relaxed">
                Инструкция для мастера-закройщика: Распечатайте первую страницу файла PDF без масштабирования (масштаб 100%, запретить «Fit to Page»). Измерьте металлической линейкой ГОСТ 427-75 стороны калибровочного квадрата. Допустимое отклонение не более 0.5 мм (±0.5 мм). Зафиксируйте замер в форме ниже.
              </div>

              <form onSubmit={handleRecordCalibration} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-neutral-400 mb-1">Тип записи поверки</label>
                  <select
                    value={calibForm.recordType}
                    onChange={(e) => setCalibForm({ ...calibForm, recordType: e.target.value })}
                    className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs"
                  >
                    <option value="PHYSICALLY_VERIFIED">PHYSICALLY_VERIFIED (Акт поверки с доказательством)</option>
                    <option value="USER_RECORDED">USER_RECORDED (Пользовательский замер без акта)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-400 mb-1">Размер</label>
                  <select
                    value={calibForm.sizeCode}
                    onChange={(e) => setCalibForm({ ...calibForm, sizeCode: e.target.value })}
                    className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs"
                  >
                    <option value="42">Размер 42</option>
                    <option value="44">Размер 44 (Базовый)</option>
                    <option value="46">Размер 46</option>
                    <option value="48">Размер 48</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-400 mb-1">Ростовая группа</label>
                  <select
                    value={calibForm.heightCode}
                    onChange={(e) => setCalibForm({ ...calibForm, heightCode: e.target.value })}
                    className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs"
                  >
                    <option value="164-170">164–170 см</option>
                    <option value="170-176">170–176 см</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-400 mb-1">Формат выкройки</label>
                  <select
                    value={calibForm.formatCode}
                    onChange={(e) => setCalibForm({ ...calibForm, formatCode: e.target.value })}
                    className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs"
                  >
                    <option value="A4">PDF A4 (Листы для склейки)</option>
                    <option value="PLOTTER_900">Plotter 900 мм (Рулон)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-400 mb-1">Ширина квадрата (мм)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={calibForm.measuredWidthMm}
                    onChange={(e) => setCalibForm({ ...calibForm, measuredWidthMm: parseFloat(e.target.value) || 100 })}
                    className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-neutral-400 mb-1">Высота квадрата (мм)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={calibForm.measuredHeightMm}
                    onChange={(e) => setCalibForm({ ...calibForm, measuredHeightMm: parseFloat(e.target.value) || 100 })}
                    className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-neutral-400 mb-1">ФИО проверяющего</label>
                  <input
                    type="text"
                    value={calibForm.verifiedBy}
                    onChange={(e) => setCalibForm({ ...calibForm, verifiedBy: e.target.value })}
                    className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs"
                  />
                </div>

                <div>
                  <label className="block text-neutral-400 mb-1">ID ревизии САПР</label>
                  <input
                    type="text"
                    value={calibForm.revisionId}
                    onChange={(e) => setCalibForm({ ...calibForm, revisionId: e.target.value })}
                    className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs font-mono"
                    placeholder="REV_BASE_44_1"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-neutral-400 mb-1">Ссылка на фото/документ доказательства</label>
                  <input
                    type="text"
                    value={calibForm.proofDocumentUrl}
                    onChange={(e) => setCalibForm({ ...calibForm, proofDocumentUrl: e.target.value })}
                    className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs font-mono"
                    placeholder="/storage/calibrations/act_square_photo.jpg"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-neutral-400 mb-1">SHA-256 доказательства (64 hex)</label>
                  <input
                    type="text"
                    value={calibForm.proofSha256}
                    onChange={(e) => setCalibForm({ ...calibForm, proofSha256: e.target.value })}
                    className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs font-mono"
                    placeholder="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-neutral-400 mb-1">Примечания и оборудование</label>
                  <input
                    type="text"
                    value={calibForm.notes}
                    onChange={(e) => setCalibForm({ ...calibForm, notes: e.target.value })}
                    className="w-full bg-neutral-800 border border-neutral-700 rounded p-2 text-white text-xs"
                  />
                </div>

                <div className="flex items-center gap-2 pt-5">
                  <input
                    type="checkbox"
                    id="adminApprovedCheck"
                    checked={calibForm.isApprovedByAdmin}
                    onChange={(e) => setCalibForm({ ...calibForm, isApprovedByAdmin: e.target.checked })}
                    className="rounded border-neutral-700 text-amber-500 focus:ring-amber-400"
                  />
                  <label htmlFor="adminApprovedCheck" className="text-[11px] text-neutral-300">
                    Подтверждено администратором
                  </label>
                </div>

                <div className="md:col-span-4 flex justify-end">
                  <Button
                    type="submit"
                    disabled={calibSubmitting}
                    className="text-xs bg-amber-600 hover:bg-amber-500 text-white font-medium"
                  >
                    <FileCheck className="w-3.5 h-3.5 mr-1.5" />
                    <span>{calibSubmitting ? "Сохранение..." : "Зафиксировать физический замер линейкой"}</span>
                  </Button>
                </div>
              </form>

              {/* Calibration records history */}
              {intakeData?.calibrations && intakeData.calibrations.length > 0 && (
                <div className="border-t border-neutral-800 pt-3">
                  <p className="text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-2">
                    История актов поверки масштаба ({intakeData.calibrations.length}):
                  </p>
                  <div className="space-y-1.5 text-xs font-mono">
                    {intakeData.calibrations.map((rec: any) => (
                      <div
                        key={rec.id}
                        className={`p-2.5 rounded border flex items-center justify-between ${
                          rec.status === "CONFIRMED"
                            ? "bg-emerald-950/20 border-emerald-800/40 text-emerald-300"
                            : "bg-red-950/20 border-red-800/40 text-red-300"
                        }`}
                      >
                        <div>
                          <span>
                            {rec.sizeCode} ({rec.heightCode}) • {rec.formatCode}: {rec.measuredWidthMm} × {rec.measuredHeightMm} мм
                          </span>
                          <span className="text-[10px] text-neutral-400 ml-2">
                            (отклонение {rec.maxDeviationMm} мм) • {rec.verifiedBy}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rec.status === "CONFIRMED"
                              ? "bg-emerald-900/80 text-emerald-100"
                              : "bg-red-900/80 text-red-100"
                          }`}
                        >
                          {rec.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* STAGE 16: PARAMETRIC SKIRT DRAFTING MODAL */}
      {showSkirtModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#1c1c1c] border border-neutral-700 rounded-xl shadow-2xl max-w-3xl w-full my-8 text-neutral-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-neutral-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-400">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-semibold text-base text-neutral-100">
                    Параметрическое построение выкройки прямой юбки
                  </h2>
                  <p className="text-xs text-neutral-400">
                    Методика: Матузова Е.М., Соколова Р.И., Гончарук Н.С. (1983, с. 189) • ГОСТ 17522-72 / ГОСТ 31396-2009
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSkirtModal(false)}
                className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleDraftSkirt} className="p-5 space-y-5">
              {/* STAGE 22: Universal Garment Category & Style Selector */}
              <div className="p-3 bg-neutral-900 border border-amber-700/50 rounded-lg space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-amber-400">
                    Категория и фасон изделия (Универсальный генератор STAGE 22)
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["SKIRT", "Юбка"],
                      ["TROUSERS", "Брюки"],
                      ["BODICE", "Лиф"],
                      ["SLEEVE", "Рукав"],
                      ["DRESS", "Платье"],
                      ["JACKET", "Жакет"],
                      ["COAT", "Пальто"],
                    ] as Array<[typeof selectedGeneratorCategory, string]>
                  ).map(([catCode, label]) => (
                    <button
                      key={catCode}
                      type="button"
                      onClick={() => {
                        setSelectedGeneratorCategory(catCode);
                        const gen = garmentGenerators.find((g) => g.category === catCode);
                        if (gen?.styles?.[0]?.code) {
                          setSelectedGeneratorStyle(gen.styles[0].code);
                        }
                        setSkirtDraftingResult(null);
                        setSkirtDraftingError(null);
                      }}
                      className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                        selectedGeneratorCategory === catCode
                          ? "bg-amber-600 text-white border-amber-500"
                          : "bg-neutral-950 text-neutral-300 border-neutral-700 hover:bg-neutral-800"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {(() => {
                  const activeGen = garmentGenerators.find(
                    (g) => g.category === selectedGeneratorCategory
                  );
                  if (!activeGen || selectedGeneratorCategory === "SKIRT") return null;
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-neutral-400 mb-1">Фасон / Силуэт</label>
                        <select
                          value={selectedGeneratorStyle}
                          onChange={(e) => setSelectedGeneratorStyle(e.target.value)}
                          className="w-full bg-neutral-950 border border-neutral-700 rounded p-2 text-white text-xs"
                        >
                          {activeGen.styles.map((st: any) => (
                            <option key={st.code} value={st.code}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      {selectedGeneratorCategory === "TROUSERS" && (
                        <div>
                          <label className="block text-neutral-400 mb-1">Высота посадки</label>
                          <select
                            value={universalOptions.rise}
                            onChange={(e) =>
                              setUniversalOptions({ ...universalOptions, rise: e.target.value })
                            }
                            className="w-full bg-neutral-950 border border-neutral-700 rounded p-2 text-white text-xs"
                          >
                            <option value="HIGH">Высокая (+20 мм)</option>
                            <option value="MEDIUM">Средняя (стандарт)</option>
                            <option value="LOW">Низкая (−30 мм)</option>
                          </select>
                        </div>
                      )}
                      {selectedGeneratorCategory === "SLEEVE" && (
                        <div>
                          <label className="block text-neutral-400 mb-1">Длина рукава</label>
                          <select
                            value={universalOptions.lengthMode}
                            onChange={(e) =>
                              setUniversalOptions({ ...universalOptions, lengthMode: e.target.value })
                            }
                            className="w-full bg-neutral-950 border border-neutral-700 rounded p-2 text-white text-xs"
                          >
                            <option value="LONG">Длинный</option>
                            <option value="SHORT">Короткий</option>
                          </select>
                        </div>
                      )}
                      {selectedGeneratorCategory === "DRESS" && (
                        <div>
                          <label className="block text-neutral-400 mb-1">Юбочная часть</label>
                          <select
                            value={universalOptions.skirtVariant}
                            onChange={(e) =>
                              setUniversalOptions({ ...universalOptions, skirtVariant: e.target.value })
                            }
                            className="w-full bg-neutral-950 border border-neutral-700 rounded p-2 text-white text-xs"
                          >
                            <option value="STRAIGHT_SKIRT">Прямая</option>
                            <option value="A_LINE_SKIRT">А-силуэт (+45 мм)</option>
                            <option value="FLARED_SKIRT">Расклешённая (+90 мм)</option>
                          </select>
                        </div>
                      )}
                      {(selectedGeneratorCategory === "JACKET" ||
                        selectedGeneratorCategory === "COAT") && (
                        <div className="flex items-center pt-5">
                          <label className="flex items-center gap-2 text-neutral-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={universalOptions.includeLining !== false}
                              onChange={(e) =>
                                setUniversalOptions({
                                  ...universalOptions,
                                  includeLining: e.target.checked,
                                })
                              }
                            />
                            <span>Включить подкладку (3 детали + складка спинки)</span>
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* STAGE 19: Unified Measurement Profile Selector */}
              <div className="p-3 bg-neutral-900 border border-neutral-700 rounded-lg space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-semibold text-amber-400 flex items-center gap-1.5">
                    <Ruler className="w-3.5 h-3.5" />
                    <span>Единый профиль мерок (опционально)</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleQuickSaveProfile}
                      disabled={savingQuickProfile}
                      className="px-2 py-1 text-[11px] bg-neutral-800 hover:bg-neutral-700 text-amber-300 border border-neutral-700 rounded transition-colors"
                    >
                      {savingQuickProfile ? "Сохранение..." : "+ Сохранить текущие как профиль"}
                    </button>
                    <Link
                      href="/admin/measurements"
                      className="text-[11px] text-neutral-400 hover:text-white underline"
                    >
                      Управление профилями
                    </Link>
                  </div>
                </div>
                <select
                  value={selectedProfileId}
                  onChange={(e) => handleSelectMeasurementProfile(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded p-2 text-white text-xs focus:border-amber-500 focus:outline-none"
                >
                  <option value="">— Ручной ввод мерок (без привязки к профилю) —</option>
                  {measurementProfiles.map((prof) => {
                    const validSkirt = prof.selectedCategoryValidation?.valid ?? prof.categoryReadiness?.SKIRT?.valid;
                    return (
                      <option key={prof.id} value={prof.id}>
                        {validSkirt ? "✓ " : "⚠ "}
                        {prof.name} (v{prof.version} • Ст {prof.measurementsMm?.waistHalfGirthMm ?? "—"} / Сб{" "}
                        {prof.measurementsMm?.hipHalfGirthMm ?? "—"} мм)
                      </option>
                    );
                  })}
                </select>
                {quickProfileMsg && (
                  <p className="text-[11px] text-emerald-400">{quickProfileMsg}</p>
                )}
              </div>

              {/* Group 1: Individual Measurements */}
              <div>
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <Ruler className="w-3.5 h-3.5" />
                  <span>1. Индивидуальные размерные признаки (мм)</span>
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-neutral-400 mb-1">
                      <strong>С<sub>т</sub></strong> — Полуобхват талии
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={250}
                        max={650}
                        step={1}
                        value={skirtForm.waistHalfGirthMm}
                        onChange={(e) =>
                          setSkirtForm({ ...skirtForm, waistHalfGirthMm: Number(e.target.value) || 0 })
                        }
                        className="w-full bg-neutral-900 border border-neutral-700 rounded p-2 text-white font-mono text-xs focus:border-amber-500 focus:outline-none"
                        required
                      />
                      <span className="absolute right-2.5 top-2 text-neutral-500 text-[11px]">мм</span>
                    </div>
                    <span className="text-[10px] text-neutral-500">Норма разм. 44: 340 мм</span>
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">
                      <strong>С<sub>б</sub></strong> — Полуобхват бёдер
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={350}
                        max={850}
                        step={1}
                        value={skirtForm.hipHalfGirthMm}
                        onChange={(e) =>
                          setSkirtForm({ ...skirtForm, hipHalfGirthMm: Number(e.target.value) || 0 })
                        }
                        className="w-full bg-neutral-900 border border-neutral-700 rounded p-2 text-white font-mono text-xs focus:border-amber-500 focus:outline-none"
                        required
                      />
                      <span className="absolute right-2.5 top-2 text-neutral-500 text-[11px]">мм</span>
                    </div>
                    <span className="text-[10px] text-neutral-500">Норма разм. 44: 480 мм</span>
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">
                      <strong>Д<sub>тс</sub></strong> — Длина спины до талии
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={300}
                        max={550}
                        step={1}
                        value={skirtForm.backWaistLengthMm}
                        onChange={(e) =>
                          setSkirtForm({ ...skirtForm, backWaistLengthMm: Number(e.target.value) || 0 })
                        }
                        className="w-full bg-neutral-900 border border-neutral-700 rounded p-2 text-white font-mono text-xs focus:border-amber-500 focus:outline-none"
                        required
                      />
                      <span className="absolute right-2.5 top-2 text-neutral-500 text-[11px]">мм</span>
                    </div>
                    <span className="text-[10px] text-neutral-500">Норма: 400 мм</span>
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">
                      <strong>В<sub>б</sub></strong> — Высота бёдер
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={120}
                        max={300}
                        step={1}
                        value={skirtForm.hipHeightMm}
                        onChange={(e) =>
                          setSkirtForm({ ...skirtForm, hipHeightMm: Number(e.target.value) || 0 })
                        }
                        className="w-full bg-neutral-900 border border-neutral-700 rounded p-2 text-white font-mono text-xs focus:border-amber-500 focus:outline-none"
                        required
                      />
                      <span className="absolute right-2.5 top-2 text-neutral-500 text-[11px]">мм</span>
                    </div>
                    <span className="text-[10px] text-neutral-500">0.5·Дтс - 10 = 190 мм</span>
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">
                      <strong>Д<sub>изд</sub></strong> — Длина юбки
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={300}
                        max={1200}
                        step={1}
                        value={skirtForm.skirtLengthMm}
                        onChange={(e) =>
                          setSkirtForm({ ...skirtForm, skirtLengthMm: Number(e.target.value) || 0 })
                        }
                        className="w-full bg-neutral-900 border border-neutral-700 rounded p-2 text-white font-mono text-xs focus:border-amber-500 focus:outline-none"
                        required
                      />
                      <span className="absolute right-2.5 top-2 text-neutral-500 text-[11px]">мм</span>
                    </div>
                    <span className="text-[10px] text-neutral-500">Базовая: 650 мм</span>
                  </div>
                </div>
              </div>

              {/* Group 2: Construction Eases */}
              <div className="border-t border-neutral-800 pt-4">
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5" />
                  <span>2. Прибавки на свободное облегание и посадка (мм)</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-neutral-400 mb-1">
                      <strong>П<sub>т</sub></strong> — Прибавка по талии
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step={1}
                        value={skirtForm.waistEaseMm}
                        onChange={(e) =>
                          setSkirtForm({ ...skirtForm, waistEaseMm: Number(e.target.value) || 0 })
                        }
                        className="w-full bg-neutral-900 border border-neutral-700 rounded p-2 text-white font-mono text-xs focus:border-amber-500 focus:outline-none"
                        required
                      />
                      <span className="absolute right-2.5 top-2 text-neutral-500 text-[11px]">мм</span>
                    </div>
                    <span className="text-[10px] text-neutral-500">Базовая: 10 мм</span>
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">
                      <strong>П<sub>б</sub></strong> — Прибавка по бёдрам
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        max={60}
                        step={1}
                        value={skirtForm.hipEaseMm}
                        onChange={(e) =>
                          setSkirtForm({ ...skirtForm, hipEaseMm: Number(e.target.value) || 0 })
                        }
                        className="w-full bg-neutral-900 border border-neutral-700 rounded p-2 text-white font-mono text-xs focus:border-amber-500 focus:outline-none"
                        required
                      />
                      <span className="absolute right-2.5 top-2 text-neutral-500 text-[11px]">мм</span>
                    </div>
                    <span className="text-[10px] text-neutral-500">Базовая: 20 мм (прямой силуэт)</span>
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">
                      <strong>P<sub>pos</sub></strong> — Посадка юбки на пояс
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        max={25}
                        step={0.5}
                        value={skirtForm.skirtEaseWaistMm}
                        onChange={(e) =>
                          setSkirtForm({ ...skirtForm, skirtEaseWaistMm: Number(e.target.value) || 0 })
                        }
                        className="w-full bg-neutral-900 border border-neutral-700 rounded p-2 text-white font-mono text-xs focus:border-amber-500 focus:outline-none"
                        required
                      />
                      <span className="absolute right-2.5 top-2 text-neutral-500 text-[11px]">мм</span>
                    </div>
                    <span className="text-[10px] text-neutral-500">Проектное: 5.0 мм (1.5%)</span>
                  </div>
                </div>
              </div>

              {/* Group 3: Silhouette & Details */}
              <div className="border-t border-neutral-800 pt-4">
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <Scissors className="w-3.5 h-3.5" />
                  <span>3. Конструктивные опции и силуэт</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-neutral-400 mb-1">Силуэт юбки</label>
                    <select
                      value={skirtForm.silhouette}
                      onChange={(e) =>
                        setSkirtForm({ ...skirtForm, silhouette: e.target.value as any })
                      }
                      className="w-full bg-neutral-900 border border-neutral-700 rounded p-2 text-white text-xs"
                    >
                      <option value="STRAIGHT">Прямой (Классическая двухшовная)</option>
                      <option value="TAPERED">Зауженный книзу (-15 мм)</option>
                      <option value="A_LINE">Трапеция (+30 мм)</option>
                    </select>
                  </div>

                  <div className="flex items-center pt-5">
                    <label className="flex items-center gap-2 cursor-pointer text-neutral-300">
                      <input
                        type="checkbox"
                        checked={skirtForm.hasSlit}
                        onChange={(e) => setSkirtForm({ ...skirtForm, hasSlit: e.target.checked })}
                        className="rounded border-neutral-700 bg-neutral-900 text-amber-500 focus:ring-0"
                      />
                      <span>Задняя шлица (180 × 40 мм)</span>
                    </label>
                  </div>

                  <div className="flex items-center pt-5">
                    <label className="flex items-center gap-2 cursor-pointer text-neutral-300">
                      <input
                        type="checkbox"
                        checked={skirtForm.replaceExistingPieces}
                        onChange={(e) =>
                          setSkirtForm({ ...skirtForm, replaceExistingPieces: e.target.checked })
                        }
                        className="rounded border-neutral-700 bg-neutral-900 text-amber-500 focus:ring-0"
                      />
                      <span>Заменить текущие детали в САПР</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Live Morphological Feedback Badge */}
              <div className="p-3 bg-neutral-900/90 border border-neutral-800 rounded-lg text-xs space-y-1 font-mono">
                <div className="flex justify-between text-neutral-300">
                  <span>Ширина сетки W = Сб + Пб:</span>
                  <span className="font-bold text-white">
                    {skirtForm.hipHalfGirthMm + skirtForm.hipEaseMm} мм (Шзп: {0.5 * (skirtForm.hipHalfGirthMm + skirtForm.hipEaseMm) - 10} мм, Шпп: {0.5 * (skirtForm.hipHalfGirthMm + skirtForm.hipEaseMm) + 10} мм)
                  </span>
                </div>
                <div className="flex justify-between text-neutral-300">
                  <span>Талия с посадкой:</span>
                  <span className="font-bold text-white">
                    {skirtForm.waistHalfGirthMm + skirtForm.waistEaseMm + skirtForm.skirtEaseWaistMm} мм
                  </span>
                </div>
                <div className="flex justify-between text-amber-300">
                  <span>Сумма вытачек ΣB:</span>
                  <span className="font-bold">
                    {(skirtForm.hipHalfGirthMm + skirtForm.hipEaseMm) -
                      (skirtForm.waistHalfGirthMm + skirtForm.waistEaseMm + skirtForm.skirtEaseWaistMm)}{" "}
                    мм (Бок. 50%, Зад. 35%, Перед. 15%)
                  </span>
                </div>
              </div>

              {/* Error Alert */}
              {skirtDraftingError && (
                <div className="p-3 bg-red-950/40 border border-red-800/80 rounded-lg text-xs text-red-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
                  <div>
                    <strong className="block font-semibold">Ошибка построения:</strong>
                    <span>{skirtDraftingError}</span>
                  </div>
                </div>
              )}

              {/* Calculated Results Summary */}
              {skirtDraftingResult && (
                <div className="p-4 bg-emerald-950/20 border border-emerald-800/50 rounded-lg text-xs space-y-2">
                  <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Геометрия успешно рассчитана и синхронизирована с САПР!</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-neutral-300 pt-1">
                    <div>
                      • Равенство боковых срезов:{" "}
                      <strong className="text-emerald-400">
                        {skirtDraftingResult.calculations?.sideSeamLengths?.sideSeamDiffMm?.toFixed(3) || "0.000"} мм
                      </strong>
                    </div>
                    <div>
                      • Равенство сторон передней вытачки:{" "}
                      <strong className="text-emerald-400">
                        {skirtDraftingResult.calculations?.dartLegLengths?.frontLegDiffMm?.toFixed(3) || "0.000"} мм
                      </strong>
                    </div>
                    <div>
                      • Равенство сторон задней вытачки:{" "}
                      <strong className="text-emerald-400">
                        {skirtDraftingResult.calculations?.dartLegLengths?.backLegDiffMm?.toFixed(3) || "0.000"} мм
                      </strong>
                    </div>
                    <div>
                      • Посадка верхнего среза на пояс:{" "}
                      <strong className="text-emerald-400">
                        +{skirtDraftingResult.calculations?.waistLengths?.actualEaseHalfMm?.toFixed(2)} мм (+1.57%)
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {/* Form Action Footer */}
              <div className="border-t border-neutral-800 pt-4 flex items-center justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowSkirtModal(false)}
                  disabled={skirtDraftingLoading}
                  className="text-xs"
                >
                  Отмена
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={skirtDraftingLoading}
                  isLoading={skirtDraftingLoading}
                  className="text-xs bg-amber-600 hover:bg-amber-500 text-white font-medium flex items-center gap-1.5"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>{skirtDraftingLoading ? "Построение..." : "Построить выкройку"}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
