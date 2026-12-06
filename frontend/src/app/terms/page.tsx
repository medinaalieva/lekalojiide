import React from "react";
import Link from "next/link";
import { Metadata } from "next";
import { LEGAL_CONFIG } from "../../config/legal";

export const metadata: Metadata = {
  title: "Условия использования",
  description: `Пользовательское соглашение и правила использования интернет-магазина цифровых выкроек ${LEGAL_CONFIG.brandName}.`,
};

export default function TermsPage() {
  return (
    <div className="bg-[#FAF8F5] min-h-screen py-12 sm:py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#EFECE6] rounded-xl p-6 sm:p-12 shadow-xs space-y-8">
          <div className="border-b border-[#EFECE6] pb-6 space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-brand-rose font-semibold">
              Правовая информация • {LEGAL_CONFIG.jurisdiction}
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-brand-chocolate tracking-tight">
              Условия использования сервиса
            </h1>
            <p className="text-xs text-brand-graphite/70">
              Редакция от 27 ноября 2026 года • {LEGAL_CONFIG.city}
            </p>
          </div>

          <div className="space-y-6 text-sm text-brand-graphite leading-relaxed">
            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">1. Общие положения</h2>
              <p>
                Настоящее Пользовательское соглашение (далее — «Соглашение») регулирует отношения между интернет-магазином цифровых выкроек <strong>{LEGAL_CONFIG.brandName}</strong> (далее — «Продавец») и физическим или юридическим лицом, использующим сайт и приобретающим цифровой контент (далее — «Пользователь»).
              </p>
              <p>
                Использование сайта, оформление заказов и регистрация учетной записи означают принятие Пользователем условий настоящего Соглашения,{" "}
                <Link href={LEGAL_CONFIG.routes.privacy} className="text-brand-rose underline hover:text-brand-chocolate">
                  Политики конфиденциальности
                </Link>{" "}
                и{" "}
                <Link href={LEGAL_CONFIG.routes.returns} className="text-brand-rose underline hover:text-brand-chocolate">
                  Правил возврата цифровых товаров
                </Link>
                .
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">2. Предмет соглашения</h2>
              <p>
                Продавец предоставляет Пользователю право доступа к цифровым выкройкам одежды в формате PDF (для домашней печати А4 и плоттерной рулонной печати), а также сопутствующим техническим инструкциям и 3D-визуализациям для личного некоммерческого или мелкосерийного использования.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">3. Интеллектуальная собственность</h2>
              <p>
                Все лекала, чертежи, конструкции, фотографии, тексты и 3D-модели, размещенные на сайте {LEGAL_CONFIG.brandName}, являются объектами интеллектуальной собственности, охраняемыми законодательством {LEGAL_CONFIG.jurisdiction} и международными соглашениями.
              </p>
              <ul className="list-disc list-inside space-y-1.5 pl-2 text-xs">
                <li>Запрещается перепродажа, тиражирование и публичное распространение электронных PDF-файлов.</li>
                <li>Разрешается пошив изделий по выкройкам как для себя, так и на заказ или для реализации готовых сшитых изделий.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">4. Законодательство и реквизиты продавца</h2>
              <p>
                Настоящие положения регулируются законодательством {LEGAL_CONFIG.jurisdiction}. Актуальные контактные данные и сведения о продавце публикуются на странице{" "}
                <Link href={LEGAL_CONFIG.routes.contacts} className="text-brand-rose underline hover:text-brand-chocolate">
                  Контакты и реквизиты
                </Link>{" "}
                ({LEGAL_CONFIG.seller.legalName}).
              </p>
            </section>
          </div>

          <div className="pt-6 border-t border-[#EFECE6] flex items-center justify-between text-xs text-brand-graphite/70">
            <Link href="/" className="text-brand-rose hover:text-brand-chocolate transition-colors font-medium">
              ← Вернуться на главную
            </Link>
            <Link href={LEGAL_CONFIG.routes.privacy} className="text-brand-rose hover:text-brand-chocolate transition-colors font-medium">
              Политика конфиденциальности →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
