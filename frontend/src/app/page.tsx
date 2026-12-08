import type { Metadata } from "next";
import { HomeView, HomepageConfigState } from "./HomeView";
import { LEGAL_CONFIG } from "../config/legal";
import { Product } from "../types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: {
    absolute: `${LEGAL_CONFIG.brandName} — ВЫКРОЙКИ ОНЛАЙН • Твоя идея. Твоя форма.`,
  },
  description:
    `${LEGAL_CONFIG.brandName} — онлайн-магазин современных выкроек одежды в PDF для самостоятельного пошива. Твоя идея. Твоя форма. Точная посадка, припуски на швы 1 см, пошаговые инструкции, печать на A4 и плоттере.`,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: `${LEGAL_CONFIG.brandName} — ВЫКРОЙКИ ОНЛАЙН • Твоя идея. Твоя форма.`,
    description:
      "Купить готовые электронные выкройки одежды в PDF для самостоятельного пошива. Точная посадка, припуски на швы, форматы A4 и плоттер.",
    url: "/",
    siteName: LEGAL_CONFIG.brandName,
    locale: "ru_RU",
    type: "website",
  },
};

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function resolveServerApiBaseUrl(): string | null {
  const configured = (
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    ""
  ).trim();

  const isProdOrVercel =
    process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);

  if (configured) {
    if (
      isProdOrVercel &&
      /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(configured)
    ) {
      return null;
    }
    return configured.replace(/\/+$/, "");
  }

  // В локальной разработке допускаем 127.0.0.1:4000; в Vercel Preview/Production — никогда
  if (!isProdOrVercel) {
    return "http://127.0.0.1:4000";
  }

  return null;
}

async function loadInitialHomepageData(): Promise<{
  initialProducts: Product[] | null;
  initialHomepageConfig: HomepageConfigState | null;
}> {
  const baseUrl = resolveServerApiBaseUrl();
  if (!baseUrl) {
    return { initialProducts: null, initialHomepageConfig: null };
  }

  const [prodRes, homeRes] = await Promise.all([
    fetchJsonWithTimeout<{ success?: boolean; data?: Product[]; items?: Product[] }>(
      `${baseUrl}/api/v1/catalog/products?limit=24`
    ),
    fetchJsonWithTimeout<{ success?: boolean; data?: HomepageConfigState }>(
      `${baseUrl}/api/v1/catalog/homepage`
    ),
  ]);

  let initialProducts: Product[] | null = null;
  if (prodRes) {
    if (Array.isArray(prodRes.data)) {
      initialProducts = prodRes.data;
    } else if (Array.isArray(prodRes.items)) {
      initialProducts = prodRes.items;
    } else if (Array.isArray(prodRes)) {
      initialProducts = prodRes as unknown as Product[];
    }
  }

  const initialHomepageConfig = homeRes?.data ?? null;

  return { initialProducts, initialHomepageConfig };
}

export default async function HomePage() {
  const { initialProducts, initialHomepageConfig } = await loadInitialHomepageData();

  return (
    <HomeView
      initialProducts={initialProducts}
      initialHomepageConfig={initialHomepageConfig}
    />
  );
}
