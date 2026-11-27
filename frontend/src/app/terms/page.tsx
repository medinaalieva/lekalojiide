import React from "react";
import Link from "next/link";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Условия использования | LEKALOZHIYDE",
  description: "Пользовательское соглашение и правила использования интернет-магазина цифровых выкроек LEKALOZHIYDE.",
};

export default function TermsPage() {
  return (
    <div className="bg-[#FAF8F5] min-h-screen py-12 sm:py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#EFECE6] rounded-xl p-8 sm:p-12 shadow-xs space-y-8">
          <div className="border-b border-[#EFECE6] pb-6 space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-brand-rose font-semibold">
              Правовая информация • Кыргызская Республика
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-brand-chocolate tracking-tight">
              Условия использования сервиса
            </h1>
            <p className="text-xs text-brand-graphite/70">
              Редакция от 27 ноября 2026 года • г. Бишкек
            </p>
          </div>

          <div className="space-y-6 text-sm text-brand-graphite leading-relaxed">
            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">1. Общие положения</h2>
              <p>
                Настоящее Пользовательское соглашение (далее — «Соглашение») регулирует отношения между интернет-магазином цифровых выкроек <strong>LEKALOZHIYDE</strong> (далее — «Продавец») и физическим или юридическим лицом, использующим сайт и приобретающим цифровой контент (далее — «Пользователь»).
              </p>
              <p>
                Использование сайта, оформление заказов и регистрация учетной записи означают полное и безоговорочное принятие Пользователем условий настоящего Соглашения.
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
                Все лекала, чертежи, конструкции, фотографии, тексты и 3D-модели, размещенные на сайте LEKALOZHIYDE, являются объектами интеллектуальной собственности, охраняемыми законодательством Кыргызской Республики и международными соглашениями.
              </p>
              <ul className="list-disc list-inside space-y-1.5 pl-2 text-xs">
                <li>Запрещается перепродажа, тиражирование и публичное распространение электронных PDF-файлов.</li>
                <li>Разрешается пошив изделий по выкройкам как для себя, так и на заказ или для реализации готовых сшитых изделий.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="font-serif text-lg font-bold text-brand-chocolate">4. Законодательство и юрисдикция</h2>
              <p className="p-3 bg-amber-50/70 border border-amber-200 rounded text-xs text-amber-900">
                <strong>Юридическая пометка для владельца (Адилет):</strong> Настоящие положения подлежат регулированию Гражданским кодексом Кыргызской Республики и Законом КР «Об электронной торговле». Споры разрешаются в судебных органах г. Бишкек.
              </p>
            </section>
          </div>

          <div className="pt-6 border-t border-[#EFECE6] flex items-center justify-between text-xs text-brand-graphite/70">
            <Link href="/" className="text-brand-rose hover:text-brand-chocolate transition-colors font-medium">
              ← Вернуться на главную
            </Link>
            <Link href="/privacy" className="text-brand-rose hover:text-brand-chocolate transition-colors font-medium">
              Политика конфиденциальности →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
