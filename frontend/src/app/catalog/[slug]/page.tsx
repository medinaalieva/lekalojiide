import { Metadata } from "next";
import { notFound } from "next/navigation";
import ProductDetailView from "./ProductDetailView";
import { Product } from "../../../types";
import { LEGAL_CONFIG } from "../../../config/legal";
import { resolvePublicSiteUrl } from "../../../lib/site-url";

export const dynamic = "force-dynamic";

interface PageProps {
  params: { slug: string };
}

function resolveServerApiBaseUrl(): string | null {
  const internalUrl = process.env.INTERNAL_API_URL?.trim();
  if (internalUrl) return internalUrl.replace(/\/+$/, "");

  const publicApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (publicApiUrl) return publicApiUrl.replace(/\/+$/, "");

  const isProdOrVercel = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  if (isProdOrVercel) return null;

  return "http://127.0.0.1:4000";
}

type ProductFetchResult =
  | { kind: "success"; product: Product }
  | { kind: "not_found" }
  | { kind: "error"; error: string; status?: number };

async function getProduct(slug: string): Promise<ProductFetchResult> {
  const baseUrl = resolveServerApiBaseUrl();
  if (!baseUrl) {
    return {
      kind: "error",
      error: "Загрузка выкройки выполняется на клиенте",
    };
  }

  try {
    const res = await fetch(`${baseUrl}/api/v1/catalog/products/${encodeURIComponent(slug)}`, {
      cache: "no-store",
    });

    if (res.status === 404) {
      return { kind: "not_found" };
    }

    if (!res.ok) {
      return {
        kind: "error",
        error: `Ошибка API каталога (${res.status})`,
        status: res.status,
      };
    }

    const json = await res.json();
    if (json.success && json.data) {
      return { kind: "success", product: json.data };
    }

    return {
      kind: "error",
      error: json.error?.message || "Не удалось получить данные выкройки",
    };
  } catch (err: any) {
    return {
      kind: "error",
      error: err.message || "Сервер временно недоступен",
    };
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const siteUrl = resolvePublicSiteUrl();

  const result = await getProduct(params.slug);

  if (result.kind === "success") {
    const product = result.product;
    const title = `${product.title} — Выкройка PDF`;
    const description =
      product.shortDescription ||
      product.description?.slice(0, 160) ||
      `Электронная выкройка одежды в формате PDF для печати на бытовом принтере и плоттере от профессионального конструктора ${LEGAL_CONFIG.brandName}.`;
    const coverObj = product.images?.find(
      (img) => typeof img !== "string" && Boolean(img.isCover)
    );
    const firstImg = product.images?.[0];
    const coverImage =
      product.coverImage ||
      (coverObj && typeof coverObj !== "string" ? coverObj.imageUrl : undefined) ||
      (typeof firstImg === "string" ? firstImg : firstImg?.imageUrl);
    const ogImages =
      coverImage && /^https:\/\//i.test(coverImage)
        ? [{ url: coverImage, alt: product.title }]
        : undefined;

    return {
      title,
      description,
      alternates: {
        canonical: `/catalog/${params.slug}`,
      },
      openGraph: {
        title,
        description,
        url: `${siteUrl}/catalog/${params.slug}`,
        siteName: LEGAL_CONFIG.brandName,
        locale: "ru_RU",
        type: "website",
        ...(ogImages ? { images: ogImages } : {}),
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        ...(ogImages ? { images: ogImages.map((i) => i.url) } : {}),
      },
    };
  }

  return {
    title: "Каталог выкроек",
    description: "Электронные выкройки одежды в PDF для самостоятельного пошива.",
  };
}

export default async function ProductPage({ params }: PageProps) {
  const result = await getProduct(params.slug);

  if (result.kind === "not_found") {
    notFound();
  }

  if (result.kind === "error") {
    return (
      <ProductDetailView
        key={params.slug}
        slug={params.slug}
        initialProduct={null}
        initialError={result.error}
      />
    );
  }

  return (
    <ProductDetailView
      key={params.slug}
      slug={params.slug}
      initialProduct={result.product}
    />
  );
}
