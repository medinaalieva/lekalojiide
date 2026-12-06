import type { Metadata } from "next";
import { HomeView } from "./HomeView";
import { LEGAL_CONFIG } from "../config/legal";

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

export default function HomePage() {
  return <HomeView />;
}
