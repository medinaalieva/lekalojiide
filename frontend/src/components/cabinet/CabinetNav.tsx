"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { User, BookOpen, Download, Scissors, Ruler } from "lucide-react";
import { useAuth } from "../../lib/auth-context";

export function CabinetNav() {
  const pathname = usePathname();
  const { user } = useAuth();

  const tabs = [
    { href: "/cabinet", label: "Обзор и заказы", icon: User, exact: true },
    { href: "/cabinet/library", label: "Библиотека выкроек", icon: BookOpen, exact: false },
    { href: "/cabinet/downloads", label: "Центр скачивания PDF", icon: Download, exact: false },
    { href: "/cabinet/measurements", label: "Мои мерки", icon: Ruler, exact: false },
  ];

  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EAE4DC]">
      <nav className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none" aria-label="Разделы кабинета">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.exact ? pathname === tab.href : pathname?.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`inline-flex items-center space-x-2 px-4 py-2 rounded-full text-xs font-medium whitespace-nowrap transition-all border ${
                active
                  ? "bg-brand-chocolate text-white border-brand-chocolate shadow-2xs"
                  : "bg-white text-brand-graphite border-[#EAE4DC] hover:border-brand-chocolate/50"
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? "text-brand-beige" : "text-brand-rose"}`} />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>

      {user?.role === "ADMIN" && (
        <div className="flex items-center gap-2">
          <Link
            href="/admin/constructor"
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-[#EAE4DC] text-brand-chocolate hover:border-brand-rose transition-colors"
          >
            <Scissors className="w-3.5 h-3.5 text-brand-rose" />
            <span>Конструктор</span>
          </Link>
          <Link
            href="/admin/measurements"
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-[#EAE4DC] text-brand-chocolate hover:border-brand-rose transition-colors"
          >
            <Ruler className="w-3.5 h-3.5 text-brand-rose" />
            <span>Мерки</span>
          </Link>
        </div>
      )}
    </div>
  );
}
