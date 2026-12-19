import { SITE_URL } from "../lib/publicMetadata";

export default function robots() {
  return {
    rules: [{
      userAgent: "*",
      allow: "/",
      disallow: ["/admin/", "/account/", "/api/", "/booking/success"]
    }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL
  };
}
