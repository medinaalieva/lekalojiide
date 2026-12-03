"use client";

import React, { useEffect, useState, useCallback } from "react";

interface TechPackAndPublishPanelProps {
  projectId: string;
  projectTitle: string;
  getAuthToken: () => string | null;
}

const BOM_TYPE_LABELS: Record<string, string> = {
  MAIN_FABRIC: "Основной материал",
  LINING: "Подкладка",
  INTERFACING: "Клеевые (дублерин)",
  THREAD: "Нитки",
  ZIPPER: "Молния",
  BUTTON: "Пуговицы",
  SNAP: "Кнопки",
  HOOK: "Крючки",
  OTHER: "Другое",
};

const LIFECYCLE_STEPS = [
  { key: "DRAFT", label: "DRAFT" },
  { key: "ALGORITHMIC_VERIFIED", label: "ALGORITHMIC_VERIFIED" },
  { key: "DIGITALLY_SIMULATED", label: "DIGITALLY_SIMULATED" },
  { key: "PHYSICALLY_VERIFIED", label: "PHYSICALLY_VERIFIED" },
  { key: "PRODUCTION_APPROVED", label: "PRODUCTION_APPROVED" },
];

export function TechPackAndPublishPanel({
  projectId,
  projectTitle,
  getAuthToken,
}: TechPackAndPublishPanelProps) {
  const [subTab, setSubTab] = useState<"overview" | "bom" | "sizes" | "verification" | "publish">("overview");
  const [techPack, setTechPack] = useState<any | null>(null);
  const [publishPrep, setPublishPrep] = useState<any | null>(null);
  const [physicalValidations, setPhysicalValidations] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // BOM editable state
  const [bomItems, setBomItems] = useState<any[]>([]);
  const [savingBom, setSavingBom] = useState(false);

  // Physical verification form
  const [specialistName, setSpecialistName] = useState("");
  const [protocolNumber, setProtocolNumber] = useState("");
  const [testNotes, setTestNotes] = useState("");
  const [proofDocumentUrl, setProofDocumentUrl] = useState("");

  // Publish form
  const [pubCategoryId, setPubCategoryId] = useState("");
  const [pubTitle, setPubTitle] = useState(projectTitle);
  const [pubDescription, setPubDescription] = useState("");
  const [pubArticle, setPubArticle] = useState("");
  const [pubPrice, setPubPrice] = useState("650");
  const [pubDifficulty, setPubDifficulty] = useState<"BEGINNER" | "INTERMEDIATE" | "ADVANCED">("INTERMEDIATE");
  const [pubSizes, setPubSizes] = useState<string[]>(["42", "44", "46", "48"]);
  const [pubActive, setPubActive] = useState(false);
  const [pubConfirm, setPubConfirm] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<any | null>(null);

  const authHeaders = useCallback(() => {
    const token = getAuthToken();
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (token) h["Authorization"] = `Bearer ${token}`;
    return h;
  }, [getAuthToken]);

  const loadTechPack = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/constructor/projects/${projectId}/tech-pack`, {
        headers: authHeaders(),
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setTechPack(json.data);
        setBomItems(json.data.bom || []);
        setPubTitle(json.data.title || projectTitle);
        setPubArticle(json.data.articleCode || "");
        setPubDescription(
          json.data.description ||
            `Выкройка изделия «${json.data.title}» (${json.data.category}), размерный ряд 40–54.`
        );
      }
      const pvRes = await fetch(`/api/v1/constructor/projects/${projectId}/physical-validations`, {
        headers: authHeaders(),
        credentials: "include",
      });
      const pvJson = await pvRes.json();
      if (pvRes.ok && pvJson.success) {
        setPhysicalValidations(pvJson.data?.records || []);
      }
    } catch (e: any) {
      setStatusMsg({ type: "err", text: "Не удалось загрузить Tech Pack: " + e.message });
    } finally {
      setLoading(false);
    }
  }, [projectId, projectTitle, authHeaders]);

  const loadPublishPrep = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/constructor/projects/${projectId}/publish/prepare`, {
        headers: authHeaders(),
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setPublishPrep(json.data);
        if (!pubCategoryId && json.data.categories?.length > 0) {
          setPubCategoryId(json.data.categories[0].id);
        }
        if (json.data.linkedProduct) {
          setPubTitle(json.data.linkedProduct.title);
          setPubPrice(String(json.data.linkedProduct.basePrice));
        }
      }
    } catch {
      // handled gracefully
    }
  }, [projectId, authHeaders, pubCategoryId]);

  useEffect(() => {
    loadTechPack();
    loadPublishPrep();
  }, [loadTechPack, loadPublishPrep]);

  const handleDownloadTechPackPdf = async () => {
    setStatusMsg({ type: "ok", text: "Генерация 5-страничного Tech Pack PDF..." });
    try {
      const res = await fetch(`/api/v1/constructor/projects/${projectId}/tech-pack/pdf`, {
        method: "POST",
        headers: authHeaders(),
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setStatusMsg({ type: "err", text: json.message || "Ошибка генерации PDF" });
        return;
      }
      const bin = atob(json.data.pdfBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = json.data.fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatusMsg({
        type: "ok",
        text: `Tech Pack PDF сформирован (${(json.data.sizeBytes / 1024).toFixed(1)} КБ, SHA-256: ${json.data.sha256.slice(0, 12)}...)`,
      });
      setTechPack(json.data.doc);
    } catch (e: any) {
      setStatusMsg({ type: "err", text: "Ошибка сети: " + e.message });
    }
  };

  const handleDownloadSizeCsv = async () => {
    try {
      const res = await fetch(`/api/v1/constructor/projects/${projectId}/tech-pack/size-spec/csv`, {
        headers: authHeaders(),
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        const blob = new Blob([json.data.csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = json.data.fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 3000);
      }
    } catch (e: any) {
      setStatusMsg({ type: "err", text: "Ошибка экспорта CSV: " + e.message });
    }
  };

  const handleSaveBom = async () => {
    setSavingBom(true);
    try {
      const res = await fetch(`/api/v1/constructor/projects/${projectId}/tech-pack/bom`, {
        method: "PUT",
        headers: authHeaders(),
        credentials: "include",
        body: JSON.stringify({ items: bomItems }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setStatusMsg({ type: "ok", text: `BOM сохранён (${json.data.length} позиций).` });
        await loadTechPack();
      } else {
        setStatusMsg({ type: "err", text: json.message || "Ошибка сохранения BOM" });
      }
    } finally {
      setSavingBom(false);
    }
  };

  const handleRecordPhysicalVerification = async () => {
    try {
      const res = await fetch(`/api/v1/constructor/projects/${projectId}/verification/physical`, {
        method: "POST",
        headers: authHeaders(),
        credentials: "include",
        body: JSON.stringify({
          specialistName,
          protocolNumber,
          testNotes,
          proofDocumentUrl: proofDocumentUrl || null,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setStatusMsg({ type: "ok", text: "Протокол физического отшива зафиксирован (PHYSICALLY_VERIFIED)." });
        await loadTechPack();
        await loadPublishPrep();
      } else {
        setStatusMsg({ type: "err", text: json.message || "Ошибка записи протокола" });
      }
    } catch (e: any) {
      setStatusMsg({ type: "err", text: e.message });
    }
  };

  const handleApproveProduction = async () => {
    try {
      const res = await fetch(`/api/v1/constructor/projects/${projectId}/verification/approve-production`, {
        method: "POST",
        headers: authHeaders(),
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setStatusMsg({ type: "ok", text: "Изделие утверждено в производство (PRODUCTION_APPROVED)." });
        await loadTechPack();
        await loadPublishPrep();
      } else {
        setStatusMsg({ type: "err", text: json.message || "Невозможно утвердить в производство" });
      }
    } catch (e: any) {
      setStatusMsg({ type: "err", text: e.message });
    }
  };

  const handlePublishToStore = async () => {
    setPublishing(true);
    try {
      const res = await fetch(`/api/v1/constructor/projects/${projectId}/publish`, {
        method: "POST",
        headers: authHeaders(),
        credentials: "include",
        body: JSON.stringify({
          categoryId: pubCategoryId,
          title: pubTitle,
          description: pubDescription,
          articleCode: pubArticle,
          basePrice: Number(pubPrice),
          difficultyLevel: pubDifficulty,
          sizeCodes: pubSizes,
          publishAsActive: pubActive,
          confirmPublish: pubConfirm,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setPublishResult(json.data);
        setStatusMsg({
          type: "ok",
          text:
            json.data.actionType === "UPDATED"
              ? `Связанный товар «${json.data.product.title}» обновлён без дублирования.`
              : `Товар «${json.data.product.title}» создан в каталоге магазина.`,
        });
        await loadTechPack();
        await loadPublishPrep();
      } else {
        setStatusMsg({ type: "err", text: json.message || "Публикация отклонена Gatekeeper" });
      }
    } catch (e: any) {
      setStatusMsg({ type: "err", text: e.message });
    } finally {
      setPublishing(false);
    }
  };

  if (loading && !techPack) {
    return <div className="flex-1 p-8 text-neutral-400 text-xs">Сборка производственного Tech Pack...</div>;
  }

  const currentIdx = LIFECYCLE_STEPS.findIndex((s) => s.key === techPack?.productionStatus);

  return (
    <div className="flex-1 flex flex-col bg-[#141414] overflow-hidden text-xs text-neutral-200">
      {/* Top Action Bar */}
      <div className="bg-[#1b1b1b] border-b border-neutral-800 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(
            [
              { id: "overview", label: "Tech Pack (15 разделов)" },
              { id: "bom", label: `BOM (${bomItems.length})` },
              { id: "sizes", label: "Размеры 40–54" },
              { id: "verification", label: "Статусы и Отшив" },
              { id: "publish", label: "Публикация в магазин" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                subTab === t.id
                  ? "bg-[#B77D78] text-white"
                  : "bg-neutral-800 text-neutral-400 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadTechPackPdf}
            className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-medium"
          >
            Создать и скачать Tech Pack PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab("publish");
              loadPublishPrep();
            }}
            className="px-3 py-1.5 rounded bg-[#B77D78] hover:bg-[#a36d68] text-white font-medium"
          >
            Подготовить к публикации
          </button>
        </div>
      </div>

      {/* Production Lifecycle Status Strip */}
      {techPack && (
        <div className="bg-[#181818] border-b border-neutral-800 px-5 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {LIFECYCLE_STEPS.map((st, idx) => (
              <span
                key={st.key}
                className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
                  idx <= currentIdx
                    ? "bg-emerald-950/70 border-emerald-700 text-emerald-300"
                    : "bg-neutral-900 border-neutral-800 text-neutral-500"
                }`}
              >
                {idx + 1}. {st.label}
              </span>
            ))}
          </div>
          <span className="font-mono text-[11px] text-neutral-400">
            Артикул: <strong className="text-neutral-200">{techPack.articleCode}</strong> · v{techPack.documentVersion}
          </span>
        </div>
      )}

      {statusMsg && (
        <div
          className={`px-5 py-2 text-xs border-b ${
            statusMsg.type === "ok"
              ? "bg-emerald-950/50 border-emerald-800 text-emerald-300"
              : "bg-red-950/50 border-red-800 text-red-300"
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {subTab === "overview" && techPack && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-2">
              <h3 className="font-semibold text-sm text-neutral-100">Детали кроя ({techPack.cutPieces.length})</h3>
              <table className="w-full text-[11px]">
                <thead className="text-neutral-400 border-b border-neutral-800">
                  <tr>
                    <th className="py-1 text-left">Деталь</th>
                    <th className="py-1 text-left">Категория</th>
                    <th className="py-1 text-right">Кол-во</th>
                    <th className="py-1 text-right">Площадь</th>
                    <th className="py-1 text-right">Припуск</th>
                  </tr>
                </thead>
                <tbody>
                  {techPack.cutPieces.map((p: any) => (
                    <tr key={p.id} className="border-b border-neutral-800/60">
                      <td className="py-1.5 text-neutral-200">{p.name}</td>
                      <td className="py-1.5 text-neutral-400">{p.pieceCategory}</td>
                      <td className="py-1.5 text-right">{p.quantity}</td>
                      <td className="py-1.5 text-right font-mono">{p.areaCm2} см²</td>
                      <td className="py-1.5 text-right font-mono">{p.seamAllowanceMm} мм</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-3">
              <h3 className="font-semibold text-sm text-neutral-100">Технологическая последовательность и ОТК</h3>
              <ol className="list-decimal list-inside space-y-1 text-[11px] text-neutral-300">
                {techPack.sewingSequence.map((step: string, i: number) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
              <div className="pt-2 border-t border-neutral-800">
                <div className="text-[11px] font-semibold text-neutral-200 mb-1">Аудит лекал и валидация</div>
                <div className="text-[11px] text-neutral-400 space-y-1">
                  <div>Геометрия: {techPack.patternAudit.isValid ? "PASS" : "ОШИБКИ"}</div>
                  <div>
                    3D XPBD:{" "}
                    {techPack.validationSummary.digitalSimulation.available
                      ? `${techPack.validationSummary.digitalSimulation.fitStatus} (strain ${techPack.validationSummary.digitalSimulation.maxStrainPercent}%)`
                      : "Не выполнялась"}
                  </div>
                  <div>
                    Физический отшив:{" "}
                    {techPack.validationSummary.physicalVerification
                      ? `Подтверждён (${techPack.validationSummary.physicalVerification.specialistName}, №${techPack.validationSummary.physicalVerification.protocolNumber})`
                      : "Не подтверждён (PHYSICALLY_VERIFIED отсутствует)"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {subTab === "bom" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-sm text-neutral-100">Спецификация материалов (BOM)</h3>
                <p className="text-[11px] text-neutral-400">
                  Если реальный расход или цена неизвестны — оставляйте поля пустыми (система не подставляет вымышленные значения).
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setBomItems([
                      ...bomItems,
                      {
                        id: `bom-${Date.now()}`,
                        type: "OTHER",
                        name: "Новый компонент",
                        articleCode: null,
                        unit: "шт",
                        consumption: null,
                        supplier: null,
                        unitCost: null,
                        currency: "KGS",
                        notes: null,
                      },
                    ])
                  }
                  className="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200"
                >
                  + Добавить компонент
                </button>
                <button
                  type="button"
                  onClick={handleSaveBom}
                  disabled={savingBom}
                  className="px-3 py-1.5 rounded bg-[#B77D78] hover:bg-[#a36d68] text-white"
                >
                  {savingBom ? "Сохранение..." : "Сохранить BOM"}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-neutral-800 rounded-xl">
              <table className="w-full text-[11px]">
                <thead className="bg-neutral-900 text-neutral-400">
                  <tr>
                    <th className="p-2 text-left">Тип</th>
                    <th className="p-2 text-left">Название</th>
                    <th className="p-2 text-left">Артикул</th>
                    <th className="p-2 text-left">Ед.</th>
                    <th className="p-2 text-left">Расход</th>
                    <th className="p-2 text-left">Поставщик</th>
                    <th className="p-2 text-left">Цена</th>
                    <th className="p-2 text-left">Примечания</th>
                    <th className="p-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {bomItems.map((item, idx) => (
                    <tr key={item.id || idx} className="border-t border-neutral-800 bg-neutral-950">
                      <td className="p-1.5">
                        <select
                          value={item.type}
                          onChange={(e) => {
                            const next = [...bomItems];
                            next[idx] = { ...item, type: e.target.value };
                            setBomItems(next);
                          }}
                          className="bg-neutral-900 border border-neutral-700 rounded px-1.5 py-1 text-[11px]"
                        >
                          {Object.entries(BOM_TYPE_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-1.5">
                        <input
                          value={item.name || ""}
                          onChange={(e) => {
                            const next = [...bomItems];
                            next[idx] = { ...item, name: e.target.value };
                            setBomItems(next);
                          }}
                          className="w-44 bg-neutral-900 border border-neutral-700 rounded px-2 py-1"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          value={item.articleCode || ""}
                          placeholder="—"
                          onChange={(e) => {
                            const next = [...bomItems];
                            next[idx] = { ...item, articleCode: e.target.value || null };
                            setBomItems(next);
                          }}
                          className="w-24 bg-neutral-900 border border-neutral-700 rounded px-2 py-1"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          value={item.unit || ""}
                          onChange={(e) => {
                            const next = [...bomItems];
                            next[idx] = { ...item, unit: e.target.value };
                            setBomItems(next);
                          }}
                          className="w-16 bg-neutral-900 border border-neutral-700 rounded px-2 py-1"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          step="0.01"
                          placeholder="—"
                          value={item.consumption ?? ""}
                          onChange={(e) => {
                            const next = [...bomItems];
                            next[idx] = {
                              ...item,
                              consumption: e.target.value === "" ? null : Number(e.target.value),
                            };
                            setBomItems(next);
                          }}
                          className="w-20 bg-neutral-900 border border-neutral-700 rounded px-2 py-1"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          value={item.supplier || ""}
                          placeholder="—"
                          onChange={(e) => {
                            const next = [...bomItems];
                            next[idx] = { ...item, supplier: e.target.value || null };
                            setBomItems(next);
                          }}
                          className="w-28 bg-neutral-900 border border-neutral-700 rounded px-2 py-1"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          step="0.01"
                          placeholder="—"
                          value={item.unitCost ?? ""}
                          onChange={(e) => {
                            const next = [...bomItems];
                            next[idx] = {
                              ...item,
                              unitCost: e.target.value === "" ? null : Number(e.target.value),
                            };
                            setBomItems(next);
                          }}
                          className="w-20 bg-neutral-900 border border-neutral-700 rounded px-2 py-1"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          value={item.notes || ""}
                          placeholder="—"
                          onChange={(e) => {
                            const next = [...bomItems];
                            next[idx] = { ...item, notes: e.target.value || null };
                            setBomItems(next);
                          }}
                          className="w-32 bg-neutral-900 border border-neutral-700 rounded px-2 py-1"
                        />
                      </td>
                      <td className="p-1.5">
                        <button
                          type="button"
                          onClick={() => setBomItems(bomItems.filter((_, i) => i !== idx))}
                          className="text-red-400 hover:text-red-300 px-1"
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subTab === "sizes" && techPack && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-sm text-neutral-100">Размерная спецификация (40–54)</h3>
                <p className="text-[11px] text-neutral-400">{techPack.sizeSpecification.gradingSummary}</p>
              </div>
              <button
                type="button"
                onClick={handleDownloadSizeCsv}
                className="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200"
              >
                Экспорт таблицы размеров (CSV)
              </button>
            </div>
            <div className="border border-neutral-800 rounded-xl overflow-hidden">
              <table className="w-full text-[11px]">
                <thead className="bg-neutral-900 text-neutral-400">
                  <tr>
                    <th className="p-2 text-left">Размер</th>
                    <th className="p-2 text-right">Ог (мм)</th>
                    <th className="p-2 text-right">От (мм)</th>
                    <th className="p-2 text-right">Об (мм)</th>
                    <th className="p-2 text-right">Ширина детали</th>
                    <th className="p-2 text-right">Длина детали</th>
                    <th className="p-2 text-right">Δ Ширина</th>
                    <th className="p-2 text-right">Δ Длина</th>
                    <th className="p-2 text-right">Допуск</th>
                  </tr>
                </thead>
                <tbody>
                  {techPack.sizeSpecification.rows.map((r: any) => (
                    <tr
                      key={r.sizeCode}
                      className={`border-t border-neutral-800 ${
                        r.sizeCode === techPack.sizeSpecification.baseSize ? "bg-[#B77D78]/15 font-semibold" : "bg-neutral-950"
                      }`}
                    >
                      <td className="p-2">{r.sizeCode}</td>
                      <td className="p-2 text-right font-mono">{r.chestGirthMm}</td>
                      <td className="p-2 text-right font-mono">{r.waistGirthMm}</td>
                      <td className="p-2 text-right font-mono">{r.hipGirthMm}</td>
                      <td className="p-2 text-right font-mono">{r.garmentWidthMm}</td>
                      <td className="p-2 text-right font-mono">{r.garmentLengthMm}</td>
                      <td className="p-2 text-right font-mono">{r.deltaWidthFromBaseMm >= 0 ? `+${r.deltaWidthFromBaseMm}` : r.deltaWidthFromBaseMm}</td>
                      <td className="p-2 text-right font-mono">{r.deltaLengthFromBaseMm >= 0 ? `+${r.deltaLengthFromBaseMm}` : r.deltaLengthFromBaseMm}</td>
                      <td className="p-2 text-right font-mono">±{r.toleranceMm}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subTab === "verification" && techPack && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-3">
              <h3 className="font-semibold text-sm text-neutral-100">Регистрация физического отшива (PHYSICALLY_VERIFIED)</h3>
              <p className="text-[11px] text-amber-300/90">
                Автоматический перевод в PHYSICALLY_VERIFIED на основании автотестов или 3D-симуляции запрещён. Заполняется только после реального отшива макета.
              </p>
              <div className="space-y-2">
                <input
                  value={specialistName}
                  onChange={(e) => setSpecialistName(e.target.value)}
                  placeholder="ФИО ответственного технолога / конструктора *"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded px-3 py-2"
                />
                <input
                  value={protocolNumber}
                  onChange={(e) => setProtocolNumber(e.target.value)}
                  placeholder="Номер протокола испытания (например, PV-2026-001) *"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded px-3 py-2"
                />
                <textarea
                  rows={3}
                  value={testNotes}
                  onChange={(e) => setTestNotes(e.target.value)}
                  placeholder="Результаты примерки, промеров и контроля посадки *"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded px-3 py-2"
                />
                <input
                  value={proofDocumentUrl}
                  onChange={(e) => setProofDocumentUrl(e.target.value)}
                  placeholder="Ссылка на фотоотчёт / скан протокола (опционально)"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded px-3 py-2"
                />
                <button
                  type="button"
                  onClick={handleRecordPhysicalVerification}
                  className="w-full py-2 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-medium"
                >
                  Зафиксировать физическую проверку (PHYSICALLY_VERIFIED)
                </button>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-3">
              <h3 className="font-semibold text-sm text-neutral-100">Утверждение в производство (PRODUCTION_APPROVED)</h3>
              <div className="space-y-1 text-[11px] text-neutral-300">
                <div>Текущий статус: <strong className="font-mono text-emerald-400">{techPack.productionStatus}</strong></div>
                {techPack.statusBreakdown.blockingReasons.length > 0 && (
                  <div className="p-3 rounded bg-amber-950/40 border border-amber-800/60 text-amber-200 space-y-1 mt-2">
                    <div className="font-semibold">Блокирующие условия:</div>
                    {techPack.statusBreakdown.blockingReasons.map((r: string, i: number) => (
                      <div key={i}>• {r}</div>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={handleApproveProduction}
                disabled={!techPack.statusBreakdown.hasPhysicalVerification}
                className="w-full py-2 rounded bg-[#B77D78] hover:bg-[#a36d68] disabled:opacity-40 text-white font-medium"
              >
                Утвердить в производство (PRODUCTION_APPROVED)
              </button>

              {/* Task 30: Physical Validation Trials History */}
              <div className="pt-4 border-t border-neutral-800 space-y-2">
                <div className="font-semibold text-neutral-200 text-xs">
                  Протоколы физических испытаний ({physicalValidations.length})
                </div>
                {physicalValidations.length === 0 ? (
                  <p className="text-[11px] text-neutral-500">
                    Физические испытания ещё не зарегистрированы (статус: ALGORITHMIC_VERIFIED).
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {physicalValidations.map((rec: any) => (
                      <div key={rec.id} className="p-3 rounded-lg bg-neutral-950 border border-neutral-800 space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-neutral-200">
                            {rec.generatorType} · размер {rec.size} (v{rec.patternVersion})
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                              rec.status === "PHYSICALLY_VERIFIED"
                                ? "bg-emerald-900/70 text-emerald-300"
                                : rec.status === "PHYSICAL_TEST_FAILED"
                                ? "bg-red-900/70 text-red-300"
                                : "bg-amber-900/70 text-amber-300"
                            }`}
                          >
                            {rec.status}
                          </span>
                        </div>
                        <div className="text-neutral-400">
                          Технолог: {rec.tester} · Ткань: {rec.fabric} · Фото: {rec.evidencePhotos?.length || 0}
                        </div>
                        <div className="text-neutral-300">{rec.comments}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {subTab === "publish" && publishPrep && (
          <div className="max-w-2xl space-y-4">
            <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm text-neutral-100">Мост «Конструктор → Магазин»</h3>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-neutral-800 text-neutral-300">
                  {publishPrep.productionStatus}
                </span>
              </div>
              {publishPrep.linkedProduct ? (
                <div className="p-2.5 rounded bg-emerald-950/40 border border-emerald-800 text-emerald-200 text-[11px]">
                  Связанный товар уже существует: <strong>{publishPrep.linkedProduct.title}</strong> (slug:{" "}
                  <code>{publishPrep.linkedProduct.slug}</code>). Повторная публикация обновит существующий товар без дублирования.
                </div>
              ) : (
                <div className="text-[11px] text-neutral-400">
                  Товар будет создан в существующей таблице <code>Product</code> и станет доступен в <code>/admin/products</code>.
                </div>
              )}
            </div>

            <div className="p-5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-3">
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">Категория магазина</label>
                <select
                  value={pubCategoryId}
                  onChange={(e) => setPubCategoryId(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded px-3 py-2"
                >
                  {(publishPrep.categories || []).map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">Название товара</label>
                  <input
                    value={pubTitle}
                    onChange={(e) => setPubTitle(e.target.value)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">Артикул</label>
                  <input
                    value={pubArticle}
                    onChange={(e) => setPubArticle(e.target.value)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">Базовая цена (KGS)</label>
                  <input
                    type="number"
                    value={pubPrice}
                    onChange={(e) => setPubPrice(e.target.value)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">Сложность</label>
                  <select
                    value={pubDifficulty}
                    onChange={(e) => setPubDifficulty(e.target.value as any)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded px-3 py-2"
                  >
                    <option value="BEGINNER">Начинающий</option>
                    <option value="INTERMEDIATE">Средний</option>
                    <option value="ADVANCED">Продвинутый</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">Описание</label>
                <textarea
                  rows={3}
                  value={pubDescription}
                  onChange={(e) => setPubDescription(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">Доступные размеры</label>
                <div className="flex flex-wrap gap-1.5">
                  {["40", "42", "44", "46", "48", "50", "52", "54"].map((sz) => {
                    const active = pubSizes.includes(sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() =>
                          setPubSizes(active ? pubSizes.filter((s) => s !== sz) : [...pubSizes, sz])
                        }
                        className={`px-2.5 py-1 rounded text-[11px] border ${
                          active
                            ? "bg-[#B77D78] border-[#B77D78] text-white"
                            : "bg-neutral-950 border-neutral-700 text-neutral-400"
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-neutral-800">
                <label className="flex items-center gap-2 text-[11px]">
                  <input
                    type="checkbox"
                    checked={pubActive}
                    disabled={!publishPrep.canPublishProductionVerified}
                    onChange={(e) => setPubActive(e.target.checked)}
                  />
                  <span>
                    Опубликовать сразу в активный каталог{" "}
                    {!publishPrep.canPublishProductionVerified && (
                      <span className="text-amber-400">(заблокировано Gatekeeper — нужен PHYSICALLY_VERIFIED)</span>
                    )}
                  </span>
                </label>

                <label className="flex items-center gap-2 text-[11px] text-neutral-200">
                  <input
                    type="checkbox"
                    checked={pubConfirm}
                    onChange={(e) => setPubConfirm(e.target.checked)}
                  />
                  <span>Подтверждаю передачу модели и Tech Pack в каталог магазина</span>
                </label>
              </div>

              <button
                type="button"
                disabled={publishing || !pubConfirm || !pubCategoryId}
                onClick={handlePublishToStore}
                className="w-full py-2.5 rounded bg-[#B77D78] hover:bg-[#a36d68] disabled:opacity-40 text-white font-semibold"
              >
                {publishing
                  ? "Публикация..."
                  : publishPrep.linkedProduct
                  ? "Обновить товар в магазине"
                  : pubActive
                  ? "Опубликовать в магазин"
                  : "Сохранить как черновик в /admin/products"}
              </button>

              {publishResult && (
                <div className="p-3 rounded bg-emerald-950/50 border border-emerald-800 text-emerald-200 text-[11px] flex items-center justify-between">
                  <span>
                    Готово: <strong>{publishResult.product.title}</strong> ({publishResult.product.readinessStatus})
                  </span>
                  <a href="/admin/products" className="underline text-white">
                    Открыть в /admin/products →
                  </a>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
