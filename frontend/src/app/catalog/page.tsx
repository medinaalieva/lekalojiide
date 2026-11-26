import type { Metadata } from "next";
import { CatalogView } from "./CatalogView";

export const metadata: Metadata = {
  title: "Каталог цифровых выкроек одежды в PDF — LEKALOZHIYDE",
  description:
    "Большой каталог электронных выкроек одежды от LEKALOZHIYDE. Выкройки платьев, юбок, брюк, жакетов и верхней одежды. Удобный выбор ростовки, размера и формата печати A4/плоттер. Оплата в сомах (KGS).",
  alternates: {
    canonical: "/catalog",
  },
  openGraph: {
    title: "Каталог цифровых выкроек одежды — LEKALOZHIYDE",
    description:
      "Электронные выкройки платьев, юбок, брюк и жакетов в формате PDF для печати на бытовом принтере и плоттере.",
    url: "/catalog",
    siteName: "LEKALOZHIYDE",
    locale: "ru_RU",
    type: "website",
  },
};

export default function CatalogPage() {
  return <CatalogView />;
}
