"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "../../../lib/auth-context";
import { Button } from "../../../components/ui/Button";
import { CabinetNav } from "../../../components/cabinet/CabinetNav";
import {
  Ruler,
  CheckCircle2,
  ArrowRight,
  Info,
  RotateCcw,
  Scissors,
  Sparkles,
} from "lucide-react";

interface PersonalMeasurements {
  heightCm: string;
  bustCm: string;
  waistCm: string;
  hipsCm: string;
  backLengthCm: string;
  sleeveLengthCm: string;
  updatedAt?: string;
}

const DEFAULT_MEASUREMENTS: PersonalMeasurements = {
  heightCm: "",
  bustCm: "",
  waistCm: "",
  hipsCm: "",
  backLengthCm: "",
  sleeveLengthCm: "",
};

function calculateRecommendedSize(bust: number, hips: number): string | null {
  if (!bust || bust < 74 || bust > 130) return null;
  // Standard GOST RU sizing: Size ≈ Bust / 2, rounded to nearest even size (40–60)
  const raw = Math.round(bust / 4) * 2;
  const clamped = Math.max(40, Math.min(60, raw));
  // Note if hips suggest a size up
  if (hips && hips - bust > 12) {
    const hipSize = Math.max(40, Math.min(60, Math.round((hips - 6) / 4) * 2));
    if (hipSize > clamped) return `${clamped}–${hipSize}`;
  }
  return String(clamped);
}

function calculateHeightGroup(height: number): string | null {
  if (!height || height < 145 || height > 195) return null;
  if (height <= 164) return "158-164";
  if (height <= 170) return "164-170";
  return "170-176";
}

export default function CabinetMeasurementsPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const [form, setForm] = useState<PersonalMeasurements>(DEFAULT_MEASUREMENTS);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login?redirect=/cabinet/measurements");
    }
  }, [user, authLoading, router]);

  const storageKey = user?.id ? `lz_personal_measurements_${user.id}` : null;

  useEffect(() => {
    if (!storageKey || typeof window === "undefined") {
      setForm(DEFAULT_MEASUREMENTS);
      setSavedNotice(false);
      return;
    }
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        setForm({ ...DEFAULT_MEASUREMENTS, ...parsed });
      } else {
        setForm(DEFAULT_MEASUREMENTS);
      }
      setSavedNotice(false);
    } catch {
      setForm(DEFAULT_MEASUREMENTS);
    }
  }, [storageKey]);

  const recommendedSize = useMemo(() => {
    const bust = parseFloat(form.bustCm);
    const hips = parseFloat(form.hipsCm);
    return calculateRecommendedSize(bust, hips);
  }, [form.bustCm, form.hipsCm]);

  const recommendedHeight = useMemo(() => {
    const h = parseFloat(form.heightCm);
    return calculateHeightGroup(h);
  }, [form.heightCm]);

  const primarySizeCode = recommendedSize ? recommendedSize.split("–")[0] : null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!storageKey || typeof window === "undefined") return;
    const payload: PersonalMeasurements = {
      ...form,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(storageKey, JSON.stringify(payload));
    setForm(payload);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 4000);
  };

  const handleReset = () => {
    setForm(DEFAULT_MEASUREMENTS);
    if (storageKey && typeof window !== "undefined") {
      window.localStorage.removeItem(storageKey);
    }
    setSavedNotice(false);
  };

  if (authLoading || !user) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16">
        <div className="h-40 bg-[#FAF8F5] animate-pulse rounded-xl" />
      </div>
    );
  }

  return (
    <div className="bg-[#FAF8F5] min-h-screen py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <CabinetNav />

        {/* Header */}
        <div className="border-b border-[#EAE4DC] pb-4 mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-[11px] uppercase tracking-widest text-brand-rose font-semibold">
              Индивидуальные параметры
            </span>
            <h1
              className="font-serif text-2xl sm:text-3xl font-normal text-brand-chocolate mt-1"
              style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
            >
              Мои мерки
            </h1>
            <p className="text-xs text-[#8C7E75] mt-1 max-w-2xl">
              Сохраните основные параметры фигуры, чтобы быстро определять свой размер RU, ростовую группу и подбирать выкройки с точной посадкой.
            </p>
          </div>

          {user.role === "ADMIN" && (
            <Link href="/admin/measurements">
              <Button variant="outline" size="sm" className="bg-white">
                <Scissors className="w-3.5 h-3.5 mr-1.5 text-brand-rose" />
                Профили конструктора →
              </Button>
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Measurements Form */}
          <div className="lg:col-span-7">
            <form
              onSubmit={handleSave}
              className="bg-white border border-[#EAE4DC] rounded-xl p-6 sm:p-8 shadow-2xs space-y-6"
            >
              <div className="flex items-center justify-between border-b border-[#EFECE6] pb-3">
                <div className="flex items-center space-x-2">
                  <Ruler className="w-4 h-4 text-brand-rose" />
                  <h2 className="font-serif text-lg font-normal text-brand-chocolate">
                    Основные мерки (в сантиметрах)
                  </h2>
                </div>
                {form.updatedAt && (
                  <span className="text-[11px] text-[#8C7E75]">
                    Обновлено: {new Date(form.updatedAt).toLocaleDateString("ru-RU")}
                  </span>
                )}
              </div>

              {savedNotice && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-md flex items-center space-x-2 text-xs text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Ваши мерки сохранены в личном кабинете на этом устройстве.</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="heightCm" className="block text-xs font-medium text-brand-chocolate mb-1.5">
                    Рост (см)
                  </label>
                  <input
                    id="heightCm"
                    type="number"
                    min={140}
                    max={200}
                    step="0.5"
                    value={form.heightCm}
                    onChange={(e) => setForm({ ...form, heightCm: e.target.value })}
                    placeholder="Например: 168"
                    className="lz-input min-h-[44px]"
                  />
                </div>

                <div>
                  <label htmlFor="bustCm" className="block text-xs font-medium text-brand-chocolate mb-1.5">
                    Обхват груди — ОГ (см)
                  </label>
                  <input
                    id="bustCm"
                    type="number"
                    min={70}
                    max={140}
                    step="0.5"
                    value={form.bustCm}
                    onChange={(e) => setForm({ ...form, bustCm: e.target.value })}
                    placeholder="Например: 88"
                    className="lz-input min-h-[44px]"
                  />
                </div>

                <div>
                  <label htmlFor="waistCm" className="block text-xs font-medium text-brand-chocolate mb-1.5">
                    Обхват талии — ОТ (см)
                  </label>
                  <input
                    id="waistCm"
                    type="number"
                    min={50}
                    max={130}
                    step="0.5"
                    value={form.waistCm}
                    onChange={(e) => setForm({ ...form, waistCm: e.target.value })}
                    placeholder="Например: 68"
                    className="lz-input min-h-[44px]"
                  />
                </div>

                <div>
                  <label htmlFor="hipsCm" className="block text-xs font-medium text-brand-chocolate mb-1.5">
                    Обхват бёдер — ОБ (см)
                  </label>
                  <input
                    id="hipsCm"
                    type="number"
                    min={75}
                    max={150}
                    step="0.5"
                    value={form.hipsCm}
                    onChange={(e) => setForm({ ...form, hipsCm: e.target.value })}
                    placeholder="Например: 96"
                    className="lz-input min-h-[44px]"
                  />
                </div>

                <div>
                  <label htmlFor="backLengthCm" className="block text-xs font-medium text-brand-chocolate mb-1.5">
                    Длина спины до талии — Дтс (см)
                  </label>
                  <input
                    id="backLengthCm"
                    type="number"
                    min={30}
                    max={55}
                    step="0.5"
                    value={form.backLengthCm}
                    onChange={(e) => setForm({ ...form, backLengthCm: e.target.value })}
                    placeholder="Например: 41"
                    className="lz-input min-h-[44px]"
                  />
                </div>

                <div>
                  <label htmlFor="sleeveLengthCm" className="block text-xs font-medium text-brand-chocolate mb-1.5">
                    Длина рукава — Др (см)
                  </label>
                  <input
                    id="sleeveLengthCm"
                    type="number"
                    min={45}
                    max={75}
                    step="0.5"
                    value={form.sleeveLengthCm}
                    onChange={(e) => setForm({ ...form, sleeveLengthCm: e.target.value })}
                    placeholder="Например: 60"
                    className="lz-input min-h-[44px]"
                  />
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Button type="submit" size="lg" className="sm:flex-1">
                  Сохранить мерки
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={handleReset}
                  className="sm:w-auto"
                >
                  <RotateCcw className="w-4 h-4 mr-1.5" />
                  Очистить
                </Button>
              </div>
            </form>
          </div>

          {/* Live Size Recommendation & Guide */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-[#EAE4DC] rounded-xl p-6 shadow-2xs space-y-4">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-4 h-4 text-brand-rose" />
                <h2 className="font-serif text-lg font-normal text-brand-chocolate">
                  Рекомендация по размеру
                </h2>
              </div>

              {recommendedSize || recommendedHeight ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-4 rounded-lg bg-[#FAF8F5] border border-[#EAE4DC]">
                      <span className="text-[11px] text-[#8C7E75] block">Размер RU</span>
                      <span className="font-serif text-2xl text-brand-chocolate font-medium mt-1 block">
                        {recommendedSize ? `${recommendedSize} RU` : "—"}
                      </span>
                    </div>
                    <div className="p-4 rounded-lg bg-[#FAF8F5] border border-[#EAE4DC]">
                      <span className="text-[11px] text-[#8C7E75] block">Ростовая группа</span>
                      <span className="font-serif text-2xl text-brand-chocolate font-medium mt-1 block">
                        {recommendedHeight ? `${recommendedHeight}` : "—"}
                      </span>
                    </div>
                  </div>

                  <Link
                    href={
                      primarySizeCode
                        ? `/catalog?sizes=${encodeURIComponent(primarySizeCode)}${
                            recommendedHeight ? `&heights=${encodeURIComponent(recommendedHeight)}` : ""
                          }`
                        : "/catalog"
                    }
                    className="block"
                  >
                    <Button className="w-full" size="md">
                      <span>Подобрать выкройки под мои мерки</span>
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </Link>
                </div>
              ) : (
                <p className="text-xs text-[#8C7E75] leading-relaxed">
                  Укажите ваш рост и обхват груди (ОГ), чтобы мы автоматически рассчитали рекомендованный размер RU и ростовую группу.
                </p>
              )}
            </div>

            <div className="bg-white border border-[#EAE4DC] rounded-xl p-6 shadow-2xs space-y-3">
              <div className="flex items-start space-x-2.5">
                <Info className="w-4 h-4 text-brand-rose shrink-0 mt-0.5" />
                <div className="text-xs text-brand-graphite/80 space-y-1.5 leading-relaxed">
                  <p className="font-semibold text-brand-chocolate">
                    Как правильно снять мерки
                  </p>
                  <p>
                    Снимайте мерки сантиметровой лентой плотно, но без натяжения, в тонком белье, стоя прямо.
                  </p>
                  <p>
                    Для плечевых изделий (платья, блузы, жакеты, пальто) ключевой меркой является <strong>обхват груди (ОГ)</strong>, для юбок и брюк — <strong>обхват талии (ОТ)</strong> и <strong>обхват бёдер (ОБ)</strong>.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
