import { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

function resolveSitemapApiBaseUrl(): string | null {
  const internalUrl = process.env.INTERNAL_API_URL?.trim();
  if (internalUrl) return internalUrl.replace(/\/+$/, "");

  const publicApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (publicApiUrl) return publicApiUrl.replace(/\/+$/, "");

  const isProdOrVercel = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  if (isProdOrVercel) return null;

  return "http://127.0.0.1:4000";
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "https://lekalojiide.vercel.app");

  const apiBaseUrl = resolveSitemapApiBaseUrl();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/catalog`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/delivery`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${siteUrl}/returns`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${siteUrl}/terms`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${siteUrl}/privacy`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${siteUrl}/contacts`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];

  let productRoutes: MetadataRoute.Sitemap = [];
  let categoryRoutes: MetadataRoute.Sitemap = [];

  if (apiBaseUrl) {
    try {
      const [prodRes, catRes] = await Promise.allSettled([
        fetch(`${apiBaseUrl}/api/v1/catalog/products?limit=100`, {
          cache: "no-store",
        }),
        fetch(`${apiBaseUrl}/api/v1/catalog/categories`, {
          cache: "no-store",
        }),
      ]);

      if (prodRes.status === "fulfilled" && prodRes.value.ok) {
        const prodJson = await prodRes.value.json();
        if (prodJson.success && Array.isArray(prodJson.data)) {
          productRoutes = prodJson.data.map((p: any) => ({
            url: `${siteUrl}/catalog/${p.slug}`,
            lastModified: p.updatedAt ? new Date(p.updatedAt) : new Date(),
            changeFrequency: "weekly",
            priority: 0.8,
          }));
        }
      }

      if (catRes.status === "fulfilled" && catRes.value.ok) {
        const catJson = await catRes.value.json();
        if (catJson.success && Array.isArray(catJson.data)) {
          const allCats: any[] = [];
          for (const cat of catJson.data) {
            allCats.push(cat);
            if (Array.isArray(cat.children)) {
              allCats.push(...cat.children);
            }
          }
          categoryRoutes = allCats
            .filter((cat: any) => cat.isActive !== false && cat.slug)
            .map((cat: any) => ({
              url: `${siteUrl}/catalog?categorySlug=${cat.slug}`,
              lastModified: new Date(),
              changeFrequency: "weekly",
              priority: 0.7,
            }));
        }
      }
    } catch (err) {
      console.error("[Sitemap] Ошибка при формировании динамического sitemap:", err);
    }
  }

  return [...staticRoutes, ...categoryRoutes, ...productRoutes];
}
