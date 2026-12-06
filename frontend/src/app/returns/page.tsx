import React from "react";
import Link from "next/link";
import { Metadata } from "next";
import { LEGAL_CONFIG } from "../../config/legal";

export const metadata: Metadata = {
  title: "Правила возврата",
  description: `Правила и условия возврата цифровых выкроек и товаров интернет-магазина ${LEGAL_CONFIG.brandName}.`,
};

export default function ReturnsPage() {
  return (
    <div className="bg-[#FAF8F5] min-h-screen py-12 sm:py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#EFECE6] rounded-xl p-6 sm:p-12 shadow-xs space-y-8">
          <div className="border-b border-[#EFECE6] pb-6 space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-brand-rose font-semibold">
              Защита прав потребителей • Цифровой контент
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-brand-chocolate tracking-tight">
              Правила возврата цифровых товаров
            </h1>
            <p className="text-xs text-brand-graphite/70">
              Политика возврата и рекламаций • {LEGAL_CONFIG.city}
            </p>
          </div>

          <div className="space-y-6 text-sm text-brand-graphite leading-relaxed">
            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">1. Особенности цифровых товаров</h2>
              <p>
                В соответствии с Законом {LEGAL_CONFIG.jurisdiction} «О защите прав потребителей» и международными стандартами электронной коммерции, <strong>цифровые товары надлежащего качества (электронные файлы выкроек в формате PDF) после предоставления доступа к скачиванию обмену и возврату не подлежат</strong>, так как обладают индивидуально-определенными свойствами и не могут быть возвращены обратно продавцу в исходном виде.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">2. Случаи, когда возврат возможен</h2>
              <p>
                Возврат денежных средств гарантируется в следующих исключительных ситуациях:
              </p>
              <ul className="list-disc list-inside space-y-1.5 pl-2 text-xs">
                <li><strong>Технический дефект файла:</strong> файл поврежден, не открывается программами просмотра PDF (Adobe Acrobat, Preview, браузеры), и служба поддержки не смогла предоставить исправленный файл в течение 24 часов.</li>
                <li><strong>Ошибочное двойное списание:</strong> если из-за сетевого сбоя банка за один заказ было произведено два списания.</li>
                <li><strong>Несоответствие содержимого:</strong> получен файл другой модели одежды, не совпадающий с оформленным заказом.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">3. Порядок оформления рекламации</h2>
              <p>
                Для оформления заявки на возврат направьте письмо на{" "}
                <a href={`mailto:${LEGAL_CONFIG.support.email}`} className="text-brand-rose underline hover:text-brand-chocolate">
                  {LEGAL_CONFIG.support.email}
                </a>{" "}
                с темой <em>«Возврат: Заказ [номер заказа]»</em>. Укажите дату оплаты, адрес электронной почты и подробное описание проблемы со скриншотом ошибки. Заявки рассматриваются в течение 2 рабочих дней.
              </p>
              <p className="p-3 bg-neutral-50 border border-neutral-200 rounded text-xs text-brand-graphite">
                При подтверждении возврата право доступа к скачиванию файла в личном кабинете отзывается, а средства возвращаются на ту же банковскую карту, с которой была совершена оплата, в срок от 1 до 5 банковских дней (в зависимости от банка-эмитента).
              </p>
            </section>
          </div>

          <div className="pt-6 border-t border-[#EFECE6] flex items-center justify-between text-xs text-brand-graphite/70">
            <Link href={LEGAL_CONFIG.routes.privacy} className="text-brand-rose hover:text-brand-chocolate transition-colors font-medium">
              ← Политика конфиденциальности
            </Link>
            <Link href={LEGAL_CONFIG.routes.delivery} className="text-brand-rose hover:text-brand-chocolate transition-colors font-medium">
              Цифровая доставка →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
