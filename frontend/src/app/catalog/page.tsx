import type { Metadata } from "next";
import { CatalogView } from "./CatalogView";
import { LEGAL_CONFIG } from "../../config/legal";

export const metadata: Metadata = {
  title: "Каталог цифровых выкроек одежды в PDF",
  description:
    `Большой каталог электронных выкроек одежды от ${LEGAL_CONFIG.brandName}. Выкройки платьев, юбок, брюк, жакетов и верхней одежды. Удобный выбор ростовки, размера и формата печати A4/плоттер. Оплата в сомах (KGS).`,
  alternates: {
    canonical: "/catalog",
  },
  openGraph: {
    title: `Каталог цифровых выкроек одежды — ${LEGAL_CONFIG.brandName}`,
    description:
      "Электронные выкройки платьев, юбок, брюк и жакетов в формате PDF для печати на бытовом принтере и плоттере.",
    url: "/catalog",
    siteName: LEGAL_CONFIG.brandName,
    locale: "ru_RU",
    type: "website",
  },
};

export default function CatalogPage() {
  return <CatalogView />;
}
