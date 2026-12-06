"use client";

import React, { useEffect, useState } from "react";

interface ClothSimulationViewerProps {
  solidGlbBase64: string | null;
  strainGlbBase64: string | null;
  shadingMode: "solid" | "wireframe" | "strain";
  cameraAngle: "front" | "side" | "back";
  projectTitle: string;
}

function base64ToBlobUrl(base64: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: "model/gltf-binary" });
  return URL.createObjectURL(blob);
}

const CAMERA_ORBITS: Record<"front" | "side" | "back", string> = {
  front: "0deg 82deg 2.15m",
  side: "90deg 82deg 2.15m",
  back: "180deg 82deg 2.15m",
};

export function ClothSimulationViewer({
  solidGlbBase64,
  strainGlbBase64,
  shadingMode,
  cameraAngle,
  projectTitle,
}: ClothSimulationViewerProps) {
  const [viewerReady, setViewerReady] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    import("@google/model-viewer")
      .then(() => {
        if (active) {
          setViewerError(null);
          setViewerReady(true);
        }
      })
      .catch(() => {
        if (active) {
          setViewerReady(false);
          setViewerError("Не удалось инициализировать WebGL 3D Viewport.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const chosen = shadingMode === "strain" && strainGlbBase64 ? strainGlbBase64 : solidGlbBase64;
    if (!chosen) {
      setBlobUrl(null);
      return;
    }
    try {
      const url = base64ToBlobUrl(chosen);
      setViewerError(null);
      setBlobUrl(url);
      return () => {
        URL.revokeObjectURL(url);
      };
    } catch {
      setBlobUrl(null);
      setViewerError("Повреждённые данные 3D-сцены (GLB). Повторите симуляцию.");
    }
  }, [solidGlbBase64, strainGlbBase64, shadingMode]);

  if (viewerError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-center p-8 text-neutral-300">
        <p className="text-sm font-medium text-red-300 mb-1">Ошибка 3D-вьюера</p>
        <p className="text-xs text-neutral-400 max-w-md">{viewerError}</p>
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-center p-8 text-neutral-400">
        <div className="w-16 h-16 rounded-full bg-neutral-800/80 border border-neutral-700 flex items-center justify-center mb-4 text-2xl">
          3D
        </div>
        <p className="text-sm font-medium text-neutral-200 mb-1">
          3D-симуляция ткани (XPBD) готова к запуску
        </p>
        <p className="text-xs text-neutral-400 max-w-md">
          Выберите профиль мерок, материал ткани и качество сетки слева, затем нажмите
          «Запустить 3D-симуляцию (XPBD)» — движок построит параметрический аватар,
          триангулирует 2D-детали, сошьёт швы и выполнит физическую драпировку.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative flex flex-col">
      {viewerReady ? (
        // @ts-ignore model-viewer custom element
        <model-viewer
          src={blobUrl}
          alt={`3D Cloth Simulation — ${projectTitle}`}
          camera-controls
          touch-action="pan-y"
          camera-orbit={CAMERA_ORBITS[cameraAngle]}
          min-camera-orbit="auto auto 0.8m"
          max-camera-orbit="auto auto 5m"
          camera-target="0m 0.95m 0m"
          shadow-intensity="0.85"
          exposure="1.05"
          environment-image="neutral"
          interaction-prompt="none"
          style={{
            width: "100%",
            height: "100%",
            backgroundColor: "#141414",
            outline: "none",
          }}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-xs text-neutral-400">
          Загрузка WebGL 3D Viewport...
        </div>
      )}

      <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
        <span className="px-2.5 py-1 rounded bg-neutral-900/85 border border-neutral-700 text-[10px] font-mono text-emerald-400">
          XPBD Real Cloth Physics · glTF 2.0
        </span>
        <span className="px-2 py-1 rounded bg-neutral-900/85 border border-neutral-700 text-[10px] text-neutral-300">
          Вращение: ЛКМ · Зум: колёсико · Сдвиг: ПКМ
        </span>
      </div>

      <div className="absolute bottom-3 left-3">
        <a
          href={blobUrl}
          download={`${projectTitle.replace(/\s+/g, "_")}_${shadingMode}.glb`}
          className="px-3 py-1.5 rounded bg-neutral-900/90 hover:bg-neutral-800 border border-neutral-700 text-[11px] text-neutral-200 transition-colors"
        >
          Скачать сцену (.glb)
        </a>
      </div>
    </div>
  );
}
