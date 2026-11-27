"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Scissors,
  Plus,
  Box,
  Compass,
  Layers,
  Download,
  Trash2,
  ExternalLink,
  CheckCircle2,
  Clock,
  Sparkles,
  RefreshCw,
  FolderOpen,
  ArrowRight,
  X,
  FileText,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

interface ProjectItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  constructionType: string;
  status: string;
  baseSize: string;
  baseHeight: string;
  version: number;
  product?: { id: string; title: string; slug: string } | null;
  _count: {
    pieces: number;
    seams: number;
    simulationRuns: number;
  };
  updatedAt: string;
}

interface TemplateItem {
  id: string;
  title: string;
  category: string;
  constructionType: string;
  description: string | null;
  baseDataJson: any;
}

const CATEGORY_LABELS: Record<string, string> = {
  WOMENS_COAT: "Пальто и куртки",
  WOMENS_DRESS: "Платья и сарафаны",
  WOMENS_SKIRT: "Юбки",
  WOMENS_PANTS: "Брюки и шорты",
  BLOUSE_SHIRT: "Блузки и рубашки",
  BLAZER_JACKET: "Жакеты и пиджаки",
  VEST: "Жилеты",
  JUMPSUIT: "Комбинезоны",
  SUIT_SET: "Костюмы (комплекты)",
  KIDS_WEAR: "Детская одежда",
  MENS_SHIRT: "Мужская сорочка / Рубашка",
  MENS_PANTS: "Мужские брюки",
  ACCESSORIES: "Текстильные аксессуары",
};

const CONSTRUCTION_LABELS: Record<string, string> = {
  BASE_CONSTRUCTION: "Базовая основа",
  DERIVED_MODELING: "Моделирование",
  ASYMMETRIC: "Асимметричная конструкция",
  MULTILAYER: "Многослойная конструкция",
  INSULATED: "Утеплённая конструкция",
};

export default function ConstructorProjectsPage() {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New Project Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("WOMENS_COAT");
  const [newConstruction, setNewConstruction] = useState("BASE_CONSTRUCTION");
  const [newBaseSize, setNewBaseSize] = useState("44");
  const [newBaseHeight, setNewBaseHeight] = useState("170-176");
  const [newTemplateId, setNewTemplateId] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Export progress
  const [exportingId, setExportingId] = useState<string | null>(null);

  const getAuthToken = () => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("lekalo_token") || localStorage.getItem("token") || "";
  };

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/v1/constructor/projects", {
        headers,
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setProjects(json.data || []);
      } else {
        setError(json.error?.message || "Ошибка загрузки проектов");
      }
    } catch (err: any) {
      setError("Ошибка сети: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchTemplates = async () => {
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/v1/constructor/templates", {
        headers,
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setTemplates(json.data || []);
      }
    } catch (err) {
      console.warn("Failed to fetch templates", err);
    }
  };

  useEffect(() => {
    fetchProjects();
    fetchTemplates();
  }, []);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    setIsSubmitting(true);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/v1/constructor/projects", {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          title: newTitle.trim(),
          category: newCategory,
          constructionType: newConstruction,
          baseSize: newBaseSize,
          baseHeight: newBaseHeight,
          templateId: newTemplateId || undefined,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setShowCreateModal(false);
        setNewTitle("");
        setNewTemplateId("");
        fetchProjects();
      } else {
        alert("Ошибка создания: " + (json.error?.message || "Не удалось создать проект"));
      }
    } catch (err: any) {
      alert("Ошибка сети: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickExport = async (projectId: string, format: "DXF" | "PDF_A4" | "PLOTTER_900" | "GLB") => {
    setExportingId(projectId);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/v1/constructor/projects/${projectId}/export`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({ format, sizeCode: "44", heightCode: "170-176" }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        if (json.data.content) {
          // Text/DXF download
          const blob = new Blob([json.data.content], { type: json.data.contentType });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = json.data.fileName;
          a.click();
          URL.revokeObjectURL(url);
        } else if (json.data.base64) {
          // Binary PDF/GLB download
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
        }
      } else {
        alert("Ошибка экспорта: " + (json.error?.message || "Сбой"));
      }
    } catch (err: any) {
      alert("Ошибка экспорта: " + err.message);
    } finally {
      setExportingId(null);
    }
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-atelier-border pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-[#B77D78]/10 text-[#B77D78] rounded-lg">
              <Scissors className="w-6 h-6 stroke-[1.75]" />
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-950">
              2D/3D-Конструктор лекал и одежды
            </h1>
          </div>
          <p className="text-xs text-atelier-muted mt-1 max-w-2xl leading-relaxed">
            Универсальное рабочее пространство САПР: параметрическое построение лекал, сеть швейных связей, 
            физическая 3D-симуляция ткани на аватаре, градация размеров и экспорт в DXF, PDF и GLB.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchProjects}
            className="text-xs flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Обновить</span>
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => setShowCreateModal(true)}
            className="text-xs flex items-center gap-1.5 bg-[#49352E] hover:bg-[#383838] text-white"
          >
            <Plus className="w-4 h-4" />
            <span>Создать проект</span>
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-atelier-border rounded-xl p-4 shadow-2xs">
          <p className="text-[11px] font-semibold tracking-wider uppercase text-atelier-muted">
            Всего проектов
          </p>
          <p className="text-2xl font-serif font-bold text-brand-950 mt-1">
            {projects.length}
          </p>
        </div>

        <div className="bg-white border border-atelier-border rounded-xl p-4 shadow-2xs">
          <p className="text-[11px] font-semibold tracking-wider uppercase text-atelier-muted">
            Утверждено (Approved)
          </p>
          <p className="text-2xl font-serif font-bold text-emerald-700 mt-1">
            {projects.filter((p) => p.status === "APPROVED" || p.status === "PUBLISHED").length}
          </p>
        </div>

        <div className="bg-white border border-atelier-border rounded-xl p-4 shadow-2xs">
          <p className="text-[11px] font-semibold tracking-wider uppercase text-atelier-muted">
            В разработке
          </p>
          <p className="text-2xl font-serif font-bold text-amber-700 mt-1">
            {projects.filter((p) => p.status === "IN_PROGRESS" || p.status === "DRAFT").length}
          </p>
        </div>

        <div className="bg-white border border-atelier-border rounded-xl p-4 shadow-2xs">
          <p className="text-[11px] font-semibold tracking-wider uppercase text-atelier-muted">
            Базовых шаблонов
          </p>
          <p className="text-2xl font-serif font-bold text-brand-700 mt-1">
            {templates.length}
          </p>
        </div>
      </div>

      {/* Projects Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-bold text-brand-950 flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#B77D78]" />
            <span>Проекты одежды в конструкторе</span>
          </h2>
          <span className="text-xs text-atelier-muted">
            Отображено: {projects.length}
          </span>
        </div>

        {loading ? (
          <div className="py-16 text-center text-atelier-muted bg-white border border-atelier-border rounded-xl">
            <div className="w-8 h-8 border-2 border-brand-300 border-t-brand-900 rounded-full animate-spin mx-auto mb-3" />
            <p className="text-xs uppercase tracking-widest">Загрузка проектов САПР...</p>
          </div>
        ) : projects.length === 0 ? (
          <div className="py-16 text-center text-atelier-muted bg-white border border-dashed border-atelier-border rounded-xl space-y-3">
            <Compass className="w-12 h-12 mx-auto text-neutral-300 stroke-1" />
            <p className="text-sm font-medium text-brand-950">Нет созданных проектов</p>
            <p className="text-xs max-w-sm mx-auto">
              Нажмите кнопку «Создать проект», чтобы открыть рабочее пространство САПР на базе шаблона или с нуля.
            </p>
            <Button
              size="sm"
              onClick={() => setShowCreateModal(true)}
              className="text-xs"
            >
              + Создать первый проект
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map((prj) => (
              <div
                key={prj.id}
                className="bg-white border border-atelier-border rounded-xl p-5 shadow-xs hover:border-[#B77D78] transition-all flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-brand-50 text-brand-900 border border-brand-200">
                          {CATEGORY_LABELS[prj.category] || prj.category}
                        </span>
                        <span className="text-[11px] text-neutral-400 font-mono">
                          v{prj.version}
                        </span>
                      </div>
                      <h3 className="font-serif text-base font-bold text-brand-950 mt-1">
                        {prj.title}
                      </h3>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border shrink-0 ${
                        prj.status === "APPROVED" || prj.status === "PUBLISHED"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : prj.status === "IN_PROGRESS"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-neutral-100 text-neutral-600 border-neutral-200"
                      }`}
                    >
                      {prj.status}
                    </span>
                  </div>

                  {/* Metadata Chips */}
                  <div className="flex flex-wrap gap-2 text-[11px] text-neutral-600">
                    <span className="px-2 py-0.5 bg-neutral-100 rounded">
                      Базовый: <strong>{prj.baseSize}</strong> ({prj.baseHeight} см)
                    </span>
                    <span className="px-2 py-0.5 bg-neutral-100 rounded">
                      Деталей: <strong>{prj._count.pieces}</strong>
                    </span>
                    <span className="px-2 py-0.5 bg-neutral-100 rounded">
                      Швов: <strong>{prj._count.seams}</strong>
                    </span>
                    {prj.product && (
                      <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded border border-blue-200 flex items-center gap-1">
                        Товар: {prj.product.title}
                      </span>
                    )}
                  </div>
                </div>

                {/* Actions Bar */}
                <div className="pt-4 border-t border-neutral-100 flex items-center justify-between gap-2 mt-4">
                  <Link href={`/admin/constructor/${prj.id}`}>
                    <Button
                      size="sm"
                      className="text-xs flex items-center gap-1.5 bg-[#49352E] hover:bg-[#383838] text-white"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      <span>Открыть САПР</span>
                      <ArrowRight className="w-3.5 h-3.5 ml-1" />
                    </Button>
                  </Link>

                  {/* Export Pill Dropdown / Buttons */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={exportingId === prj.id}
                      onClick={() => handleQuickExport(prj.id, "DXF")}
                      className="px-2 py-1 text-[11px] font-medium text-neutral-700 hover:text-brand-950 hover:bg-neutral-100 rounded border border-neutral-200 transition-colors"
                      title="Экспорт в промышленный DXF-AAMA"
                    >
                      DXF
                    </button>
                    <button
                      type="button"
                      disabled={exportingId === prj.id}
                      onClick={() => handleQuickExport(prj.id, "PDF_A4")}
                      className="px-2 py-1 text-[11px] font-medium text-neutral-700 hover:text-brand-950 hover:bg-neutral-100 rounded border border-neutral-200 transition-colors"
                      title="Экспорт раскладки PDF A4"
                    >
                      A4
                    </button>
                    <button
                      type="button"
                      disabled={exportingId === prj.id}
                      onClick={() => handleQuickExport(prj.id, "PLOTTER_900")}
                      className="px-2 py-1 text-[11px] font-medium text-neutral-700 hover:text-brand-950 hover:bg-neutral-100 rounded border border-neutral-200 transition-colors"
                      title="Экспорт рулона Плоттер 900 мм"
                    >
                      900
                    </button>
                    <button
                      type="button"
                      disabled={exportingId === prj.id}
                      onClick={() => handleQuickExport(prj.id, "GLB")}
                      className="px-2 py-1 text-[11px] font-medium text-[#B77D78] hover:bg-[#B77D78]/10 rounded border border-[#B77D78]/30 transition-colors"
                      title="Экспорт 3D-модели GLB 2.0"
                    >
                      3D
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CREATE PROJECT MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-atelier-border max-w-lg w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-atelier-border pb-3">
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-[#B77D78]/10 text-[#B77D78] rounded-lg">
                  <Scissors className="w-5 h-5" />
                </span>
                <h3 className="font-serif text-lg font-bold text-brand-950">
                  Создать проект выкроек
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                  Название изделия / проекта *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Например: Пальто оверсайз «Чолпон»"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full text-xs p-2.5 border border-atelier-border rounded text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                    Категория изделия *
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full text-xs p-2.5 border border-atelier-border rounded bg-white text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  >
                    <option value="WOMENS_COAT">Пальто и куртки</option>
                    <option value="WOMENS_DRESS">Платья и сарафаны</option>
                    <option value="WOMENS_SKIRT">Юбки</option>
                    <option value="WOMENS_PANTS">Брюки и шорты</option>
                    <option value="BLOUSE_SHIRT">Блузки и рубашки</option>
                    <option value="BLAZER_JACKET">Жакеты и пиджаки</option>
                    <option value="VEST">Жилеты</option>
                    <option value="JUMPSUIT">Комбинезоны</option>
                    <option value="SUIT_SET">Костюмы (комплекты)</option>
                    <option value="KIDS_WEAR">Детская одежда</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                    Тип конструкции *
                  </label>
                  <select
                    value={newConstruction}
                    onChange={(e) => setNewConstruction(e.target.value)}
                    className="w-full text-xs p-2.5 border border-atelier-border rounded bg-white text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  >
                    <option value="BASE_CONSTRUCTION">Базовая основа</option>
                    <option value="DERIVED_MODELING">Моделирование</option>
                    <option value="ASYMMETRIC">Асимметричная</option>
                    <option value="MULTILAYER">Многослойная</option>
                    <option value="INSULATED">Утеплённая</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                    Базовый размер
                  </label>
                  <select
                    value={newBaseSize}
                    onChange={(e) => setNewBaseSize(e.target.value)}
                    className="w-full text-xs p-2.5 border border-atelier-border rounded bg-white text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  >
                    <option value="40">40 (Ог 80 см)</option>
                    <option value="42">42 (Ог 84 см)</option>
                    <option value="44">44 (Ог 88 см — базовый)</option>
                    <option value="46">46 (Ог 92 см)</option>
                    <option value="48">48 (Ог 96 см)</option>
                    <option value="50">50 (Ог 100 см)</option>
                    <option value="52">52 (Ог 104 см)</option>
                    <option value="54">54 (Ог 108 см)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                    Ростовая группа
                  </label>
                  <select
                    value={newBaseHeight}
                    onChange={(e) => setNewBaseHeight(e.target.value)}
                    className="w-full text-xs p-2.5 border border-atelier-border rounded bg-white text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  >
                    <option value="158-164">158–164 см</option>
                    <option value="164-170">164–170 см</option>
                    <option value="170-176">170–176 см (стандарт)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-atelier-charcoal mb-1">
                  Базовый шаблон (Template Library)
                </label>
                <select
                  value={newTemplateId}
                  onChange={(e) => setNewTemplateId(e.target.value)}
                  className="w-full text-xs p-2.5 border border-atelier-border rounded bg-white text-brand-950 focus:outline-none focus:ring-1 focus:ring-brand-500"
                >
                  <option value="">Начать с чистого листа (пустой холст)</option>
                  {templates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.title} ({CATEGORY_LABELS[tpl.category] || tpl.category})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-neutral-400 mt-1">
                  При выборе шаблона детали и швейные соединения будут автоматически загружены в проект.
                </p>
              </div>

              <div className="pt-3 border-t border-atelier-border flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowCreateModal(false)}
                  className="text-xs"
                >
                  Отмена
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmitting || !newTitle.trim()}
                  isLoading={isSubmitting}
                  className="text-xs bg-[#49352E] hover:bg-[#383838] text-white"
                >
                  Создать и открыть
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
