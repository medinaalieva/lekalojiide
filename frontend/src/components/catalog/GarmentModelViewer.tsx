"use client";

import React, { useEffect, useRef, useState } from "react";
import { ProductModel3D } from "@/types";

declare global {
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement> & {
          src?: string;
          poster?: string;
          alt?: string;
          "camera-controls"?: boolean;
          "touch-action"?: string;
          "auto-rotate"?: boolean;
          "rotation-per-second"?: string;
          "camera-orbit"?: string;
          "camera-target"?: string;
          "field-of-view"?: string;
          "min-camera-orbit"?: string;
          "max-camera-orbit"?: string;
          "min-field-of-view"?: string;
          "max-field-of-view"?: string;
          "shadow-intensity"?: string;
          "shadow-softness"?: string;
          exposure?: string;
          loading?: "auto" | "lazy" | "eager";
          reveal?: "auto" | "interaction" | "manual";
          ar?: boolean;
          style?: React.CSSProperties;
          ref?: any;
        },
        HTMLElement
      >;
    }
  }
}

interface GarmentModelViewerProps {
  models: ProductModel3D[];
  initialModelIndex?: number;
}

function formatModelSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export default function GarmentModelViewer({
  models,
  initialModelIndex = 0,
}: GarmentModelViewerProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [modelViewerDefined, setModelViewerDefined] = useState(false);
  const [viewerInitError, setViewerInitError] = useState<string | null>(null);
  const [modelLoadError, setModelLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [activeModelIndex, setActiveModelIndex] = useState(initialModelIndex);
  const [autoRotate, setAutoRotate] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cameraAngle, setCameraAngle] = useState<"front" | "back" | "side" | "custom">("front");
  const [zoomPercent, setZoomPercent] = useState(105);

  const viewerRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeModel = models[activeModelIndex] || models[0];
  const isDemoModel = Boolean(
    activeModel?.isDemo ||
    activeModel?.title?.includes("ДЕМО") || 
    activeModel?.title?.includes("Тест") || 
    activeModel?.description?.includes("Тестовая") || 
    activeModel?.description?.includes("Инженерный") || 
    activeModel?.modelUrl?.includes("sample")
  );

  // Dynamic client-side import for @google/model-viewer
  useEffect(() => {
    let mounted = true;
    import("@google/model-viewer")
      .then(() => {
        if (mounted) {
          setViewerInitError(null);
          setModelViewerDefined(true);
        }
      })
      .catch((err) => {
        console.warn("Failed to load @google/model-viewer:", err);
        if (mounted) {
          setViewerInitError("Не удалось инициализировать WebGL 3D-движок в текущем браузере.");
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Listen to model-viewer load events
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;

    setIsLoaded(false);
    setModelLoadError(null);

    const handleLoad = () => {
      setModelLoadError(null);
      setIsLoaded(true);
    };
    const handleError = (e: any) => {
      console.warn("model-viewer load error:", e);
      setModelLoadError("Не удалось загрузить 3D-файл модели (GLB). Проверьте соединение или повторите попытку.");
      setIsLoaded(true);
    };

    viewer.addEventListener("load", handleLoad);
    viewer.addEventListener("error", handleError);

    return () => {
      viewer.removeEventListener("load", handleLoad);
      viewer.removeEventListener("error", handleError);
    };
  }, [activeModel?.modelUrl, modelViewerDefined, reloadNonce]);

  // Handle camera presets
  const setPresetAngle = (angle: "front" | "back" | "side") => {
    setCameraAngle(angle);
    const viewer = viewerRef.current;
    if (!viewer) return;

    const dist = `${zoomPercent}%`;
    if (angle === "front") {
      viewer.cameraOrbit = `0deg 75deg ${dist}`;
    } else if (angle === "back") {
      viewer.cameraOrbit = `180deg 75deg ${dist}`;
    } else if (angle === "side") {
      viewer.cameraOrbit = `90deg 75deg ${dist}`;
    }
    viewer.jumpCameraToGoal?.();
  };

  const adjustZoom = (delta: number) => {
    const next = Math.min(200, Math.max(50, zoomPercent + delta));
    setZoomPercent(next);
    const viewer = viewerRef.current;
    if (!viewer) return;
    const azimuth = cameraAngle === "back" ? "180deg" : cameraAngle === "side" ? "90deg" : "0deg";
    viewer.cameraOrbit = `${azimuth} 75deg ${next}%`;
    viewer.jumpCameraToGoal?.();
  };

  const handleResetCamera = () => {
    setCameraAngle("front");
    setZoomPercent(105);
    const viewer = viewerRef.current;
    if (viewer) {
      viewer.cameraOrbit = "0deg 75deg 105%";
      viewer.fieldOfView = "auto";
      viewer.jumpCameraToGoal?.();
    }
  };

  const handleRetryLoad = () => {
    setModelLoadError(null);
    setIsLoaded(false);
    setReloadNonce((n) => n + 1);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  if (!activeModel) {
    return (
      <div className="p-8 text-center bg-[#FAF8F5] border border-[#EFECE6] rounded-xl text-neutral-500 text-sm">
        3D-модель изделия временно недоступна.
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col bg-[#FAF8F5] border border-[#EFECE6] rounded-2xl overflow-hidden transition-all ${
        isFullscreen ? "fixed inset-0 z-50 rounded-none w-screen h-screen bg-[#FAF8F5]" : "w-full"
      }`}
    >
      {/* 3D Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white/80 backdrop-blur-md border-b border-[#EFECE6] text-xs">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#B77D78]/10 text-[#B77D78] font-bold text-[10px]">
            3D
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-neutral-800">{activeModel.title || "Интерактивная 3D-примерка"}</span>
              {isDemoModel && (
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                  ДЕМО-ОБРАЗЕЦ
                </span>
              )}
            </div>
            {activeModel.sampleSize && (
              <span className="inline-block px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600 text-[11px] mt-0.5">
                Размер образца: {activeModel.sampleSize}
              </span>
            )}
          </div>
        </div>

        {/* Model switcher if multiple models exist */}
        {models.length > 1 && (
          <div className="flex items-center gap-1.5 bg-neutral-100 p-0.5 rounded-lg">
            {models.map((m, idx) => (
              <button
                key={m.id || idx}
                type="button"
                onClick={() => {
                  setActiveModelIndex(idx);
                  setIsLoaded(false);
                }}
                className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                  idx === activeModelIndex
                    ? "bg-white text-neutral-900 shadow-sm font-medium"
                    : "text-neutral-500 hover:text-neutral-800"
                }`}
              >
                {m.colorName || m.sampleSize || `Вариант ${idx + 1}`}
              </button>
            ))}
          </div>
        )}

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 ml-auto">
          {/* Preset Camera Angles */}
          <div className="inline-flex rounded-lg border border-[#EFECE6] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setPresetAngle("front")}
              className={`px-2 py-1 text-[11px] rounded transition-colors ${
                cameraAngle === "front" ? "bg-neutral-900 text-white font-medium" : "text-neutral-600 hover:text-neutral-900"
              }`}
              title="Вид спереди"
            >
              Спереди
            </button>
            <button
              type="button"
              onClick={() => setPresetAngle("side")}
              className={`px-2 py-1 text-[11px] rounded transition-colors ${
                cameraAngle === "side" ? "bg-neutral-900 text-white font-medium" : "text-neutral-600 hover:text-neutral-900"
              }`}
              title="Вид сбоку"
            >
              Сбоку
            </button>
            <button
              type="button"
              onClick={() => setPresetAngle("back")}
              className={`px-2 py-1 text-[11px] rounded transition-colors ${
                cameraAngle === "back" ? "bg-neutral-900 text-white font-medium" : "text-neutral-600 hover:text-neutral-900"
              }`}
              title="Вид сзади"
            >
              Сзади
            </button>
          </div>

          {/* Zoom controls */}
          <div className="inline-flex rounded-lg border border-[#EFECE6] bg-white p-0.5">
            <button
              type="button"
              onClick={() => adjustZoom(-15)}
              className="px-2 py-1 text-[11px] rounded text-neutral-600 hover:text-neutral-900 transition-colors"
              title="Приблизить"
              aria-label="Приблизить 3D-модель"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => adjustZoom(15)}
              className="px-2 py-1 text-[11px] rounded text-neutral-600 hover:text-neutral-900 transition-colors"
              title="Отдалить"
              aria-label="Отдалить 3D-модель"
            >
              −
            </button>
          </div>

          {/* Auto rotate toggle */}
          <button
            type="button"
            onClick={() => setAutoRotate(!autoRotate)}
            className={`p-1.5 rounded-lg border border-[#EFECE6] transition-colors ${
              autoRotate ? "bg-[#B77D78] text-white border-[#B77D78]" : "bg-white text-neutral-600 hover:bg-neutral-50"
            }`}
            title={autoRotate ? "Остановить вращение" : "Автоматическое вращение"}
            aria-label="Авто-вращение"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>

          {/* Reset camera */}
          <button
            type="button"
            onClick={handleResetCamera}
            className="p-1.5 rounded-lg border border-[#EFECE6] bg-white text-neutral-600 hover:bg-neutral-50 transition-colors"
            title="Сбросить ракурс"
            aria-label="Сбросить ракурс"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
            </svg>
          </button>

          {/* Fullscreen toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg border border-[#EFECE6] bg-white text-neutral-600 hover:bg-neutral-50 transition-colors"
            title={isFullscreen ? "Свернуть" : "На весь экран"}
            aria-label="На весь экран"
          >
            {isFullscreen ? (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Main 3D Canvas Area */}
      <div className={`relative flex items-center justify-center ${isFullscreen ? "flex-1 w-full" : "h-[360px] sm:h-[520px]"}`}>
        {viewerInitError ? (
          <div className="flex flex-col items-center justify-center p-8 text-center max-w-sm">
            <p className="text-xs font-semibold text-neutral-800 mb-1">3D-движок недоступен</p>
            <p className="text-[11px] text-neutral-500">{viewerInitError}</p>
          </div>
        ) : modelViewerDefined ? (
          <>
            <model-viewer
              key={`${activeModel.id || activeModelIndex}-${reloadNonce}`}
              ref={viewerRef}
              src={activeModel.modelUrl}
              poster={activeModel.posterUrl || undefined}
              alt={activeModel.title || "3D-модель выкройки"}
              camera-controls
              touch-action="pan-y"
              auto-rotate={autoRotate}
              rotation-per-second="25deg"
              camera-orbit="0deg 75deg 105%"
              field-of-view="auto"
              min-camera-orbit="auto auto 40%"
              max-camera-orbit="auto auto 220%"
              shadow-intensity="0.8"
              shadow-softness="0.5"
              exposure="1"
              loading="eager"
              style={{ width: "100%", height: "100%", outline: "none" }}
            >
              {/* Custom Loading Bar Slot */}
              {!isLoaded && !modelLoadError && (
                <div
                  slot="poster"
                  className="absolute inset-0 flex flex-col items-center justify-center bg-[#FAF8F5] p-6 text-center"
                >
                  {activeModel.posterUrl ? (
                    <img
                      src={activeModel.posterUrl}
                      alt={activeModel.title}
                      className="max-h-full max-w-full object-contain filter blur-sm transition-all duration-700"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-white/60 backdrop-blur-xs flex flex-col items-center justify-center">
                    <div className="w-9 h-9 border-2 border-[#B77D78] border-t-transparent rounded-full animate-spin mb-3" />
                    <p className="text-xs font-medium text-neutral-800">Загрузка 3D-модели изделия...</p>
                    <p className="text-[11px] text-neutral-500 mt-1">Формат GLB • Высокая детализация швов</p>
                  </div>
                </div>
              )}
            </model-viewer>
            {modelLoadError && (
              <div className="absolute inset-0 z-10 bg-[#FAF8F5]/95 flex flex-col items-center justify-center p-6 text-center">
                <p className="text-xs font-semibold text-neutral-900 mb-1">Ошибка загрузки 3D-модели</p>
                <p className="text-[11px] text-neutral-600 max-w-xs mb-3">{modelLoadError}</p>
                <button
                  type="button"
                  onClick={handleRetryLoad}
                  className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 transition-colors"
                >
                  Повторить загрузку
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center p-8 text-center">
            <div className="w-8 h-8 border-2 border-[#B77D78] border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-xs text-neutral-600">Инициализация 3D-вьюера...</p>
          </div>
        )}

        {/* Floating Interaction Hint */}
        {!modelLoadError && !viewerInitError && (
          <div className="absolute bottom-3 left-3 pointer-events-none bg-black/45 backdrop-blur-sm text-white px-3 py-1.5 rounded-full text-[11px] flex items-center gap-2">
            <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
            </svg>
            <span className="sm:hidden">Свайп — вращение • Щипок — масштаб</span>
            <span className="hidden sm:inline">Вращайте мышью • Колесо для масштаба</span>
          </div>
        )}
      </div>

      {/* 3D Footer Disclaimer & Construction Transparency */}
      <div className="px-5 py-3.5 bg-white border-t border-[#EFECE6] text-xs text-neutral-600 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <svg className="w-4 h-4 text-[#B77D78] shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            {isDemoModel ? (
              <>
                <p className="text-[12px] text-amber-900 font-semibold leading-snug">
                  Инженерный демо-образец 3D-рендера (тест движка WebGL / model-viewer)
                </p>
                <p className="text-[11px] text-neutral-600 mt-0.5">
                  Данный объект демонстрирует интерактивное вращение и освещение. Официальная симуляция посадки ткани из CLO3D подготавливается конструктором.
                </p>
              </>
            ) : (
              <>
                <p className="text-[12px] text-neutral-700 leading-snug">
                  <strong className="font-semibold text-neutral-900">Прозрачность посадки:</strong> 3D-модель изделия смоделирована в САПР (CLO3D) для базового размера{" "}
                  <span className="font-semibold text-neutral-900">{activeModel.sampleSize || "44"}</span>.
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Для пошива вы получите выкройки точной градации на выбранный размер и рост в формате PDF (А4 и плоттер).
                </p>
              </>
            )}
          </div>
        </div>

        {activeModel.fileSizeBytes ? (
          <div className="text-[11px] text-neutral-400 shrink-0 self-end sm:self-center">
            {formatModelSize(activeModel.fileSizeBytes)} • v{activeModel.version || 1}
          </div>
        ) : null}
      </div>
    </div>
  );
}
