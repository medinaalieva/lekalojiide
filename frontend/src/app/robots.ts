import { MetadataRoute } from "next";
import { resolvePublicSiteUrl } from "../lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = resolvePublicSiteUrl();

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin/",
        "/cabinet/",
        "/cart",
        "/checkout",
        "/login",
        "/register",
        "/payment/",
        "/api/",
      ],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
