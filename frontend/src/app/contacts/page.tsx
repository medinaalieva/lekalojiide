import React from "react";
import Link from "next/link";
import { Metadata } from "next";
import { Mail, MapPin, Clock, ShieldCheck, Phone } from "lucide-react";
import { LEGAL_CONFIG } from "../../config/legal";

export const metadata: Metadata = {
  title: "Контакты и реквизиты",
  description: `Контакты службы поддержки и юридические реквизиты интернет-магазина выкроек ${LEGAL_CONFIG.brandName}.`,
};

export default function ContactsPage() {
  return (
    <div className="bg-[#FAF8F5] min-h-screen py-12 sm:py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#EFECE6] rounded-xl p-6 sm:p-12 shadow-xs space-y-8">
          <div className="border-b border-[#EFECE6] pb-6 space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-brand-rose font-semibold">
              Обратная связь • Служба заботы о клиентах
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-brand-chocolate tracking-tight">
              Контакты и реквизиты продавца
            </h1>
            <p className="text-xs text-brand-graphite/70">
              Свяжитесь с нами по любым вопросам подбора выкроек, оплаты и скачивания • {LEGAL_CONFIG.brandName}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-5 border border-[#EFECE6] rounded-xl bg-atelier-surface/30 space-y-3">
              <div className="flex items-center gap-2.5 text-brand-chocolate">
                <Mail className="w-5 h-5 text-brand-rose" />
                <h2 className="font-serif font-bold text-base">Служба поддержки</h2>
              </div>
              <p className="text-xs text-brand-graphite/80 leading-relaxed">
                По вопросам заказов, печати и технической поддержки:
              </p>
              <a
                href={`mailto:${LEGAL_CONFIG.support.email}`}
                className="inline-block text-sm font-semibold font-mono text-brand-rose hover:text-brand-chocolate transition-colors break-all"
              >
                {LEGAL_CONFIG.support.email}
              </a>
              <div className="flex items-center gap-2 text-xs text-brand-graphite/75 pt-1">
                <Phone className="w-4 h-4 text-brand-rose shrink-0" />
                <span>Телефон поддержки: {LEGAL_CONFIG.support.phone}</span>
              </div>
            </div>

            <div className="p-5 border border-[#EFECE6] rounded-xl bg-atelier-surface/30 space-y-3">
              <div className="flex items-center gap-2.5 text-brand-chocolate">
                <MapPin className="w-5 h-5 text-brand-rose" />
                <h2 className="font-serif font-bold text-base">География проекта</h2>
              </div>
              <p className="text-xs text-brand-graphite/80 leading-relaxed">
                {LEGAL_CONFIG.city}, {LEGAL_CONFIG.jurisdiction}
              </p>
              <div className="flex items-center gap-2 text-xs text-brand-graphite/70 font-mono">
                <Clock className="w-4 h-4 text-brand-rose shrink-0" />
                <span>Время работы: {LEGAL_CONFIG.support.hours}</span>
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-[#EFECE6]">
            <h2 className="font-serif text-lg font-bold text-brand-chocolate flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-brand-rose" />
              <span>Юридические реквизиты продавца</span>
            </h2>
            <div className="p-4 bg-[#FAF8F5] border border-[#EFECE6] rounded-lg text-xs text-brand-graphite space-y-2 leading-relaxed">
              <dl className="space-y-1.5">
                <div className="flex flex-col sm:flex-row sm:gap-2">
                  <dt className="font-semibold text-brand-chocolate">Наименование (ИП / ОсОО):</dt>
                  <dd>{LEGAL_CONFIG.seller.legalName}</dd>
                </div>
                <div className="flex flex-col sm:flex-row sm:gap-2">
                  <dt className="font-semibold text-brand-chocolate">ИНН:</dt>
                  <dd>{LEGAL_CONFIG.seller.inn}</dd>
                </div>
                <div className="flex flex-col sm:flex-row sm:gap-2">
                  <dt className="font-semibold text-brand-chocolate">ОКПО:</dt>
                  <dd>{LEGAL_CONFIG.seller.okpo}</dd>
                </div>
                <div className="flex flex-col sm:flex-row sm:gap-2">
                  <dt className="font-semibold text-brand-chocolate">Юридический адрес:</dt>
                  <dd>{LEGAL_CONFIG.seller.legalAddress}</dd>
                </div>
                <div className="flex flex-col sm:flex-row sm:gap-2">
                  <dt className="font-semibold text-brand-chocolate">Банковские реквизиты:</dt>
                  <dd>{LEGAL_CONFIG.seller.bankDetails}</dd>
                </div>
              </dl>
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
