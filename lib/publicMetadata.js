export const SITE_URL = "https://www.silkcrayon.com";
const brand = "Silkcrayon Studios";
const studioPhoto = {
  url: "/images/wide.webp",
  width: 1600,
  height: 1067,
  alt: "Silkcrayon Studios in Cardiff Bay"
};

// Use the public path without tracking, booking or payment parameters.
// The root layout sets metadataBase and leaves fully branded titles alone.
export function publicMetadata(path, pageTitle, description) {
  const title = `${pageTitle} | ${brand}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      type: "website",
      locale: "en_GB",
      siteName: brand,
      images: [studioPhoto]
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [studioPhoto.url]
    }
  };
}
