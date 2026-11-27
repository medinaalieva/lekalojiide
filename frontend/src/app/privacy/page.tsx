import React from "react";
import Link from "next/link";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Политика конфиденциальности | LEKALOZHIYDE",
  description: "Политика конфиденциальности и правила обработки персональных данных в интернет-магазине LEKALOZHIYDE.",
};

export default function PrivacyPage() {
  return (
    <div className="bg-[#FAF8F5] min-h-screen py-12 sm:py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#EFECE6] rounded-xl p-8 sm:p-12 shadow-xs space-y-8">
          <div className="border-b border-[#EFECE6] pb-6 space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-brand-rose font-semibold">
              Защита данных • Закон КР «Об информации персонального характера»
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-brand-chocolate tracking-tight">
              Политика конфиденциальности
            </h1>
            <p className="text-xs text-brand-graphite/70">
              Действует с 27 ноября 2026 года • г. Бишкек
            </p>
          </div>

          <div className="space-y-6 text-sm text-brand-graphite leading-relaxed">
            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">1. Какие данные мы собираем</h2>
              <p>
                Для оформления заказов, предоставления доступа к цифровым выкройкам и направления уведомлений мы собираем следующие данные:
              </p>
              <ul className="list-disc list-inside space-y-1 pl-2 text-xs">
                <li>Имя и фамилия покупателя;</li>
                <li>Адрес электронной почты (для доставки ссылок на выкройки и чеков);</li>
                <li>Номер телефона (опционально, для сервисных уведомлений);</li>
                <li>Технические данные: IP-адрес, cookie-файлы, логи скачивания PDF.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">2. Безопасность и хранение платежных данных</h2>
              <p>
                <strong>LEKALOZHIYDE не собирает и не хранит данные банковских карт.</strong> Все платежные операции осуществляются на защищенных страницах лицензированных банковских провайдеров (Freedom Pay, банки-эквайеры КР), сертифицированных по стандарту PCI DSS Level 1.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">3. Использование файлов cookie и логов скачиваний</h2>
              <p>
                Файлы cookie используются для сохранения авторизованной сессии в личном кабинете. Логирование скачиваний (`DownloadLog`) осуществляется исключительно для контроля соблюдения условий лицензии и защиты авторских прав конструктора.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">4. Права субъекта персональных данных</h2>
              <p>
                Пользователь вправе запросить выгрузку своих персональных данных либо потребовать их удаления, направив запрос на адрес <code>admin@lekalojiide.com</code>.
              </p>
            </section>
          </div>

          <div className="pt-6 border-t border-[#EFECE6] flex items-center justify-between text-xs text-brand-graphite/70">
            <Link href="/terms" className="text-brand-rose hover:text-brand-chocolate transition-colors font-medium">
              ← Условия использования
            </Link>
            <Link href="/returns" className="text-brand-rose hover:text-brand-chocolate transition-colors font-medium">
              Правила возврата →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
