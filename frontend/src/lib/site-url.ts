const DEFAULT_PRODUCTION_SITE_URL = "https://lekalojiide.vercel.app";

function normalizeSiteUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    const isProdOrVercel =
      process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
    const host = parsed.hostname.toLowerCase();
    if (
      isProdOrVercel &&
      (host === "localhost" || host === "127.0.0.1" || host === "::1")
    ) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Единый резолвер канонического публичного URL сайта (canonical, OpenGraph, robots.txt, sitemap.xml).
 * Приоритет:
 * 1. NEXT_PUBLIC_SITE_URL (пользовательский боевой домен, например https://lekalojiide.com)
 * 2. VERCEL_PROJECT_PRODUCTION_URL (системный прод-домен Vercel)
 * 3. VERCEL_URL (Preview URL)
 * 4. Безопасный fallback https://lekalojiide.vercel.app
 * Всегда без завершающего слэша и без localhost в production/Vercel.
 */
export function resolvePublicSiteUrl(
  env: Record<string, string | undefined> = process.env
): string {
  return (
    normalizeSiteUrl(env.NEXT_PUBLIC_SITE_URL) ||
    normalizeSiteUrl(env.VERCEL_PROJECT_PRODUCTION_URL) ||
    normalizeSiteUrl(env.VERCEL_URL) ||
    DEFAULT_PRODUCTION_SITE_URL
  );
}
