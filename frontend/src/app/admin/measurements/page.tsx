"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Ruler,
  Plus,
  Save,
  History,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Edit3,
  Sparkles,
  Calendar,
  FileText,
  X,
  Scissors,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

type UnitCode = "MM" | "CM";
type CategoryCode =
  | "SKIRT"
  | "TROUSERS"
  | "BODICE"
  | "SLEEVE"
  | "DRESS"
  | "JACKET"
  | "COAT";

interface FieldSpec {
  key: string;
  gostCode: string;
  label: string;
  description: string;
  minMm: number;
  maxMm: number;
  defaultMm: number;
  group: string;
}

interface CategorySpec {
  code: CategoryCode;
  label: string;
  description: string;
  requiredFields: string[];
  optionalFields: string[];
}

interface PresetItem {
  id: string;
  label: string;
  sizeCode: string;
  heightGroup: string;
  measurementsMm: Record<string, number>;
}

interface ProfileItem {
  id: string;
  name: string;
  gender: string;
  unit: UnitCode;
  measuredAt: string;
  bodyType: string;
  bodyFeatures: Record<string, any>;
  measurementsMm: Record<string, number>;
  measurementsDisplay: Record<string, number>;
  comments: string | null;
  version: number;
  isDefault: boolean;
  updatedAt: string;
  categoryReadiness: Record<string, { valid: boolean; missingCount: number }>;
}

interface HistoryEntry {
  id: string;
  version: number;
  unit: UnitCode;
  measuredAt: string;
  bodyType: string;
  measurementsMm: Record<string, number>;
  comments: string | null;
  changeReason: string | null;
  createdAt: string;
}

const BODY_TYPE_LABELS: Record<string, string> = {
  STANDARD: "Типовая (стандартная)",
  HOURGLASS: "Песочные часы",
  PEAR: "Груша (треугольник)",
  APPLE: "Яблоко (овал)",
  RECTANGLE: "Прямоугольник",
  INVERTED_TRIANGLE: "Перевёрнутый треугольник",
  ATHLETIC: "Спортивная",
  CUSTOM: "Индивидуальная",
};

export default function AdminMeasurementsPage() {
  const [profiles, setProfiles] = useState<ProfileItem[]>([]);
  const [categories, setCategories] = useState<CategorySpec[]>([]);
  const [fields, setFields] = useState<Record<string, FieldSpec>>({});
  const [presets, setPresets] = useState<PresetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Editor modal state
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [activeCategory, setActiveCategory] = useState<CategoryCode>("SKIRT");
  const [formState, setFormState] = useState({
    name: "",
    gender: "FEMALE",
    unit: "MM" as UnitCode,
    measuredAt: new Date().toISOString().slice(0, 10),
    bodyType: "STANDARD",
    posture: "NORMAL",
    shoulderSlope: "NORMAL",
    abdomenProminence: "MODERATE",
    buttockProminence: "MODERATE",
    asymmetryNotes: "",
    comments: "",
    changeReason: "",
    isDefault: false,
    measurements: {} as Record<string, number>,
  });

  // History modal state
  const [historyProfile, setHistoryProfile] = useState<ProfileItem | null>(null);
  const [historyItems, setHistoryItems] = useState<HistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const getHeaders = () => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("lekalo_token") || localStorage.getItem("token");
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }
    return headers;
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = getHeaders();
      const [catRes, presetRes, profRes] = await Promise.all([
        fetch("/api/v1/measurements/categories", { headers, credentials: "include" }),
        fetch("/api/v1/measurements/presets", { headers, credentials: "include" }),
        fetch("/api/v1/measurements/profiles", { headers, credentials: "include" }),
      ]);
      const [catJson, presetJson, profJson] = await Promise.all([
        catRes.json(),
        presetRes.json(),
        profRes.json(),
      ]);

      if (catRes.ok && catJson.success) {
        setCategories(catJson.data.categories || []);
        setFields(catJson.data.fields || {});
      }
      if (presetRes.ok && presetJson.success) {
        setPresets(presetJson.data || []);
      }
      if (profRes.ok && profJson.success) {
        setProfiles(profJson.data || []);
      } else {
        setError(profJson.error?.message || "Не удалось загрузить профили мерок");
      }
    } catch (err: any) {
      setError("Ошибка сети: " + err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    const basePreset = presets.find((p) => p.sizeCode === "44") || presets[0];
    setEditingId(null);
    setActiveCategory("SKIRT");
    setFormState({
      name: "Индивидуальный профиль (разм. 44)",
      gender: "FEMALE",
      unit: "MM",
      measuredAt: new Date().toISOString().slice(0, 10),
      bodyType: "STANDARD",
      posture: "NORMAL",
      shoulderSlope: "NORMAL",
      abdomenProminence: "MODERATE",
      buttockProminence: "MODERATE",
      asymmetryNotes: "",
      comments: "",
      changeReason: "",
      isDefault: profiles.length === 0,
      measurements: basePreset ? { ...basePreset.measurementsMm } : {
        waistHalfGirthMm: 340,
        hipHalfGirthMm: 480,
        backWaistLengthMm: 400,
        hipHeightMm: 190,
        skirtLengthMm: 650,
      },
    });
    setShowEditor(true);
  };

  const openEditModal = (p: ProfileItem) => {
    const unit = p.unit || "MM";
    const factor = unit === "CM" ? 0.1 : 1;
    const displayMap: Record<string, number> = {};
    for (const [k, v] of Object.entries(p.measurementsMm || {})) {
      displayMap[k] = Math.round(v * factor * 100) / 100;
    }

    setEditingId(p.id);
    setFormState({
      name: p.name,
      gender: p.gender || "FEMALE",
      unit,
      measuredAt: p.measuredAt ? p.measuredAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
      bodyType: p.bodyType || "STANDARD",
      posture: p.bodyFeatures?.posture || "NORMAL",
      shoulderSlope: p.bodyFeatures?.shoulderSlope || "NORMAL",
      abdomenProminence: p.bodyFeatures?.abdomenProminence || "MODERATE",
      buttockProminence: p.bodyFeatures?.buttockProminence || "MODERATE",
      asymmetryNotes: p.bodyFeatures?.asymmetryNotes || "",
      comments: p.comments || "",
      changeReason: "",
      isDefault: p.isDefault,
      measurements: displayMap,
    });
    setShowEditor(true);
  };

  const handleUnitSwitch = (nextUnit: UnitCode) => {
    if (nextUnit === formState.unit) return;
    const factor = nextUnit === "CM" ? 0.1 : 10;
    const converted: Record<string, number> = {};
    for (const [k, v] of Object.entries(formState.measurements)) {
      if (typeof v === "number" && Number.isFinite(v)) {
        converted[k] = Math.round(v * factor * 100) / 100;
      }
    }
    setFormState({ ...formState, unit: nextUnit, measurements: converted });
  };

  const applyPreset = (presetId: string) => {
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    const factor = formState.unit === "CM" ? 0.1 : 1;
    const mapped: Record<string, number> = {};
    for (const [k, v] of Object.entries(preset.measurementsMm)) {
      mapped[k] = Math.round(v * factor * 100) / 100;
    }
    setFormState({
      ...formState,
      name: formState.name || preset.label,
      measurements: mapped,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setActionMsg(null);
    try {
      const cleaned: Record<string, number> = {};
      for (const [k, v] of Object.entries(formState.measurements)) {
        if (typeof v === "number" && Number.isFinite(v) && v > 0) {
          cleaned[k] = v;
        }
      }

      const payload: any = {
        name: formState.name,
        gender: formState.gender,
        unit: formState.unit,
        measuredAt: new Date(formState.measuredAt + "T12:00:00.000Z").toISOString(),
        bodyType: formState.bodyType,
        bodyFeatures: {
          posture: formState.posture,
          shoulderSlope: formState.shoulderSlope,
          abdomenProminence: formState.abdomenProminence,
          buttockProminence: formState.buttockProminence,
          asymmetryNotes: formState.asymmetryNotes || undefined,
        },
        measurements: cleaned,
        comments: formState.comments || null,
        isDefault: formState.isDefault,
      };
      if (editingId && formState.changeReason) {
        payload.changeReason = formState.changeReason;
      }

      const url = editingId
        ? `/api/v1/measurements/profiles/${editingId}`
        : "/api/v1/measurements/profiles";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: getHeaders(),
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const errMsg =
          json.message ||
          json.error?.message ||
          (Array.isArray(json.errors) ? json.errors.join("; ") : "Ошибка сохранения профиля");
        throw new Error(errMsg);
      }

      setActionMsg({
        type: "success",
        text: editingId
          ? `Профиль «${formState.name}» обновлён (версия v${json.data.version})`
          : `Профиль мерок «${formState.name}» успешно создан`,
      });
      setShowEditor(false);
      await loadData();
    } catch (err: any) {
      setActionMsg({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (p: ProfileItem) => {
    if (!window.confirm(`Архивировать профиль мерок «${p.name}»?`)) return;
    try {
      const res = await fetch(`/api/v1/measurements/profiles/${p.id}`, {
        method: "DELETE",
        headers: getHeaders(),
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || "Ошибка архивации");
      setActionMsg({ type: "success", text: `Профиль «${p.name}» перенесён в архив` });
      await loadData();
    } catch (err: any) {
      setActionMsg({ type: "error", text: err.message });
    }
  };

  const openHistory = async (p: ProfileItem) => {
    setHistoryProfile(p);
    setLoadingHistory(true);
    setHistoryItems([]);
    try {
      const res = await fetch(`/api/v1/measurements/profiles/${p.id}/history`, {
        headers: getHeaders(),
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setHistoryItems(json.data || []);
      }
    } finally {
      setLoadingHistory(false);
    }
  };

  const activeCatSpec = categories.find((c) => c.code === activeCategory);
  const requiredSet = new Set(activeCatSpec?.requiredFields || []);
  const relevantKeys = activeCatSpec
    ? [...activeCatSpec.requiredFields, ...activeCatSpec.optionalFields]
    : Object.keys(fields);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-atelier-border pb-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-brand-950 flex items-center gap-2">
            <Ruler className="w-6 h-6 text-[#B77D78]" />
            <span>Единые профили индивидуальных мерок</span>
          </h1>
          <p className="text-xs text-atelier-muted mt-1">
            Централизованная база мерок по ГОСТ 17522-72 / 31396-2009 для всех параметрических генераторов LEKALO ZHIIDE (Юбки, Брюки, Лиф, Рукава, Платья, Жакеты, Пальто).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/admin/constructor">
            <Button variant="outline" size="sm" className="text-xs">
              <Scissors className="w-3.5 h-3.5 mr-1.5" /> К 2D/3D-Конструктору
            </Button>
          </Link>
          <Button size="sm" onClick={openCreateModal} className="text-xs bg-brand-900 hover:bg-brand-800 text-white">
            <Plus className="w-4 h-4 mr-1.5" /> Новый профиль мерок
          </Button>
        </div>
      </div>

      {actionMsg && (
        <div
          className={`p-3 rounded-sm border text-xs flex items-center justify-between ${
            actionMsg.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <span className="flex items-center gap-2">
            {actionMsg.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionMsg.text}</span>
          </span>
          <button type="button" onClick={() => setActionMsg(null)} className="p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-xs rounded-sm">
          {error}
        </div>
      )}

      {/* Profiles Grid */}
      {loading ? (
        <div className="py-12 text-center text-xs text-atelier-muted">
          Загрузка профилей индивидуальных мерок...
        </div>
      ) : profiles.length === 0 ? (
        <div className="bg-white border border-atelier-border rounded-sm p-10 text-center space-y-3">
          <Ruler className="w-10 h-10 text-atelier-muted mx-auto stroke-[1.5]" />
          <h3 className="font-serif text-lg font-semibold text-brand-950">
            Профили мерок пока не созданы
          </h3>
          <p className="text-xs text-atelier-muted max-w-md mx-auto">
            Создайте первый профиль индивидуальных или типовых мерок, чтобы повторно использовать его в параметрическом конструкторе юбок и будущих генераторах одежды.
          </p>
          <Button size="sm" onClick={openCreateModal} className="text-xs">
            <Plus className="w-4 h-4 mr-1.5" /> Создать профиль мерок
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {profiles.map((p) => (
            <div
              key={p.id}
              className="bg-white border border-atelier-border rounded-sm p-5 shadow-xs flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-serif text-base font-bold text-brand-950">{p.name}</h3>
                      <span className="px-1.5 py-0.5 text-[10px] font-mono bg-atelier-subtle text-brand-900 rounded">
                        v{p.version}
                      </span>
                      <span className="px-1.5 py-0.5 text-[10px] font-mono bg-amber-50 text-amber-800 border border-amber-200 rounded">
                        {p.unit === "CM" ? "см" : "мм"}
                      </span>
                      {p.isDefault && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
                          По умолчанию
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-atelier-muted mt-1">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        Сняты: {new Date(p.measuredAt).toLocaleDateString("ru-RU")}
                      </span>
                      <span>•</span>
                      <span>Фигура: {BODY_TYPE_LABELS[p.bodyType] || p.bodyType}</span>
                    </div>
                  </div>
                </div>

                {/* Key summary measurements */}
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-xs font-mono bg-atelier-surface p-2.5 rounded border border-atelier-border/60">
                  {[
                    ["Сг", "chestHalfGirthMm"],
                    ["Ст", "waistHalfGirthMm"],
                    ["Сб", "hipHalfGirthMm"],
                    ["Дтс", "backWaistLengthMm"],
                    ["Вб", "hipHeightMm"],
                  ].map(([code, key]) => (
                    <div key={key}>
                      <span className="text-[10px] text-atelier-muted block">{code}</span>
                      <strong className="text-brand-950">
                        {p.measurementsMm?.[key] ? `${p.measurementsMm[key]} мм` : "—"}
                      </strong>
                    </div>
                  ))}
                </div>

                {/* 7-category readiness badges */}
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-atelier-muted block mb-1.5">
                    Готовность по категориям изделий:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {categories.map((cat) => {
                      const st = p.categoryReadiness?.[cat.code];
                      const ok = st?.valid;
                      return (
                        <span
                          key={cat.code}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                            ok
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : "bg-neutral-50 text-neutral-500 border-neutral-200"
                          }`}
                          title={
                            ok
                              ? `Все обязательные мерки для «${cat.label}» заполнены`
                              : `Не хватает обязательных мерок: ${st?.missingCount ?? "?"}`
                          }
                        >
                          {ok ? "✓ " : "○ "}
                          {cat.label}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {p.comments && (
                  <p className="text-xs text-atelier-muted italic flex items-start gap-1.5">
                    <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{p.comments}</span>
                  </p>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-atelier-border/60">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openHistory(p)}
                  className="text-xs"
                >
                  <History className="w-3.5 h-3.5 mr-1" /> История (v{p.version})
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openEditModal(p)}
                  className="text-xs"
                >
                  <Edit3 className="w-3.5 h-3.5 mr-1" /> Изменить
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleArchive(p)}
                  className="text-xs text-red-700 hover:bg-red-50 border-red-200"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {showEditor && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-atelier-border rounded-sm shadow-xl max-w-4xl w-full my-8 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-atelier-border">
              <div>
                <h2 className="font-serif text-lg font-bold text-brand-950">
                  {editingId ? "Редактирование профиля мерок" : "Новый профиль индивидуальных мерок"}
                </h2>
                <p className="text-[11px] text-atelier-muted">
                  Внутреннее хранение выполняется в миллиметрах (мм); вы можете вводить данные в мм или см.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="p-1.5 text-atelier-muted hover:text-brand-950"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-5 overflow-y-auto flex-1">
              {/* Top metadata row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-brand-950 mb-1">Название профиля *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    className="w-full border border-atelier-border rounded-xs p-2 text-xs"
                    placeholder="Например: Типовая 44 (164-170) или Клиент Айгуль"
                  />
                </div>
                <div>
                  <label className="block font-medium text-brand-950 mb-1">Единицы ввода</label>
                  <div className="flex rounded-xs border border-atelier-border overflow-hidden">
                    <button
                      type="button"
                      onClick={() => handleUnitSwitch("MM")}
                      className={`flex-1 py-2 text-xs font-mono font-medium ${
                        formState.unit === "MM"
                          ? "bg-brand-900 text-white"
                          : "bg-white text-atelier-muted hover:bg-atelier-subtle"
                      }`}
                    >
                      мм (MM)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUnitSwitch("CM")}
                      className={`flex-1 py-2 text-xs font-mono font-medium ${
                        formState.unit === "CM"
                          ? "bg-brand-900 text-white"
                          : "bg-white text-atelier-muted hover:bg-atelier-subtle"
                      }`}
                    >
                      см (CM)
                    </button>
                  </div>
                </div>
              </div>

              {/* Date, Body Type, GOST preset */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-brand-950 mb-1">Дата снятия мерок</label>
                  <input
                    type="date"
                    value={formState.measuredAt}
                    onChange={(e) => setFormState({ ...formState, measuredAt: e.target.value })}
                    className="w-full border border-atelier-border rounded-xs p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-medium text-brand-950 mb-1">Тип фигуры</label>
                  <select
                    value={formState.bodyType}
                    onChange={(e) => setFormState({ ...formState, bodyType: e.target.value })}
                    className="w-full border border-atelier-border rounded-xs p-2 text-xs bg-white"
                  >
                    {Object.entries(BODY_TYPE_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-brand-950 mb-1 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[#B77D78]" />
                    <span>Заполнить по пресету ГОСТ</span>
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) applyPreset(e.target.value);
                    }}
                    className="w-full border border-atelier-border rounded-xs p-2 text-xs bg-white"
                  >
                    <option value="">— Выбрать типовой размер —</option>
                    {presets.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Category filter tabs */}
              <div className="border-t border-atelier-border pt-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-brand-950">
                    Категория изделия (обязательные мерки отмечены *)
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {categories.map((cat) => (
                    <button
                      key={cat.code}
                      type="button"
                      onClick={() => setActiveCategory(cat.code)}
                      className={`px-3 py-1.5 rounded-xs text-xs font-medium border transition-colors ${
                        activeCategory === cat.code
                          ? "bg-[#B77D78] text-white border-[#B77D78]"
                          : "bg-atelier-surface text-brand-950 border-atelier-border hover:bg-atelier-subtle"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Measurement fields grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  {relevantKeys.map((key) => {
                    const spec = fields[key];
                    if (!spec) return null;
                    const isReq = requiredSet.has(key);
                    const val = formState.measurements[key] ?? "";
                    const unitSuffix = formState.unit === "CM" ? "см" : "мм";
                    const minDisp = formState.unit === "CM" ? spec.minMm / 10 : spec.minMm;
                    const maxDisp = formState.unit === "CM" ? spec.maxMm / 10 : spec.maxMm;

                    return (
                      <div
                        key={key}
                        className={`p-2.5 rounded-xs border ${
                          isReq
                            ? "border-[#B77D78]/50 bg-[#B77D78]/5"
                            : "border-atelier-border bg-white"
                        }`}
                      >
                        <label className="block text-brand-950 font-medium mb-1">
                          <strong>{spec.gostCode}</strong> — {spec.label}
                          {isReq && <span className="text-red-600 ml-1">*</span>}
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step={formState.unit === "CM" ? "0.1" : "1"}
                            value={val}
                            onChange={(e) => {
                              const num = e.target.value === "" ? undefined : Number(e.target.value);
                              const next = { ...formState.measurements };
                              if (num === undefined || Number.isNaN(num)) {
                                delete next[key];
                              } else {
                                next[key] = num;
                              }
                              setFormState({ ...formState, measurements: next });
                            }}
                            className="w-full border border-atelier-border rounded-xs p-1.5 pr-8 font-mono text-xs bg-white"
                          />
                          <span className="absolute right-2 top-1.5 text-[10px] text-atelier-muted">
                            {unitSuffix}
                          </span>
                        </div>
                        <span className="text-[10px] text-atelier-muted block mt-0.5">
                          Допуск: {minDisp}–{maxDisp} {unitSuffix}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Body features & comments */}
              <div className="border-t border-atelier-border pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-brand-950 mb-1">Осанка</label>
                  <select
                    value={formState.posture}
                    onChange={(e) => setFormState({ ...formState, posture: e.target.value })}
                    className="w-full border border-atelier-border rounded-xs p-2 text-xs bg-white"
                  >
                    <option value="NORMAL">Нормальная</option>
                    <option value="STOOPED">Сутулая</option>
                    <option value="ERECT">Перегибистая</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-brand-950 mb-1">Особенности асимметрии</label>
                  <input
                    type="text"
                    value={formState.asymmetryNotes}
                    onChange={(e) => setFormState({ ...formState, asymmetryNotes: e.target.value })}
                    className="w-full border border-atelier-border rounded-xs p-2 text-xs"
                    placeholder="Например: правое плечо ниже на 5 мм"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-brand-950 mb-1">Комментарий конструктора</label>
                  <textarea
                    rows={2}
                    value={formState.comments}
                    onChange={(e) => setFormState({ ...formState, comments: e.target.value })}
                    className="w-full border border-atelier-border rounded-xs p-2 text-xs"
                    placeholder="Пожелания по посадке, тканям, прибавкам..."
                  />
                </div>
                {editingId && (
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-brand-950 mb-1">
                      Причина изменения (для истории версий)
                    </label>
                    <input
                      type="text"
                      value={formState.changeReason}
                      onChange={(e) => setFormState({ ...formState, changeReason: e.target.value })}
                      className="w-full border border-atelier-border rounded-xs p-2 text-xs"
                      placeholder="Например: Контрольный повторный замер перед раскроем"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-atelier-border">
                <label className="flex items-center gap-2 text-xs text-brand-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.isDefault}
                    onChange={(e) => setFormState({ ...formState, isDefault: e.target.checked })}
                  />
                  <span>Сделать профилем по умолчанию</span>
                </label>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowEditor(false)}
                    className="text-xs"
                  >
                    Отмена
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={saving}
                    isLoading={saving}
                    className="text-xs bg-brand-900 hover:bg-brand-800 text-white"
                  >
                    <Save className="w-3.5 h-3.5 mr-1.5" />
                    <span>{editingId ? "Сохранить новую версию" : "Создать профиль"}</span>
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* HISTORY MODAL */}
      {historyProfile && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white border border-atelier-border rounded-sm shadow-xl max-w-2xl w-full max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-atelier-border">
              <div>
                <h2 className="font-serif text-lg font-bold text-brand-950">
                  История изменений: {historyProfile.name}
                </h2>
                <p className="text-[11px] text-atelier-muted">
                  Все сохранённые ревизии мерок (хранятся неизменно)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryProfile(null)}
                className="p-1.5 text-atelier-muted hover:text-brand-950"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {loadingHistory ? (
                <p className="text-xs text-atelier-muted text-center py-6">Загрузка истории...</p>
              ) : historyItems.length === 0 ? (
                <p className="text-xs text-atelier-muted text-center py-6">Записи истории отсутствуют.</p>
              ) : (
                historyItems.map((h) => (
                  <div
                    key={h.id}
                    className="border border-atelier-border rounded-xs p-3 text-xs space-y-1.5 bg-atelier-surface"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-brand-950">Версия v{h.version}</span>
                      <span className="text-[11px] text-atelier-muted">
                        {new Date(h.createdAt).toLocaleString("ru-RU")}
                      </span>
                    </div>
                    {h.changeReason && (
                      <p className="text-brand-900 font-medium">{h.changeReason}</p>
                    )}
                    <div className="text-[11px] font-mono text-atelier-muted flex flex-wrap gap-3">
                      {h.measurementsMm?.waistHalfGirthMm && (
                        <span>Ст: {h.measurementsMm.waistHalfGirthMm} мм</span>
                      )}
                      {h.measurementsMm?.hipHalfGirthMm && (
                        <span>Сб: {h.measurementsMm.hipHalfGirthMm} мм</span>
                      )}
                      {h.measurementsMm?.backWaistLengthMm && (
                        <span>Дтс: {h.measurementsMm.backWaistLengthMm} мм</span>
                      )}
                      {h.measurementsMm?.hipHeightMm && (
                        <span>Вб: {h.measurementsMm.hipHeightMm} мм</span>
                      )}
                      {h.measurementsMm?.skirtLengthMm && (
                        <span>Дизд: {h.measurementsMm.skirtLengthMm} мм</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
