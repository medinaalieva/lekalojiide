import "./globals.css";
import type { Metadata } from "next";
import { Playfair_Display, Inter } from "next/font/google";
import { Navbar } from "../components/layout/Navbar";
import { Footer } from "../components/layout/Footer";
import { AuthProvider } from "../lib/auth-context";
import { CartProvider } from "../lib/cart-context";
import { LEGAL_CONFIG } from "../config/legal";

const playfair = Playfair_Display({
  subsets: ["latin", "cyrillic"],
  variable: "--font-playfair",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

const inter = Inter({
  subsets: ["latin", "cyrillic"],
  variable: "--font-inter",
  display: "swap",
  weight: ["300", "400", "500", "600", "700"],
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "https://lekalojiide.vercel.app");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${LEGAL_CONFIG.brandName} — ВЫКРОЙКИ ОНЛАЙН • Твоя идея. Твоя форма.`,
    template: `%s | ${LEGAL_CONFIG.brandName}`,
  },
  description:
    `${LEGAL_CONFIG.brandName} — онлайн-магазин современных выкроек одежды в PDF для самостоятельного пошива. Твоя идея. Твоя форма. Выкройки с припусками на швы, подробные инструкции, форматы A4 и плоттер. Оплата в KGS (сом).`,
  keywords: [
    LEGAL_CONFIG.brandName,
    "выкройки онлайн",
    "выкройки",
    "выкройки одежды",
    "цифровые выкройки PDF",
    "купить выкройки",
    "лекала женской одежды",
    "выкройки платьев",
    "выкройки Бишкек",
    "выкройки Кыргызстан",
    "Твоя идея. Твоя форма.",
  ],
  authors: [{ name: LEGAL_CONFIG.brandName }],
  creator: LEGAL_CONFIG.brandName,
  publisher: LEGAL_CONFIG.brandName,
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: "website",
    locale: "ru_RU",
    url: siteUrl,
    siteName: LEGAL_CONFIG.brandName,
    title: `${LEGAL_CONFIG.brandName} — ВЫКРОЙКИ ОНЛАЙН • Твоя идея. Твоя форма.`,
    description:
      "Онлайн-магазин современных выкроек одежды в PDF для самостоятельного пошива. Твоя идея. Твоя форма. Точный крой, припуски на швы, форматы A4 и плоттер.",
  },
  twitter: {
    card: "summary_large_image",
    title: `${LEGAL_CONFIG.brandName} — ВЫКРОЙКИ ОНЛАЙН`,
    description:
      "Современные выкройки одежды в PDF для самостоятельного пошива. Твоя идея. Твоя форма.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru" className={`${playfair.variable} ${inter.variable}`}>
      <body className="antialiased flex flex-col min-h-screen text-brand-graphite bg-white selection:bg-brand-ivory selection:text-brand-chocolate">
        <AuthProvider>
          <CartProvider>
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
