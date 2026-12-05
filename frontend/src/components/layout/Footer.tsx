import React from "react";
import Link from "next/link";
import { ShieldCheck, Download, Ruler, Layers } from "lucide-react";
import { Logo } from "../ui/Logo";

export function Footer() {
  return (
    <footer className="bg-[#FAF8F5] text-brand-graphite mt-auto border-t border-[#EAE4DC]">
      {/* 1. Platform Value Props Strip */}
      <div className="border-b border-[#EAE4DC] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-11">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
            <div className="flex items-start space-x-3.5">
              <div className="w-9 h-9 rounded-full bg-[#FAF8F5] border border-[#EAE4DC] flex items-center justify-center shrink-0">
                <Ruler className="w-4 h-4 text-brand-rose stroke-[1.6]" />
              </div>
              <div>
                <h4 className="font-sans font-semibold text-xs tracking-wider uppercase text-brand-chocolate">
                  Точная посадка
                </h4>
                <p className="text-xs text-brand-graphite/75 mt-1 leading-relaxed">
                  Лекала с припусками, градацией 40–60 и поддержкой индивидуальных мерок.
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3.5">
              <div className="w-9 h-9 rounded-full bg-[#FAF8F5] border border-[#EAE4DC] flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4 text-brand-rose stroke-[1.6]" />
              </div>
              <div>
                <h4 className="font-sans font-semibold text-xs tracking-wider uppercase text-brand-chocolate">
                  2D-чертежи и 3D-примерка
                </h4>
                <p className="text-xs text-brand-graphite/75 mt-1 leading-relaxed">
                  Профессиональная конструкторская база, проверка объёмов и аккуратная геометрия деталей.
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3.5">
              <div className="w-9 h-9 rounded-full bg-[#FAF8F5] border border-[#EAE4DC] flex items-center justify-center shrink-0">
                <Download className="w-4 h-4 text-brand-rose stroke-[1.6]" />
              </div>
              <div>
                <h4 className="font-sans font-semibold text-xs tracking-wider uppercase text-brand-chocolate">
                  PDF A4, плоттер и DXF
                </h4>
                <p className="text-xs text-brand-graphite/75 mt-1 leading-relaxed">
                  Мгновенный доступ в личной библиотеке сразу после оплаты с инструкцией по сборке.
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3.5">
              <div className="w-9 h-9 rounded-full bg-[#FAF8F5] border border-[#EAE4DC] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-brand-rose stroke-[1.6]" />
              </div>
              <div>
                <h4 className="font-sans font-semibold text-xs tracking-wider uppercase text-brand-chocolate">
                  Оплата в сомах (KGS)
                </h4>
                <p className="text-xs text-brand-graphite/75 mt-1 leading-relaxed">
                  Безопасная оплата и бессрочное хранение всех купленных выкроек в личном кабинете.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 lg:gap-12">
          {/* Brand info */}
          <div className="space-y-4">
            <Logo variant="horizontal" size="md" withSlogan />
            <p className="text-xs text-brand-graphite/75 leading-relaxed max-w-xs pt-1">
              Современная платформа цифровых выкроек и онлайн-конструирования одежды. Готовые PDF-модели, точная посадка и удобная личная библиотека.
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
                <Link href="/#how-it-works" className="hover:text-brand-chocolate transition-colors">
                  Как работает платформа
                </Link>
              </li>
              <li>
                <Link href="/delivery" className="hover:text-brand-chocolate transition-colors">
                  Инструкция по печати A4/Плоттер
                </Link>
              </li>
              <li>
                <Link href="/returns" className="hover:text-brand-chocolate transition-colors">
                  Правила возврата цифровых товаров
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal and Support Info */}
          <div>
            <h5 className="text-xs font-semibold uppercase tracking-wider text-brand-chocolate mb-3.5">
              Информация и поддержка
            </h5>
            <ul className="space-y-2 text-[13px] text-brand-graphite/80">
              <li>
                <Link href="/terms" className="hover:text-brand-chocolate transition-colors">
                  Публичная оферта и условия
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-brand-chocolate transition-colors">
                  Политика конфиденциальности
                </Link>
              </li>
              <li>
                <Link href="/contacts" className="hover:text-brand-chocolate transition-colors">
                  Контакты и реквизиты
                </Link>
              </li>
              <li className="pt-2 text-xs text-brand-graphite/60">
                <span>Валюта расчётов: KGS (сом)</span>
              </li>
              <li className="text-xs text-brand-graphite/60">
                <span>г. Бишкек, Кыргызстан</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom copyright line */}
        <div className="mt-12 pt-6 border-t border-[#E6DFD6] flex flex-col md:flex-row items-center justify-between text-xs text-brand-graphite/65 gap-4">
          <p>© {new Date().getFullYear()} LEKALO ZHIIDE. Все права защищены.</p>
          <div className="flex flex-wrap justify-center gap-4 text-xs text-brand-graphite/75">
            <Link href="/terms" className="hover:text-brand-chocolate transition-colors">
              Оферта
            </Link>
            <Link href="/privacy" className="hover:text-brand-chocolate transition-colors">
              Конфиденциальность
            </Link>
            <Link href="/returns" className="hover:text-brand-chocolate transition-colors">
              Возврат
            </Link>
            <Link href="/delivery" className="hover:text-brand-chocolate transition-colors">
              Доставка
            </Link>
            <Link href="/contacts" className="hover:text-brand-chocolate transition-colors">
              Контакты
            </Link>
          </div>
          <p
            className="italic font-serif text-brand-chocolate/80"
            style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
          >
            Твоя идея. Твоя форма.
          </p>
        </div>
      </div>
    </footer>
  );
}
