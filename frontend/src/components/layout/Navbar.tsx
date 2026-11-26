"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingBag, User, Menu, X, Search } from "lucide-react";
import { useAuth } from "../../lib/auth-context";
import { useCart } from "../../lib/cart-context";
import { Logo } from "../ui/Logo";

export function Navbar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { itemsCount } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [currentSearch, setCurrentSearch] = useState<string>("");
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Sync current query string on mount, navigation and popstate
  useEffect(() => {
    function updateSearch() {
      if (typeof window !== "undefined") {
        setCurrentSearch(window.location.search);
      }
    }
    updateSearch();
    window.addEventListener("popstate", updateSearch);
    return () => window.removeEventListener("popstate", updateSearch);
  }, [pathname]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
  }, [pathname]);

  // Determine active link based on pathname & query parameters
  const isLinkActive = (href: string) => {
    if (href === "/") {
      return pathname === "/";
    }
    const sp = new URLSearchParams(currentSearch);
    const currentCategory = sp.get("categorySlug") || sp.get("category") || "";
    const isNew = sp.get("isNew") === "true";
    const isBestseller = sp.get("isBestseller") === "true";

    if (href === "/catalog") {
      return pathname === "/catalog" && !currentCategory && !isNew && !isBestseller;
    }
    if (href.includes("categorySlug=platya") || href.includes("categorySlug=plate")) {
      return (
        pathname === "/catalog" &&
        (currentCategory === "platya" || currentCategory === "plate")
      );
    }
    if (href.includes("isNew=true")) {
      return pathname === "/catalog" && isNew;
    }
    if (href.includes("isBestseller=true")) {
      return pathname === "/catalog" && isBestseller;
    }
    if (href === "/cart") {
      return pathname === "/cart";
    }
    return pathname === href;
  };

  const navLinks = [
    { href: "/", label: "Главная", testId: "nav-home" },
    { href: "/catalog", label: "Каталог", testId: "nav-catalog" },
    { href: "/catalog?categorySlug=platya", label: "Платья", testId: "nav-dresses" },
    { href: "/catalog", label: "Все выкройки", testId: "nav-all-patterns" },
    { href: "/catalog?isNew=true", label: "Новинки", testId: "nav-new" },
    { href: "/catalog?isBestseller=true", label: "Бестселлеры", testId: "nav-bestsellers" },
  ];

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-[#EFECE6] transition-all overflow-hidden">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-[72px] sm:h-20">
          {/* Logo with Brandbook mark, title and descriptor */}
          <div className="shrink min-w-0 py-1">
            <div className="sm:hidden">
              <Logo variant="horizontal" size="sm" />
            </div>
            <div className="hidden sm:block">
              <Logo variant="horizontal" size="md" />
            </div>
          </div>

          {/* Desktop Navigation - Clean, quiet typography */}
          <nav className="hidden md:flex items-center space-x-5 lg:space-x-7">
            {navLinks.map((link, idx) => {
              const active = isLinkActive(link.href);
              return (
                <Link
                  key={`${link.testId}-${idx}`}
                  href={link.href}
                  data-testid={link.testId}
                  onClick={() => {
                    if (link.href.includes("?")) {
                      setCurrentSearch(link.href.slice(link.href.indexOf("?")));
                    } else {
                      setCurrentSearch("");
                    }
                  }}
                  className={`text-[13px] lg:text-sm transition-colors whitespace-nowrap py-1 ${
                    active
                      ? "text-brand-chocolate font-medium border-b border-brand-chocolate"
                      : "text-brand-graphite/80 hover:text-brand-chocolate font-normal"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Action Icons */}
          <div className="flex items-center space-x-1 sm:space-x-2 shrink-0">
            {/* Quick Search Button */}
            <Link
              href="/catalog"
              data-testid="nav-search"
              className="hidden sm:inline-flex p-2 text-brand-graphite/80 hover:text-brand-chocolate hover:bg-neutral-100/60 transition-colors rounded-xs"
              aria-label="Поиск по каталогу"
              title="Поиск выкроек"
            >
              <Search className="w-[18px] h-[18px] stroke-[1.5]" />
            </Link>

            {/* Cart Link */}
            <Link
              href="/cart"
              data-testid="nav-cart"
              className={`relative p-2 transition-colors rounded-xs hover:bg-neutral-100/60 ${
                pathname === "/cart"
                  ? "text-brand-rose"
                  : "text-brand-graphite/80 hover:text-brand-chocolate"
              }`}
              aria-label="Корзина"
              title="Корзина"
            >
              <ShoppingBag className="w-[18px] h-[18px] stroke-[1.5]" />
              {itemsCount > 0 && (
                <span className="absolute top-1 right-1 flex items-center justify-center w-4 h-4 text-[10px] font-medium text-white bg-brand-rose rounded-full">
                  {itemsCount}
                </span>
              )}
            </Link>

            {/* Auth / Cabinet */}
            {user ? (
              <div className="relative group hidden sm:block" ref={userMenuRef}>
                <button
                  type="button"
                  data-testid="nav-auth-user"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  className="flex items-center space-x-1.5 text-xs sm:text-sm text-brand-graphite/90 hover:text-brand-chocolate py-1.5 px-2.5 rounded-xs hover:bg-neutral-100/60 focus:outline-none transition-colors"
                  aria-expanded={userMenuOpen}
                  aria-label="Личный кабинет"
                >
                  <User className="w-4 h-4 stroke-[1.5]" />
                  <span className="font-normal truncate max-w-[120px]">
                    {user?.firstName || user?.email?.split("@")?.[0] || "Кабинет"}
                  </span>
                </button>

                {/* Dropdown Menu */}
                <div
                  className={`absolute right-0 top-full pt-1.5 w-52 animate-in fade-in z-50 ${
                    userMenuOpen ? "block" : "hidden md:group-hover:block"
                  }`}
                >
                  <div className="bg-white border border-[#EAE5DC] rounded-xs shadow-sm py-1.5 text-xs">
                    {user.role === "ADMIN" && (
                      <Link
                        href="/admin"
                        onClick={() => setUserMenuOpen(false)}
                        className="block px-4 py-2 text-brand-chocolate bg-[#FAF7F2] hover:bg-[#F3EFE7] font-medium border-b border-[#EAE5DC]"
                      >
                        ⚙️ Панель администратора
                      </Link>
                    )}
                    <Link
                      href="/cabinet"
                      onClick={() => setUserMenuOpen(false)}
                      className="block px-4 py-2 text-brand-graphite hover:bg-[#FAF8F5] transition-colors"
                    >
                      Личный кабинет
                    </Link>
                    <Link
                      href="/cabinet/library"
                      onClick={() => setUserMenuOpen(false)}
                      className="block px-4 py-2 text-brand-graphite hover:bg-[#FAF8F5] transition-colors"
                    >
                      Купленные выкройки
                    </Link>
                    <Link
                      href="/cabinet/downloads"
                      onClick={() => setUserMenuOpen(false)}
                      className="block px-4 py-2 text-brand-graphite hover:bg-[#FAF8F5] transition-colors"
                    >
                      Центр скачивания PDF
                    </Link>
                    <hr className="my-1 border-[#EAE5DC]" />
                    <button
                      onClick={() => {
                        setUserMenuOpen(false);
                        logout();
                      }}
                      className="block w-full text-left px-4 py-2 text-red-600 hover:bg-red-50/50 transition-colors"
                    >
                      Выйти
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <Link
                href="/login"
                data-testid="nav-login"
                className="hidden sm:inline-flex items-center space-x-1.5 text-xs sm:text-sm text-brand-graphite/90 hover:text-brand-chocolate py-1.5 px-2.5 rounded-xs hover:bg-neutral-100/60 transition-colors"
                title="Войти в личный кабинет"
              >
                <User className="w-4 h-4 stroke-[1.5]" />
                <span className="font-normal">Войти</span>
              </Link>
            )}

            {/* Mobile Hamburger Button */}
            <button
              type="button"
              data-testid="nav-mobile-toggle"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden p-2 text-brand-graphite hover:text-brand-chocolate hover:bg-neutral-100/60 rounded-xs transition-colors"
              aria-label="Меню"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5 stroke-[1.5]" /> : <Menu className="w-5 h-5 stroke-[1.5]" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-b border-[#EFECE6] px-4 pt-3 pb-6 space-y-1 animate-in fade-in">
          {navLinks.map((link, idx) => {
            const active = isLinkActive(link.href);
            return (
              <Link
                key={`mobile-${link.testId}-${idx}`}
                href={link.href}
                data-testid={`mobile-${link.testId}`}
                onClick={() => setMobileMenuOpen(false)}
                className={`block text-sm py-2.5 border-b border-[#F0ECE5] ${
                  active ? "text-brand-chocolate font-medium" : "text-brand-graphite/85"
                }`}
              >
                {link.label}
              </Link>
            );
          })}

          <Link
            href="/cart"
            data-testid="nav-mobile-cart"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center justify-between text-sm text-brand-graphite/85 py-2.5 border-b border-[#F0ECE5]"
          >
            <span>Корзина</span>
            {itemsCount > 0 && (
              <span className="px-2 py-0.5 text-xs font-medium text-white bg-brand-rose rounded-full">
                {itemsCount}
              </span>
            )}
          </Link>

          {user ? (
            <div className="pt-3 space-y-1">
              <div className="text-xs text-[#8C7E75] pb-1">
                Личный кабинет ({user.email})
              </div>
              {user.role === "ADMIN" && (
                <Link
                  href="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-sm text-brand-chocolate bg-[#FAF7F2] px-3 py-2 rounded-xs font-medium border border-[#EAE5DC]"
                >
                  ⚙️ Панель администратора
                </Link>
              )}
              <Link
                href="/cabinet/library"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-sm text-brand-graphite py-2 border-b border-[#F0ECE5]"
              >
                Мои выкройки
              </Link>
              <Link
                href="/cabinet/downloads"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-sm text-brand-graphite py-2 border-b border-[#F0ECE5]"
              >
                Центр скачивания PDF
              </Link>
              <button
                onClick={() => {
                  logout();
                  setMobileMenuOpen(false);
                }}
                className="block w-full text-left text-sm text-red-600 py-2.5 font-normal"
              >
                Выйти из профиля
              </button>
            </div>
          ) : (
            <div className="pt-4">
              <Link
                href="/login"
                data-testid="nav-mobile-login"
                onClick={() => setMobileMenuOpen(false)}
                className="block w-full text-center py-2.5 bg-brand-rose hover:bg-brand-roseHover text-white rounded-xs text-sm font-medium transition-colors"
              >
                Войти в аккаунт
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
