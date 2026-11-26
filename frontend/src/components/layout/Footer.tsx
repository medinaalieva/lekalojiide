import React from "react";
import Link from "next/link";
import { ShieldCheck, Download, Scissors, BookOpen } from "lucide-react";
import { Logo } from "../ui/Logo";

export function Footer() {
  return (
    <footer className="bg-[#FAF8F5] text-brand-graphite mt-auto border-t border-[#EFECE6]">
      {/* 1. Value props banner - Clean, light & minimal */}
      <div className="border-b border-[#EFECE6] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
            <div className="flex items-start space-x-3.5">
              <Download className="w-5 h-5 text-brand-rose shrink-0 mt-0.5 stroke-[1.5]" />
              <div>
                <h4 className="font-sans font-medium text-xs tracking-wider uppercase text-brand-chocolate">
                  Мгновенный доступ
                </h4>
                <p className="text-xs text-brand-graphite/80 mt-1 leading-relaxed">
                  PDF-файлы для печати A4 и плоттера доступны в личном кабинете сразу после оплаты.
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3.5">
              <Scissors className="w-5 h-5 text-brand-rose shrink-0 mt-0.5 stroke-[1.5]" />
              <div>
                <h4 className="font-sans font-medium text-xs tracking-wider uppercase text-brand-chocolate">
                  Точная посадка
                </h4>
                <p className="text-xs text-brand-graphite/80 mt-1 leading-relaxed">
                  Профессиональные лекала с припусками на швы и точной градацией размеров 40–60.
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3.5">
              <ShieldCheck className="w-5 h-5 text-brand-rose shrink-0 mt-0.5 stroke-[1.5]" />
              <div>
                <h4 className="font-sans font-medium text-xs tracking-wider uppercase text-brand-chocolate">
                  Оплата в сомах (KGS)
                </h4>
                <p className="text-xs text-brand-graphite/80 mt-1 leading-relaxed">
                  Безопасный приём платежей через платёжные шлюзы Кыргызстана и банковские карты.
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3.5">
              <BookOpen className="w-5 h-5 text-brand-rose shrink-0 mt-0.5 stroke-[1.5]" />
              <div>
                <h4 className="font-sans font-medium text-xs tracking-wider uppercase text-brand-chocolate">
                  Пошаговый гид
                </h4>
                <p className="text-xs text-brand-graphite/80 mt-1 leading-relaxed">
                  К каждому изделию прилагается подробная инструкция по пошиву и сборке листов.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Main footer links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 lg:gap-12">
          {/* Brand info */}
          <div className="space-y-4">
            <Logo variant="horizontal" size="md" withSlogan />
            <p className="text-xs text-brand-graphite/75 leading-relaxed max-w-xs pt-1">
              Онлайн-магазин современных выкроек одежды для самостоятельного пошива. Понятные выкройки, аккуратные материалы и безупречный цифровой опыт.
            </p>
          </div>

          {/* Catalog links */}
          <div>
            <h5 className="text-xs font-semibold uppercase tracking-wider text-brand-chocolate mb-3.5">
              Каталог
            </h5>
            <ul className="space-y-2 text-[13px] text-brand-graphite/80">
              <li>
                <Link href="/catalog" className="hover:text-brand-chocolate transition-colors">
                  Все выкройки
                </Link>
              </li>
              <li>
                <Link href="/catalog?categorySlug=platya" className="hover:text-brand-chocolate transition-colors">
                  Платья и сарафаны
                </Link>
              </li>
              <li>
                <Link href="/catalog?categorySlug=yubki" className="hover:text-brand-chocolate transition-colors">
                  Юбки
                </Link>
              </li>
              <li>
                <Link href="/catalog?categorySlug=bryuki-shorty" className="hover:text-brand-chocolate transition-colors">
                  Брюки и шорты
                </Link>
              </li>
              <li>
                <Link href="/catalog?categorySlug=bluzy" className="hover:text-brand-chocolate transition-colors">
                  Блузки и топы
                </Link>
              </li>
              <li>
                <Link href="/catalog?categorySlug=zhakety-verkhnyaya-odezhda" className="hover:text-brand-chocolate transition-colors">
                  Жакеты и пальто
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer links */}
          <div>
            <h5 className="text-xs font-semibold uppercase tracking-wider text-brand-chocolate mb-3.5">
              Покупателям
            </h5>
            <ul className="space-y-2 text-[13px] text-brand-graphite/80">
              <li>
                <Link href="/cabinet" className="hover:text-brand-chocolate transition-colors">
                  Личный кабинет
                </Link>
              </li>
              <li>
                <Link href="/cabinet/library" className="hover:text-brand-chocolate transition-colors">
                  Моя библиотека выкроек
                </Link>
              </li>
              <li>
                <Link href="/cabinet/downloads" className="hover:text-brand-chocolate transition-colors">
                  Центр скачивания PDF
                </Link>
              </li>
              <li>
                <Link href="/cart" className="hover:text-brand-chocolate transition-colors">
                  Корзина заказа
                </Link>
              </li>
            </ul>
          </div>

          {/* Technical Info */}
          <div>
            <h5 className="text-xs font-semibold uppercase tracking-wider text-brand-chocolate mb-3.5">
              Стандарты и форматы
            </h5>
            <ul className="space-y-2 text-[13px] text-brand-graphite/80">
              <li>
                <span>Валюта расчётов: KGS (сом)</span>
              </li>
              <li>
                <span>Бишкек, Кыргызская Республика</span>
              </li>
              <li>
                <span>Форматы: A4 / Плоттер (600 / 900 мм)</span>
              </li>
              <li>
                <span>Припуски 1 см заложены во всех выкройках</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom copyright line */}
        <div className="mt-12 pt-6 border-t border-[#EAE5DC] flex flex-col sm:flex-row items-center justify-between text-xs text-brand-graphite/60">
          <p>© {new Date().getFullYear()} LEKALOZHIYDE. Все права защищены.</p>
          <p className="mt-2 sm:mt-0 italic font-serif text-brand-chocolate/80" style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}>
            Твоя идея. Твоя форма.
          </p>
        </div>
      </div>
    </footer>
  );
}
