import { SITE_URL } from "../lib/publicMetadata";

const routes = [
  "/", "/services", "/booking", "/enquire", "/plan-a-project", "/mix-request",
  "/recording-studio-cardiff", "/vocal-recording-cardiff", "/voiceover-cardiff",
  "/music-production-cardiff", "/mixing-mastering-cardiff", "/dry-hire-cardiff",
  "/buy-hours", "/gift-studio-time", "/young-creators", "/community",
  "/engineers/nathan-misra", "/engineers/billy-tucker", "/engineers/benny-flowz",
  "/cardiff-bay", "/getting-here", "/contact", "/faq", "/terms", "/privacy",
  "/cancellation-policy", "/no-harmful-music-policy"
];

export default function sitemap() {
  return routes.map(path => ({ url: new URL(path, SITE_URL).href }));
}
