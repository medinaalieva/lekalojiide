import React from "react";
import Link from "next/link";
import { Metadata } from "next";
import { Mail, MapPin, Clock, ShieldCheck, Phone } from "lucide-react";

export const metadata: Metadata = {
  title: "Контакты и реквизиты | LEKALOZHIYDE",
  description: "Контакты службы поддержки и юридические реквизиты интернет-магазина выкроек LEKALOZHIYDE.",
};

export default function ContactsPage() {
  return (
    <div className="bg-[#FAF8F5] min-h-screen py-12 sm:py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#EFECE6] rounded-xl p-8 sm:p-12 shadow-xs space-y-8">
          <div className="border-b border-[#EFECE6] pb-6 space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-brand-rose font-semibold">
              Обратная связь • Служба заботы о клиентах
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-brand-chocolate tracking-tight">
              Контакты и реквизиты продавца
            </h1>
            <p className="text-xs text-brand-graphite/70">
              Свяжитесь с нами по любым вопросам подбора выкроек, оплаты и скачивания
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-5 border border-[#EFECE6] rounded-xl bg-atelier-surface/30 space-y-3">
              <div className="flex items-center gap-2.5 text-brand-chocolate">
                <Mail className="w-5 h-5 text-brand-rose" />
                <h3 className="font-serif font-bold text-base">Электронная почта</h3>
              </div>
              <p className="text-xs text-brand-graphite/80 leading-relaxed">
                По вопросам заказов, печати и технической поддержки:
              </p>
              <a
                href="mailto:admin@lekalojiide.com"
                className="inline-block text-sm font-semibold font-mono text-brand-rose hover:text-brand-chocolate transition-colors"
              >
                admin@lekalojiide.com
              </a>
            </div>

            <div className="p-5 border border-[#EFECE6] rounded-xl bg-atelier-surface/30 space-y-3">
              <div className="flex items-center gap-2.5 text-brand-chocolate">
                <MapPin className="w-5 h-5 text-brand-rose" />
                <h3 className="font-serif font-bold text-base">География проекта</h3>
              </div>
              <p className="text-xs text-brand-graphite/80 leading-relaxed">
                г. Бишкек, Кыргызская Республика
              </p>
              <div className="flex items-center gap-2 text-xs text-brand-graphite/70 font-mono">
                <Clock className="w-4 h-4 text-brand-rose" />
                <span>Время работы: Пн–Пт, 10:00 – 19:00 (KGT / UTC+6)</span>
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-[#EFECE6]">
            <h2 className="font-serif text-lg font-bold text-brand-chocolate flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-brand-rose" />
              <span>Юридические реквизиты</span>
            </h2>
            <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-lg text-xs text-amber-950 space-y-2 leading-relaxed">
              <p className="font-semibold uppercase tracking-wider text-[11px] text-amber-900">
                Заполняется владельцем (Адилет) перед Production Launch:
              </p>
              <ul className="list-disc list-inside space-y-1">
                <li>Индивидуальный предприниматель / ОсОО: [Указать наименование ИП / ОсОО]</li>
                <li>ИНН (Идентификационный налоговый номер): [Указать ИНН в ГНС КР]</li>
                <li>ОКПО: [Указать код ОКПО]</li>
                <li>Банк: [Наименование банка в Кыргызстане, БИК и расчетный счет в сомах (KGS)]</li>
                <li>Юридический адрес: [Адрес регистрации в Кыргызской Республике]</li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-[#EFECE6] flex items-center justify-between text-xs text-brand-graphite/70">
            <Link href="/" className="text-brand-rose hover:text-brand-chocolate transition-colors font-medium">
              ← На главную витрину
            </Link>
            <Link href="/catalog" className="text-brand-rose hover:text-brand-chocolate transition-colors font-medium">
              Перейти в каталог →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
