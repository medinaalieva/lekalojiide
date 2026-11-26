"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  MousePointer,
  Minus,
  ArrowRight,
  Ruler,
  Type,
  MessageSquare,
  Square,
  Undo2,
  Redo2,
  Save,
  Download,
  Eye,
  EyeOff,
  Trash2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ChevronUp,
  ChevronDown,
  History,
  Check,
  AlertCircle,
  X,
  Layers,
  Send,
  HelpCircle,
} from "lucide-react";

export type ToolType =
  | "select"
  | "line"
  | "arrow"
  | "dimension"
  | "text"
  | "callout"
  | "rect";

export interface AnnotationItem {
  id: string;
  type: ToolType;
  // Normalized coordinates (0.0 to 1.0 relative to natural image dimensions)
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  text?: string;
  strokeColor: string;
  strokeWidth: number; // 1, 2, 3
  strokeDash?: string; // 'solid' | 'dashed'
  fillColor?: string;
  fontSize?: number;
  visible: boolean;
  name: string;
}

export interface DrawingVersionItem {
  id: string;
  version: number;
  createdAt: string;
  annotationsJson?: any;
}

interface CadStudioEditorProps {
  drawing: {
    id: string;
    productId: string;
    title: string;
    imageUrl: string;
    viewType: string;
    version?: number;
    status?: string;
    annotationsJson?: any;
  };
  onClose: () => void;
  onSaved?: (updatedDrawing: any) => void;
}

const COLOR_PALETTE = [
  { name: "Антрацит", value: "#262626" },
  { name: "Терракот", value: "#B77D78" },
  { name: "Синий САПР", value: "#2563EB" },
  { name: "Красный акцент", value: "#DC2626" },
  { name: "Изумрудный", value: "#059669" },
];

export default function CadStudioEditor({
  drawing,
  onClose,
  onSaved,
}: CadStudioEditorProps) {
  // Natural image dimensions
  const [naturalWidth, setNaturalWidth] = useState(1200);
  const [naturalHeight, setNaturalHeight] = useState(800);
  const [imageLoaded, setImageLoaded] = useState(false);

  // Active Tool & Styling state
  const [activeTool, setActiveTool] = useState<ToolType>("select");
  const [selectedColor, setSelectedColor] = useState("#262626");
  const [selectedWidth, setSelectedWidth] = useState(2);
  const [selectedDash, setSelectedDash] = useState<"solid" | "dashed">("solid");
  const [selectedFontSize, setSelectedFontSize] = useState(14);

  // Selection & Items
  const [items, setItems] = useState<AnnotationItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // History stack for Undo / Redo
  const [history, setHistory] = useState<AnnotationItem[][]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // Canvas Viewport & Zoom
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0 });

  // In-progress drawing interaction
  const [drawingState, setDrawingState] = useState<{
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
    isDrawing: boolean;
  } | null>(null);

  // Dragging selected item
  const [draggingItem, setDraggingItem] = useState<{
    id: string;
    startMouseX: number;
    startMouseY: number;
    origX1: number;
    origY1: number;
    origX2: number;
    origY2: number;
  } | null>(null);

  // Sync / Save statuses
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [currentVersion, setCurrentVersion] = useState(drawing.version || 1);
  const [currentStatus, setCurrentStatus] = useState(drawing.status || "DRAFT");

  // Version history modal
  const [showVersionsModal, setShowVersionsModal] = useState(false);
  const [versionsList, setVersionsList] = useState<DrawingVersionItem[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);

  // Side panels
  const [sidebarTab, setSidebarTab] = useState<"layers" | "properties">("layers");

  // Refs
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Storage key with strict isolation by user, product, and drawing
  const getDraftStorageKey = useCallback(() => {
    let userIdentifier = "admin";
    try {
      const stored = localStorage.getItem("user");
      if (stored) {
        const u = JSON.parse(stored);
        userIdentifier = u.id || u.sub || u.email || "admin";
      }
    } catch {}
    return `lekalojiide_cad_draft_u_${userIdentifier}_p_${drawing.productId || "default"}_d_${drawing.id}`;
  }, [drawing.id, drawing.productId]);

  // 1. Initial Load: Parse existing annotationsJson or restore from localStorage
  useEffect(() => {
    let initialItems: AnnotationItem[] = [];

    // First try localStorage autosave draft (isolated key, fallback to legacy)
    const isolatedKey = getDraftStorageKey();
    const legacyKey = `lekalojiide_cad_draft_${drawing.id}`;
    const localDraft = localStorage.getItem(isolatedKey) || localStorage.getItem(legacyKey);

    if (localDraft) {
      try {
        const parsed = JSON.parse(localDraft);
        if (Array.isArray(parsed) && parsed.length > 0) {
          initialItems = parsed;
          setSaveStatus("Восстановлен локальный черновик");
        }
      } catch (e) {
        console.warn("Failed to parse local draft", e);
      }
    }

    // If no local draft, use server annotationsJson
    if (initialItems.length === 0 && drawing.annotationsJson) {
      try {
        const serverData = typeof drawing.annotationsJson === "string"
          ? JSON.parse(drawing.annotationsJson)
          : drawing.annotationsJson;

        if (Array.isArray(serverData)) {
          initialItems = serverData;
        } else if (serverData.items && Array.isArray(serverData.items)) {
          initialItems = serverData.items;
        }
      } catch (e) {
        console.warn("Failed to parse server annotations", e);
      }
    }

    setItems(initialItems);
    setHistory([initialItems]);
    setHistoryIndex(0);
  }, [drawing.id, drawing.productId, drawing.annotationsJson, getDraftStorageKey]);

  // Load natural image dimensions
  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth && img.naturalHeight) {
      setNaturalWidth(img.naturalWidth);
      setNaturalHeight(img.naturalHeight);
      setImageLoaded(true);
    }
  };

  // Push new history snapshot
  const commitItems = useCallback(
    (newItems: AnnotationItem[]) => {
      setItems(newItems);
      // Autosave to isolated localStorage
      try {
        localStorage.setItem(getDraftStorageKey(), JSON.stringify(newItems));
      } catch (err) {
        console.warn("Failed to autosave", err);
      }

      setHistory((prev) => {
        const updated = prev.slice(0, historyIndex + 1);
        return [...updated, newItems];
      });
      setHistoryIndex((prev) => prev + 1);
    },
    [getDraftStorageKey, historyIndex]
  );

  // Undo
  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      const targetIndex = historyIndex - 1;
      const targetState = history[targetIndex];
      setItems(targetState);
      setHistoryIndex(targetIndex);
      setSelectedId(null);
    }
  }, [history, historyIndex]);

  // Redo
  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const targetIndex = historyIndex + 1;
      const targetState = history[targetIndex];
      setItems(targetState);
      setHistoryIndex(targetIndex);
    }
  }, [history, historyIndex]);

  // Keyboard Shortcuts: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Delete/Backspace, Esc
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") {
        return;
      }

      const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
      const isCmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      if (isCmdOrCtrl && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedId) {
          e.preventDefault();
          commitItems(items.filter((it) => it.id !== selectedId));
          setSelectedId(null);
        }
      } else if (e.key === "Escape") {
        setSelectedId(null);
        setActiveTool("select");
        setDrawingState(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedId, items, handleUndo, handleRedo, commitItems]);

  // Convert client mouse event to normalized coordinates [0.0..1.0]
  const getNormalizedCoords = (e: React.MouseEvent) => {
    if (!svgRef.current) return { x: 0, y: 0 };
    const rect = svgRef.current.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;

    const nx = Math.max(0, Math.min(1, clientX / rect.width));
    const ny = Math.max(0, Math.min(1, clientY / rect.height));

    return { x: nx, y: ny };
  };

  // Mouse Handlers for SVG Canvas
  const handleMouseDown = (e: React.MouseEvent) => {
    // If Space is pressed or middle mouse button, start panning
    if (e.button === 1 || e.altKey) {
      setIsPanning(true);
      panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
      return;
    }

    if (e.button !== 0) return; // Only primary button

    const { x, y } = getNormalizedCoords(e);

    if (activeTool === "select") {
      // Check if clicked directly on an item (handled in item onClick)
      // If clicked on empty background, deselect
      if ((e.target as HTMLElement).tagName === "svg" || (e.target as HTMLElement).id === "cad-bg-canvas") {
        setSelectedId(null);
      }
      return;
    }

    // Start drawing new element
    setDrawingState({
      startX: x,
      startY: y,
      currentX: x,
      currentY: y,
      isDrawing: true,
    });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPanning) {
      setPan({
        x: e.clientX - panStartRef.current.x,
        y: e.clientY - panStartRef.current.y,
      });
      return;
    }

    if (draggingItem) {
      const { x, y } = getNormalizedCoords(e);
      const dx = x - draggingItem.startMouseX;
      const dy = y - draggingItem.startMouseY;

      setItems((prev) =>
        prev.map((it) => {
          if (it.id === draggingItem.id) {
            return {
              ...it,
              x1: Math.max(0, Math.min(1, draggingItem.origX1 + dx)),
              y1: Math.max(0, Math.min(1, draggingItem.origY1 + dy)),
              x2: Math.max(0, Math.min(1, draggingItem.origX2 + dx)),
              y2: Math.max(0, Math.min(1, draggingItem.origY2 + dy)),
            };
          }
          return it;
        })
      );
      return;
    }

    if (!drawingState || !drawingState.isDrawing) return;

    const { x, y } = getNormalizedCoords(e);
    setDrawingState((prev) => (prev ? { ...prev, currentX: x, currentY: y } : null));
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (isPanning) {
      setIsPanning(false);
      return;
    }

    if (draggingItem) {
      commitItems(items);
      setDraggingItem(null);
      return;
    }

    if (!drawingState || !drawingState.isDrawing) return;

    const { startX, startY, currentX, currentY } = drawingState;
    setDrawingState(null);

    // Minimum distance check to prevent accidental zero-length elements
    const dist = Math.hypot(currentX - startX, currentY - startY);
    if (dist < 0.005 && activeTool !== "text") return;

    let defaultName = "Элемент";
    let defaultText: string | undefined = undefined;

    switch (activeTool) {
      case "line":
        defaultName = `Шов / Линия ${items.length + 1}`;
        break;
      case "arrow":
        defaultName = `Указатель ${items.length + 1}`;
        break;
      case "dimension":
        defaultName = `Размер ${items.length + 1}`;
        // Calculate approximate physical dimension label in cm (defaulting or prompting)
        defaultText = `${Math.round(dist * 100)} см`;
        break;
      case "text":
        defaultName = `Подпись ${items.length + 1}`;
        defaultText = "Маркировка / узел";
        break;
      case "callout":
        defaultName = `Выноска ${items.length + 1}`;
        defaultText = `Узел ${items.length + 1}: обработка шва`;
        break;
      case "rect":
        defaultName = `Область ${items.length + 1}`;
        break;
    }

    const newItem: AnnotationItem = {
      id: "ann_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6),
      type: activeTool,
      x1: startX,
      y1: startY,
      x2: activeTool === "text" ? startX + 0.15 : currentX,
      y2: activeTool === "text" ? startY + 0.04 : currentY,
      text: defaultText,
      strokeColor: selectedColor,
      strokeWidth: selectedWidth,
      strokeDash: selectedDash,
      fontSize: selectedFontSize,
      visible: true,
      name: defaultName,
    };

    const nextItems = [...items, newItem];
    commitItems(nextItems);
    setSelectedId(newItem.id);
    setActiveTool("select");
  };

  // Start dragging a selected item
  const startDragItem = (e: React.MouseEvent, item: AnnotationItem) => {
    if (activeTool !== "select") return;
    e.stopPropagation();
    setSelectedId(item.id);

    const { x, y } = getNormalizedCoords(e);
    setDraggingItem({
      id: item.id,
      startMouseX: x,
      startMouseY: y,
      origX1: item.x1,
      origY1: item.y1,
      origX2: item.x2,
      origY2: item.y2,
    });
  };

  // Selected item object
  const selectedItem = items.find((it) => it.id === selectedId) || null;

  // Update property of selected item
  const updateSelectedItem = (updates: Partial<AnnotationItem>) => {
    if (!selectedId) return;
    const updated = items.map((it) =>
      it.id === selectedId ? { ...it, ...updates } : it
    );
    commitItems(updated);
  };

  // Layer order management
  const moveLayer = (id: string, direction: "up" | "down") => {
    const idx = items.findIndex((it) => it.id === id);
    if (idx === -1) return;
    if (direction === "up" && idx < items.length - 1) {
      const copy = [...items];
      const temp = copy[idx];
      copy[idx] = copy[idx + 1];
      copy[idx + 1] = temp;
      commitItems(copy);
    } else if (direction === "down" && idx > 0) {
      const copy = [...items];
      const temp = copy[idx];
      copy[idx] = copy[idx - 1];
      copy[idx - 1] = temp;
      commitItems(copy);
    }
  };

  const toggleLayerVisibility = (id: string) => {
    const updated = items.map((it) =>
      it.id === id ? { ...it, visible: !it.visible } : it
    );
    commitItems(updated);
  };

  const deleteLayer = (id: string) => {
    const updated = items.filter((it) => it.id !== id);
    commitItems(updated);
    if (selectedId === id) setSelectedId(null);
  };

  // Save Draft to Backend
  const handleSaveDraft = async () => {
    setIsSaving(true);
    setSaveStatus("Сохранение на сервер...");
    try {
      const token = localStorage.getItem("token") || "";
      const res = await fetch(
        `/api/v1/admin/storage/technical-drawings/${drawing.id}/annotations`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            annotationsJson: {
              items,
              naturalWidth,
              naturalHeight,
              updatedAt: new Date().toISOString(),
            },
            status: "DRAFT",
          }),
        }
      );

      const json = await res.json();
      if (res.ok && json.success) {
        setSaveStatus("Черновик сохранен на сервере");
        setCurrentVersion(json.data.version || currentVersion + 1);
        setCurrentStatus("DRAFT");
        if (onSaved) onSaved(json.data);
      } else {
        setSaveStatus("Ошибка сохранения: " + (json.error?.message || "Сервер вернул ошибку"));
      }
    } catch (err: any) {
      setSaveStatus("Ошибка сети: " + err.message);
    } finally {
      setIsSaving(false);
      setTimeout(() => setSaveStatus(null), 4000);
    }
  };

  // Publish Annotations to Storefront
  const handlePublish = async () => {
    if (!window.confirm("Опубликовать текущие аннотации в витрину для покупателей?")) {
      return;
    }

    setIsPublishing(true);
    setSaveStatus("Публикация аннотаций...");
    try {
      const token = localStorage.getItem("token") || "";

      // 1. First save annotations
      await fetch(
        `/api/v1/admin/storage/technical-drawings/${drawing.id}/annotations`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            annotationsJson: {
              items,
              naturalWidth,
              naturalHeight,
              updatedAt: new Date().toISOString(),
            },
            status: "PUBLISHED",
          }),
        }
      );

      // 2. Call publish endpoint
      const pubRes = await fetch(
        `/api/v1/admin/storage/technical-drawings/${drawing.id}/publish`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({}),
        }
      );

      const json = await pubRes.json();
      if (pubRes.ok && json.success) {
        setSaveStatus("Опубликовано в витрине!");
        setCurrentStatus("PUBLISHED");
        if (onSaved) onSaved(json.data);
      } else {
        setSaveStatus("Ошибка публикации: " + (json.error?.message || "Ошибка"));
      }
    } catch (err: any) {
      setSaveStatus("Ошибка публикации: " + err.message);
    } finally {
      setIsPublishing(false);
      setTimeout(() => setSaveStatus(null), 4000);
    }
  };

  // Open Version History Modal
  const handleOpenVersions = async () => {
    setShowVersionsModal(true);
    setLoadingVersions(true);
    try {
      const token = localStorage.getItem("token") || "";
      const res = await fetch(
        `/api/v1/admin/storage/technical-drawings/${drawing.id}/versions`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      const json = await res.json();
      if (res.ok && json.success) {
        setVersionsList(json.data || []);
      }
    } catch (err) {
      console.warn("Failed to load versions", err);
    } finally {
      setLoadingVersions(false);
    }
  };

  // Restore Specific Version
  const handleRestoreVersion = async (ver: number) => {
    if (!window.confirm(`Восстановить чертеж из ревизии #${ver}?`)) return;

    try {
      const token = localStorage.getItem("token") || "";
      const res = await fetch(
        `/api/v1/admin/storage/technical-drawings/${drawing.id}/restore-version/${ver}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      const json = await res.json();
      if (res.ok && json.success) {
        setShowVersionsModal(false);
        const restoredData = json.data.annotationsJson;
        const restoredItems = Array.isArray(restoredData)
          ? restoredData
          : restoredData?.items || [];
        setItems(restoredItems);
        commitItems(restoredItems);
        setCurrentVersion(json.data.version);
        setSaveStatus(`Восстановлено из версии #${ver}`);
      }
    } catch (err: any) {
      alert("Ошибка при восстановлении: " + err.message);
    }
  };

  // Export Flattened PNG via Offscreen Canvas
  const handleExportPNG = () => {
    const canvas = document.createElement("canvas");
    canvas.width = naturalWidth;
    canvas.height = naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      // 1. Draw base drawing image
      ctx.drawImage(img, 0, 0, naturalWidth, naturalHeight);

      // 2. Render annotations
      items.forEach((item) => {
        if (!item.visible) return;

        const x1 = item.x1 * naturalWidth;
        const y1 = item.y1 * naturalHeight;
        const x2 = item.x2 * naturalWidth;
        const y2 = item.y2 * naturalHeight;

        ctx.save();
        ctx.strokeStyle = item.strokeColor;
        ctx.fillStyle = item.strokeColor;
        ctx.lineWidth = item.strokeWidth * (naturalWidth / 800); // Scale with resolution
        if (item.strokeDash === "dashed") {
          ctx.setLineDash([8, 6]);
        }

        switch (item.type) {
          case "line":
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            break;

          case "arrow": {
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            // Arrow head
            const angle = Math.atan2(y2 - y1, x2 - x1);
            const headlen = 16 * (naturalWidth / 800);
            ctx.beginPath();
            ctx.moveTo(x2, y2);
            ctx.lineTo(
              x2 - headlen * Math.cos(angle - Math.PI / 6),
              y2 - headlen * Math.sin(angle - Math.PI / 6)
            );
            ctx.lineTo(
              x2 - headlen * Math.cos(angle + Math.PI / 6),
              y2 - headlen * Math.sin(angle + Math.PI / 6)
            );
            ctx.closePath();
            ctx.fill();
            break;
          }

          case "dimension": {
            // Draw dimension line
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            // Double arrow ticks
            const angle = Math.atan2(y2 - y1, x2 - x1);
            const tickLen = 10 * (naturalWidth / 800);

            // Tick at start
            ctx.beginPath();
            ctx.moveTo(
              x1 - tickLen * Math.sin(angle),
              y1 + tickLen * Math.cos(angle)
            );
            ctx.lineTo(
              x1 + tickLen * Math.sin(angle),
              y1 - tickLen * Math.cos(angle)
            );
            ctx.stroke();

            // Tick at end
            ctx.beginPath();
            ctx.moveTo(
              x2 - tickLen * Math.sin(angle),
              y2 + tickLen * Math.cos(angle)
            );
            ctx.lineTo(
              x2 + tickLen * Math.sin(angle),
              y2 - tickLen * Math.cos(angle)
            );
            ctx.stroke();

            // Measurement text label
            if (item.text) {
              const midX = (x1 + x2) / 2;
              const midY = (y1 + y2) / 2;
              const fontSize = (item.fontSize || 14) * (naturalWidth / 800);
              ctx.font = `600 ${fontSize}px sans-serif`;
              const textMetrics = ctx.measureText(item.text);

              // Background chip for readability
              ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
              ctx.fillRect(
                midX - textMetrics.width / 2 - 6,
                midY - fontSize / 2 - 4,
                textMetrics.width + 12,
                fontSize + 8
              );

              ctx.fillStyle = item.strokeColor;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(item.text, midX, midY);
            }
            break;
          }

          case "callout": {
            // Elbow line from (x1, y1) to (x2, y2)
            const elbowX = (x1 + x2) / 2;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(elbowX, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            // Target circle point at (x1, y1)
            ctx.beginPath();
            ctx.arc(x1, y1, 4 * (naturalWidth / 800), 0, Math.PI * 2);
            ctx.fill();

            // Callout note box
            if (item.text) {
              const fontSize = (item.fontSize || 13) * (naturalWidth / 800);
              ctx.font = `500 ${fontSize}px sans-serif`;
              const textMetrics = ctx.measureText(item.text);

              ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
              ctx.strokeStyle = item.strokeColor;
              ctx.lineWidth = 1.5;
              ctx.fillRect(
                x2,
                y2 - fontSize - 6,
                textMetrics.width + 16,
                fontSize + 12
              );
              ctx.strokeRect(
                x2,
                y2 - fontSize - 6,
                textMetrics.width + 16,
                fontSize + 12
              );

              ctx.fillStyle = item.strokeColor;
              ctx.textAlign = "left";
              ctx.textBaseline = "middle";
              ctx.fillText(item.text, x2 + 8, y2);
            }
            break;
          }

          case "text": {
            if (item.text) {
              const fontSize = (item.fontSize || 14) * (naturalWidth / 800);
              ctx.font = `600 ${fontSize}px sans-serif`;
              const textMetrics = ctx.measureText(item.text);

              ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
              ctx.fillRect(
                x1 - 4,
                y1 - fontSize - 2,
                textMetrics.width + 8,
                fontSize + 6
              );

              ctx.fillStyle = item.strokeColor;
              ctx.textAlign = "left";
              ctx.textBaseline = "alphabetic";
              ctx.fillText(item.text, x1, y1);
            }
            break;
          }

          case "rect": {
            ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
            break;
          }
        }

        ctx.restore();
      });

      // Download composite PNG
      const link = document.createElement("a");
      const safeTitle = (drawing.title || "cad-drawing").replace(/[^a-zA-Z0-9_-]/g, "_");
      link.download = `${safeTitle}-annotated.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    };

    img.src = drawing.imageUrl;
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#1A1A1A] text-neutral-100 overflow-hidden select-none font-sans">
      {/* Top Main Navigation Bar */}
      <header className="h-14 px-4 bg-[#262626] border-b border-neutral-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-neutral-400 hover:text-white hover:bg-neutral-700 transition-colors"
            title="Закрыть редактор"
          >
            <X className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-white truncate max-w-xs sm:max-w-md">
                {drawing.title}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                  currentStatus === "PUBLISHED"
                    ? "bg-emerald-950 text-emerald-300 border border-emerald-700"
                    : "bg-amber-950 text-amber-300 border border-amber-700"
                }`}
              >
                {currentStatus === "PUBLISHED" ? "Опубликовано" : "Черновик"}
              </span>
              <span className="text-[11px] font-mono text-neutral-400">
                v{currentVersion}
              </span>
            </div>
            <p className="text-[11px] text-neutral-400">
              Встроенная CAD-студия аннотаций • {naturalWidth} × {naturalHeight} px
            </p>
          </div>
        </div>

        {/* Status notification */}
        {saveStatus && (
          <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded bg-neutral-800 border border-neutral-700 text-xs text-amber-300">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{saveStatus}</span>
          </div>
        )}

        {/* Top Action Buttons */}
        <div className="flex items-center gap-2">
          {/* History Versions button */}
          <button
            type="button"
            onClick={handleOpenVersions}
            className="px-2.5 py-1.5 rounded text-xs bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white border border-neutral-700 flex items-center gap-1.5 transition-colors"
            title="История ревизий"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ревизии</span>
          </button>

          {/* Export PNG */}
          <button
            type="button"
            onClick={handleExportPNG}
            className="px-2.5 py-1.5 rounded text-xs bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white border border-neutral-700 flex items-center gap-1.5 transition-colors"
            title="Экспорт чертежа с аннотациями в PNG"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Экспорт PNG</span>
          </button>

          {/* Save Draft */}
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={isSaving}
            className="px-3 py-1.5 rounded text-xs bg-neutral-700 hover:bg-neutral-600 text-white font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? "Сохранение..." : "Сохранить"}</span>
          </button>

          {/* Publish */}
          <button
            type="button"
            onClick={handlePublish}
            disabled={isPublishing}
            className="px-3 py-1.5 rounded text-xs bg-[#B77D78] hover:bg-[#A36B66] text-white font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50 shadow-sm"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isPublishing ? "Публикация..." : "Опубликовать"}</span>
          </button>
        </div>
      </header>

      {/* Main Studio Body: Toolbar + Canvas + Sidebar */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Toolbar */}
        <div className="w-14 bg-[#212121] border-r border-neutral-800 flex flex-col items-center py-3 gap-2 shrink-0 z-10">
          {/* Select Tool */}
          <button
            type="button"
            onClick={() => setActiveTool("select")}
            className={`p-2.5 rounded-lg transition-colors ${
              activeTool === "select"
                ? "bg-[#B77D78] text-white shadow"
                : "text-neutral-400 hover:text-white hover:bg-neutral-800"
            }`}
            title="Выбор / Перемещение (Esc)"
          >
            <MousePointer className="w-4 h-4" />
          </button>

          <div className="w-8 h-px bg-neutral-800 my-1" />

          {/* Line Tool */}
          <button
            type="button"
            onClick={() => setActiveTool("line")}
            className={`p-2.5 rounded-lg transition-colors ${
              activeTool === "line"
                ? "bg-[#B77D78] text-white shadow"
                : "text-neutral-400 hover:text-white hover:bg-neutral-800"
            }`}
            title="Линия шва / Модельная линия"
          >
            <Minus className="w-4 h-4" />
          </button>

          {/* Arrow Tool */}
          <button
            type="button"
            onClick={() => setActiveTool("arrow")}
            className={`p-2.5 rounded-lg transition-colors ${
              activeTool === "arrow"
                ? "bg-[#B77D78] text-white shadow"
                : "text-neutral-400 hover:text-white hover:bg-neutral-800"
            }`}
            title="Указательная стрелка"
          >
            <ArrowRight className="w-4 h-4" />
          </button>

          {/* Dimension Line Tool */}
          <button
            type="button"
            onClick={() => setActiveTool("dimension")}
            className={`p-2.5 rounded-lg transition-colors ${
              activeTool === "dimension"
                ? "bg-[#B77D78] text-white shadow"
                : "text-neutral-400 hover:text-white hover:bg-neutral-800"
            }`}
            title="Размерная линия (длина шва, припуск, ширина)"
          >
            <Ruler className="w-4 h-4" />
          </button>

          {/* Text Tool */}
          <button
            type="button"
            onClick={() => setActiveTool("text")}
            className={`p-2.5 rounded-lg transition-colors ${
              activeTool === "text"
                ? "bg-[#B77D78] text-white shadow"
                : "text-neutral-400 hover:text-white hover:bg-neutral-800"
            }`}
            title="Текстовая подпись / Маркировка"
          >
            <Type className="w-4 h-4" />
          </button>

          {/* Callout Tool */}
          <button
            type="button"
            onClick={() => setActiveTool("callout")}
            className={`p-2.5 rounded-lg transition-colors ${
              activeTool === "callout"
                ? "bg-[#B77D78] text-white shadow"
                : "text-neutral-400 hover:text-white hover:bg-neutral-800"
            }`}
            title="Выноска к конструктивному узлу"
          >
            <MessageSquare className="w-4 h-4" />
          </button>

          {/* Rect Tool */}
          <button
            type="button"
            onClick={() => setActiveTool("rect")}
            className={`p-2.5 rounded-lg transition-colors ${
              activeTool === "rect"
                ? "bg-[#B77D78] text-white shadow"
                : "text-neutral-400 hover:text-white hover:bg-neutral-800"
            }`}
            title="Прямоугольная рамка / Выделение узла"
          >
            <Square className="w-4 h-4" />
          </button>

          <div className="w-8 h-px bg-neutral-800 my-1" />

          {/* Undo */}
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIndex <= 0}
            className="p-2.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 disabled:opacity-30 disabled:hover:bg-transparent"
            title="Отменить действие (Cmd+Z / Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          {/* Redo */}
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIndex >= history.length - 1}
            className="p-2.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 disabled:opacity-30 disabled:hover:bg-transparent"
            title="Повторить действие (Cmd+Shift+Z)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {/* Center Canvas Viewport */}
        <div
          ref={containerRef}
          className="flex-1 bg-[#141414] overflow-hidden relative flex items-center justify-center p-4"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          style={{ cursor: isPanning ? "grabbing" : activeTool === "select" ? "default" : "crosshair" }}
        >
          {/* Zoom / Pan Floating Control Strip */}
          <div className="absolute top-4 left-4 z-20 flex items-center gap-1 bg-[#262626]/90 backdrop-blur border border-neutral-700 p-1 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.3, z - 0.2))}
              className="p-1 rounded hover:bg-neutral-700 text-neutral-300 hover:text-white"
              title="Уменьшить"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="px-2 font-mono text-[11px] text-neutral-300">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3.0, z + 0.2))}
              className="p-1 rounded hover:bg-neutral-700 text-neutral-300 hover:text-white"
              title="Увеличить"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1.0);
                setPan({ x: 0, y: 0 });
              }}
              className="p-1 rounded hover:bg-neutral-700 text-neutral-300 hover:text-white"
              title="100% масштаб"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Canvas Wrapper scaling with zoom & pan */}
          <div
            className="relative transition-transform duration-75 origin-center shadow-2xl bg-white rounded-sm overflow-hidden"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              maxWidth: "90vw",
              maxHeight: "85vh",
            }}
          >
            {/* Background Image of Technical Drawing */}
            <img
              src={drawing.imageUrl}
              alt={drawing.title}
              onLoad={handleImageLoad}
              className="block max-h-[80vh] w-auto pointer-events-none select-none object-contain"
            />

            {/* SVG Vector Annotation Overlay */}
            {imageLoaded && (
              <svg
                ref={svgRef}
                viewBox={`0 0 ${naturalWidth} ${naturalHeight}`}
                className="absolute inset-0 w-full h-full"
                style={{ pointerEvents: "all" }}
              >
                <defs>
                  {/* Arrow markers for all palette colors */}
                  {COLOR_PALETTE.map((col) => (
                    <marker
                      key={`arrow-${col.value}`}
                      id={`arrow-${col.value.replace("#", "")}`}
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={col.value} />
                    </marker>
                  ))}
                  {/* General fallback marker */}
                  <marker
                    id="arrow-marker"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#262626" />
                  </marker>
                </defs>

                {/* Render Existing Annotations */}
                {items.map((item) => {
                  if (!item.visible) return null;

                  const x1 = item.x1 * naturalWidth;
                  const y1 = item.y1 * naturalHeight;
                  const x2 = item.x2 * naturalWidth;
                  const y2 = item.y2 * naturalHeight;
                  const isSelected = item.id === selectedId;

                  const strokeW = item.strokeWidth * (naturalWidth / 1000);
                  const isDashed = item.strokeDash === "dashed";
                  const markerId = `url(#arrow-${item.strokeColor.replace("#", "")})`;

                  return (
                    <g
                      key={item.id}
                      onClick={(e) => startDragItem(e, item)}
                      className="cursor-pointer group"
                    >
                      {/* Selection Glow / Highlight */}
                      {isSelected && (
                        <rect
                          x={Math.min(x1, x2) - 10}
                          y={Math.min(y1, y2) - 10}
                          width={Math.max(20, Math.abs(x2 - x1) + 20)}
                          height={Math.max(20, Math.abs(y2 - y1) + 20)}
                          fill="none"
                          stroke="#3B82F6"
                          strokeWidth="2"
                          strokeDasharray="4 4"
                          opacity="0.8"
                        />
                      )}

                      {/* Element by Type */}
                      {item.type === "line" && (
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={item.strokeColor}
                          strokeWidth={strokeW}
                          strokeDasharray={isDashed ? "8 6" : undefined}
                          strokeLinecap="round"
                        />
                      )}

                      {item.type === "arrow" && (
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={item.strokeColor}
                          strokeWidth={strokeW}
                          strokeDasharray={isDashed ? "8 6" : undefined}
                          strokeLinecap="round"
                          markerEnd={markerId}
                        />
                      )}

                      {item.type === "dimension" && (
                        <g>
                          {/* Dimension line */}
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke={item.strokeColor}
                            strokeWidth={strokeW}
                            strokeLinecap="square"
                          />
                          {/* Left / Right ticks */}
                          <circle cx={x1} cy={y1} r={strokeW * 1.5} fill={item.strokeColor} />
                          <circle cx={x2} cy={y2} r={strokeW * 1.5} fill={item.strokeColor} />
                          {/* Measurement badge */}
                          {item.text && (
                            <g transform={`translate(${(x1 + x2) / 2}, ${(y1 + y2) / 2})`}>
                              <rect
                                x="-35"
                                y="-12"
                                width="70"
                                height="24"
                                rx="4"
                                fill="#FFFFFF"
                                stroke={item.strokeColor}
                                strokeWidth="1"
                                filter="drop-shadow(0px 2px 4px rgba(0,0,0,0.1))"
                              />
                              <text
                                x="0"
                                y="4"
                                textAnchor="middle"
                                fontSize={Math.max(12, (item.fontSize || 13) * (naturalWidth / 1000))}
                                fontWeight="600"
                                fill={item.strokeColor}
                              >
                                {item.text}
                              </text>
                            </g>
                          )}
                        </g>
                      )}

                      {item.type === "callout" && (
                        <g>
                          {/* Elbow polyline */}
                          <polyline
                            points={`${x1},${y1} ${(x1 + x2) / 2},${y1} ${x2},${y2}`}
                            fill="none"
                            stroke={item.strokeColor}
                            strokeWidth={strokeW}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          {/* Target point needle */}
                          <circle cx={x1} cy={y1} r={strokeW * 2} fill={item.strokeColor} />
                          {/* Callout box */}
                          {item.text && (
                            <g transform={`translate(${x2}, ${y2})`}>
                              <rect
                                x="0"
                                y="-16"
                                width={item.text.length * 8 + 24}
                                height="32"
                                rx="4"
                                fill="#FFFFFF"
                                stroke={item.strokeColor}
                                strokeWidth="1.5"
                                filter="drop-shadow(0px 2px 4px rgba(0,0,0,0.15))"
                              />
                              <text
                                x="12"
                                y="5"
                                fontSize={Math.max(12, (item.fontSize || 13) * (naturalWidth / 1000))}
                                fontWeight="500"
                                fill={item.strokeColor}
                              >
                                {item.text}
                              </text>
                            </g>
                          )}
                        </g>
                      )}

                      {item.type === "text" && item.text && (
                        <g transform={`translate(${x1}, ${y1})`}>
                          <rect
                            x="-4"
                            y="-18"
                            width={item.text.length * 8 + 12}
                            height="24"
                            rx="3"
                            fill="rgba(255, 255, 255, 0.85)"
                          />
                          <text
                            x="2"
                            y="-2"
                            fontSize={Math.max(13, (item.fontSize || 14) * (naturalWidth / 1000))}
                            fontWeight="600"
                            fill={item.strokeColor}
                          >
                            {item.text}
                          </text>
                        </g>
                      )}

                      {item.type === "rect" && (
                        <rect
                          x={Math.min(x1, x2)}
                          y={Math.min(y1, y2)}
                          width={Math.abs(x2 - x1)}
                          height={Math.abs(y2 - y1)}
                          fill="rgba(183, 125, 120, 0.08)"
                          stroke={item.strokeColor}
                          strokeWidth={strokeW}
                          strokeDasharray={isDashed ? "6 6" : undefined}
                          rx="4"
                        />
                      )}
                    </g>
                  );
                })}

                {/* Render In-Progress Active Drawing Vector */}
                {drawingState && drawingState.isDrawing && (
                  <g opacity="0.8">
                    {(() => {
                      const sx = drawingState.startX * naturalWidth;
                      const sy = drawingState.startY * naturalHeight;
                      const cx = drawingState.currentX * naturalWidth;
                      const cy = drawingState.currentY * naturalHeight;
                      const sw = selectedWidth * (naturalWidth / 1000);
                      const isD = selectedDash === "dashed";

                      if (activeTool === "line") {
                        return (
                          <line
                            x1={sx}
                            y1={sy}
                            x2={cx}
                            y2={cy}
                            stroke={selectedColor}
                            strokeWidth={sw}
                            strokeDasharray={isD ? "8 6" : undefined}
                          />
                        );
                      }
                      if (activeTool === "arrow") {
                        return (
                          <line
                            x1={sx}
                            y1={sy}
                            x2={cx}
                            y2={cy}
                            stroke={selectedColor}
                            strokeWidth={sw}
                            strokeDasharray={isD ? "8 6" : undefined}
                            markerEnd={`url(#arrow-${selectedColor.replace("#", "")})`}
                          />
                        );
                      }
                      if (activeTool === "dimension") {
                        return (
                          <g>
                            <line x1={sx} y1={sy} x2={cx} y2={cy} stroke={selectedColor} strokeWidth={sw} />
                            <circle cx={sx} cy={sy} r={sw * 1.5} fill={selectedColor} />
                            <circle cx={cx} cy={cy} r={sw * 1.5} fill={selectedColor} />
                          </g>
                        );
                      }
                      if (activeTool === "callout") {
                        const elbow = (sx + cx) / 2;
                        return (
                          <g>
                            <polyline
                              points={`${sx},${sy} ${elbow},${sy} ${cx},${cy}`}
                              fill="none"
                              stroke={selectedColor}
                              strokeWidth={sw}
                            />
                            <circle cx={sx} cy={sy} r={sw * 2} fill={selectedColor} />
                          </g>
                        );
                      }
                      if (activeTool === "rect") {
                        return (
                          <rect
                            x={Math.min(sx, cx)}
                            y={Math.min(sy, cy)}
                            width={Math.abs(cx - sx)}
                            height={Math.abs(cy - sy)}
                            fill="rgba(183, 125, 120, 0.1)"
                            stroke={selectedColor}
                            strokeWidth={sw}
                            strokeDasharray={isD ? "6 6" : undefined}
                            rx="4"
                          />
                        );
                      }
                      return null;
                    })()}
                  </g>
                )}
              </svg>
            )}
          </div>
        </div>

        {/* Right Sidebar: Layers & Properties */}
        <div className="w-80 bg-[#212121] border-l border-neutral-800 flex flex-col shrink-0">
          {/* Sidebar Tabs */}
          <div className="flex border-b border-neutral-800 bg-[#262626]">
            <button
              type="button"
              onClick={() => setSidebarTab("layers")}
              className={`flex-1 py-3 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                sidebarTab === "layers"
                  ? "text-white border-b-2 border-[#B77D78] bg-[#212121]"
                  : "text-neutral-400 hover:text-neutral-200"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Слои ({items.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab("properties")}
              className={`flex-1 py-3 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                sidebarTab === "properties"
                  ? "text-white border-b-2 border-[#B77D78] bg-[#212121]"
                  : "text-neutral-400 hover:text-neutral-200"
              }`}
            >
              <span>Свойства</span>
            </button>
          </div>

          {/* Properties Tab Content */}
          {sidebarTab === "properties" && (
            <div className="p-4 space-y-5 overflow-y-auto flex-1">
              {/* Stroke Color */}
              <div>
                <label className="block text-xs font-medium text-neutral-400 mb-2">
                  Цвет обводки
                </label>
                <div className="flex items-center gap-2">
                  {COLOR_PALETTE.map((col) => (
                    <button
                      key={col.value}
                      type="button"
                      onClick={() => {
                        setSelectedColor(col.value);
                        if (selectedId) updateSelectedItem({ strokeColor: col.value });
                      }}
                      className={`w-7 h-7 rounded-full border-2 transition-transform ${
                        (selectedItem ? selectedItem.strokeColor === col.value : selectedColor === col.value)
                          ? "border-white scale-110 shadow"
                          : "border-transparent opacity-80 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: col.value }}
                      title={col.name}
                    />
                  ))}
                </div>
              </div>

              {/* Stroke Width */}
              <div>
                <label className="block text-xs font-medium text-neutral-400 mb-2">
                  Толщина линии
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        setSelectedWidth(w);
                        if (selectedId) updateSelectedItem({ strokeWidth: w });
                      }}
                      className={`py-1.5 text-xs rounded border transition-colors ${
                        (selectedItem ? selectedItem.strokeWidth === w : selectedWidth === w)
                          ? "bg-[#B77D78] text-white border-[#B77D78]"
                          : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-neutral-700"
                      }`}
                    >
                      {w} px
                    </button>
                  ))}
                </div>
              </div>

              {/* Line Style (Solid / Dashed) */}
              <div>
                <label className="block text-xs font-medium text-neutral-400 mb-2">
                  Стиль линии
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDash("solid");
                      if (selectedId) updateSelectedItem({ strokeDash: "solid" });
                    }}
                    className={`py-1.5 text-xs rounded border transition-colors ${
                      (selectedItem ? selectedItem.strokeDash !== "dashed" : selectedDash === "solid")
                        ? "bg-[#B77D78] text-white border-[#B77D78]"
                        : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-neutral-700"
                    }`}
                  >
                    Сплошная
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDash("dashed");
                      if (selectedId) updateSelectedItem({ strokeDash: "dashed" });
                    }}
                    className={`py-1.5 text-xs rounded border transition-colors ${
                      (selectedItem ? selectedItem.strokeDash === "dashed" : selectedDash === "dashed")
                        ? "bg-[#B77D78] text-white border-[#B77D78]"
                        : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-neutral-700"
                    }`}
                  >
                    Пунктирная
                  </button>
                </div>
              </div>

              {/* Element Text Content (for dimension, text, callout) */}
              {selectedItem && (
                <div className="pt-4 border-t border-neutral-800 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-neutral-400 mb-1">
                      Название слоя
                    </label>
                    <input
                      type="text"
                      value={selectedItem.name || ""}
                      onChange={(e) => updateSelectedItem({ name: e.target.value })}
                      className="w-full px-3 py-1.5 rounded bg-neutral-800 border border-neutral-700 text-xs text-white focus:outline-none focus:border-[#B77D78]"
                    />
                  </div>

                  {["dimension", "callout", "text"].includes(selectedItem.type) && (
                    <div>
                      <label className="block text-xs font-medium text-neutral-400 mb-1">
                        Текст метки / Размер
                      </label>
                      <input
                        type="text"
                        value={selectedItem.text || ""}
                        onChange={(e) => updateSelectedItem({ text: e.target.value })}
                        placeholder="Например: 68 см или Узел 1"
                        className="w-full px-3 py-1.5 rounded bg-neutral-800 border border-neutral-700 text-xs text-white focus:outline-none focus:border-[#B77D78]"
                      />
                    </div>
                  )}

                  {/* Delete Element Button */}
                  <button
                    type="button"
                    onClick={() => deleteLayer(selectedItem.id)}
                    className="w-full py-2 px-3 rounded text-xs bg-red-950/40 hover:bg-red-900/60 text-red-300 border border-red-800 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Удалить элемент (Del)</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Layers Tab Content */}
          {sidebarTab === "layers" && (
            <div className="flex-1 overflow-y-auto divide-y divide-neutral-800">
              {items.length === 0 ? (
                <div className="py-12 px-4 text-center text-neutral-500">
                  <p className="text-xs">На чертеже пока нет аннотаций.</p>
                  <p className="text-[11px] mt-1 text-neutral-600">
                    Выберите инструмент слева (линия, стрелка, размер) и проведите по чертежу.
                  </p>
                </div>
              ) : (
                items.map((item, idx) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSelectedId(item.id);
                      setSidebarTab("properties");
                    }}
                    className={`flex items-center justify-between p-3 cursor-pointer text-xs transition-colors ${
                      item.id === selectedId
                        ? "bg-neutral-800/80 text-white"
                        : "hover:bg-neutral-800/40 text-neutral-300"
                    }`}
                  >
                    <div className="flex items-center gap-2 overflow-hidden mr-2">
                      <div
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: item.strokeColor }}
                      />
                      <span className="truncate font-medium">
                        {item.name || item.text || `Слой ${idx + 1}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {/* Visibility Eye */}
                      <button
                        type="button"
                        onClick={() => toggleLayerVisibility(item.id)}
                        className="p-1 rounded text-neutral-400 hover:text-white"
                        title={item.visible ? "Скрыть" : "Показать"}
                      >
                        {item.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-neutral-600" />}
                      </button>

                      {/* Move Up */}
                      <button
                        type="button"
                        onClick={() => moveLayer(item.id, "up")}
                        disabled={idx === items.length - 1}
                        className="p-1 rounded text-neutral-400 hover:text-white disabled:opacity-20"
                        title="Поднять выше"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>

                      {/* Move Down */}
                      <button
                        type="button"
                        onClick={() => moveLayer(item.id, "down")}
                        disabled={idx === 0}
                        className="p-1 rounded text-neutral-400 hover:text-white disabled:opacity-20"
                        title="Опустить ниже"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>

                      {/* Delete */}
                      <button
                        type="button"
                        onClick={() => deleteLayer(item.id)}
                        className="p-1 rounded text-neutral-400 hover:text-red-400"
                        title="Удалить"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Quick Help Footer */}
          <div className="p-3 bg-[#1C1C1C] border-t border-neutral-800 text-[11px] text-neutral-500 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Cmd+Z: Отмена • Del: Удалить</span>
            </span>
            <span>Alt+Drag: Панорама</span>
          </div>
        </div>
      </div>

      {/* Version History Modal */}
      {showVersionsModal && (
        <div className="fixed inset-0 z-60 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#212121] border border-neutral-700 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden text-neutral-200">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-neutral-700 bg-[#262626]">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#B77D78]" />
                <h3 className="font-semibold text-sm text-white">История ревизий аннотаций</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowVersionsModal(false)}
                className="text-neutral-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 max-h-96 overflow-y-auto space-y-2">
              {loadingVersions ? (
                <div className="py-8 text-center text-xs text-neutral-400">
                  Загрузка истории версий...
                </div>
              ) : versionsList.length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-500">
                  Нет сохраненных промежуточных ревизий.
                </div>
              ) : (
                versionsList.map((ver) => (
                  <div
                    key={ver.id}
                    className="flex items-center justify-between p-3 rounded-lg bg-[#262626] border border-neutral-800 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-white">
                          Ревизия #{ver.version}
                        </span>
                        {ver.version === currentVersion && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] bg-[#B77D78] text-white">
                            Текущая
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-neutral-400">
                        {new Date(ver.createdAt).toLocaleString("ru-RU")}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRestoreVersion(ver.version)}
                      className="px-2.5 py-1 rounded text-xs bg-neutral-700 hover:bg-neutral-600 text-white font-medium transition-colors"
                    >
                      Восстановить
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="px-5 py-3 border-t border-neutral-800 bg-[#1C1C1C] flex justify-end">
              <button
                type="button"
                onClick={() => setShowVersionsModal(false)}
                className="px-4 py-1.5 rounded text-xs bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-medium"
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
