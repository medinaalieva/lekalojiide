import React from "react";
import Link from "next/link";
import { Metadata } from "next";
import { LEGAL_CONFIG } from "../../config/legal";

export const metadata: Metadata = {
  title: "Цифровая доставка и печать",
  description: `Правила цифровой доставки выкроек, стандарты печати на бытовом принтере А4 и плоттере 900 мм в ${LEGAL_CONFIG.brandName}.`,
};

export default function DeliveryPage() {
  return (
    <div className="bg-[#FAF8F5] min-h-screen py-12 sm:py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#EFECE6] rounded-xl p-6 sm:p-12 shadow-xs space-y-8">
          <div className="border-b border-[#EFECE6] pb-6 space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-brand-rose font-semibold">
              Мгновенный доступ • Стандарты ISO 32000-1
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-brand-chocolate tracking-tight">
              Условия цифровой доставки и стандарты печати
            </h1>
            <p className="text-xs text-brand-graphite/70">
              Руководство по получению и печати выкроек • {LEGAL_CONFIG.brandName}
            </p>
          </div>

          <div className="space-y-6 text-sm text-brand-graphite leading-relaxed">
            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">1. Как осуществляется доставка</h2>
              <p>
                Интернет-магазин {LEGAL_CONFIG.brandName} реализует исключительно цифровой контент. Физическая доставка на бумаге или ткани почтой или курьером не производится.
              </p>
              <p>
                Мгновенный доступ к приобретенным PDF-файлам открывается в Вашем личном кабинете в разделе <strong>«Моя библиотека выкроек»</strong> сразу после успешного подтверждения оплаты.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">2. Форматы файлов</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 bg-atelier-surface/40 border border-[#EFECE6] rounded-lg space-y-2">
                  <h3 className="font-bold text-brand-chocolate text-xs uppercase tracking-wider">Формат А4 (Принтер)</h3>
                  <p className="text-xs text-brand-graphite/80 leading-relaxed">
                    Разбит на отдельные страницы с рамками для стыковки и нумерацией. Распечатывается на обычном домашнем принтере и склеивается скотчем.
                  </p>
                </div>
                <div className="p-4 bg-atelier-surface/40 border border-[#EFECE6] rounded-lg space-y-2">
                  <h3 className="font-bold text-brand-chocolate text-xs uppercase tracking-wider">Формат Плоттер (900 мм)</h3>
                  <p className="text-xs text-brand-graphite/80 leading-relaxed">
                    Непрерывный рулонный лист шириной 900 мм. Предназначен для печати в профессиональных копицентрах без необходимости склеивания.
                  </p>
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">3. Правило калибровки масштаба (100%)</h2>
              <p className="p-3.5 bg-rose-50/50 border border-rose-200 rounded text-xs text-rose-950 leading-relaxed">
                <strong>Критически важно:</strong> При отправке PDF на печать в настройках принтера всегда выбирайте параметр <em>«Реальный размер» (Actual size)</em> или <em>«Масштаб 100%»</em>. Ни в коем случае не используйте опции «По размеру страницы» или «Сжать».
              </p>
              <p>
                На первой странице каждой выкройки расположен <strong>контрольный квадрат 10×10 см</strong> (100×100 мм). Обязательно измерьте его физической линейкой перед вырезанием деталей изделия.
              </p>
            </section>
          </div>

          <div className="pt-6 border-t border-[#EFECE6] flex items-center justify-between text-xs text-brand-graphite/70">
            <Link href={LEGAL_CONFIG.routes.returns} className="text-brand-rose hover:text-brand-chocolate transition-colors font-medium">
              ← Правила возврата
            </Link>
            <Link href={LEGAL_CONFIG.routes.contacts} className="text-brand-rose hover:text-brand-chocolate transition-colors font-medium">
              Контакты и поддержка →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
