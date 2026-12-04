/**
 * Turns whatever an admin pasted into the "Google Maps embed code" field into a
 * URL that is safe to use as an <iframe src>.
 *
 * Accepts:
 *  - the full `<iframe src="…">` HTML from Maps → Share → Embed a map
 *  - an embed URL (`/maps/embed?pb=…`, `maps.google.com/maps?…output=embed`)
 *  - a normal Maps page URL (`/maps/place/Name/@lat,lng,…`, `/maps?q=…`), which
 *    Google refuses to show in an iframe, so it is converted to a keyless embed URL
 *
 * Returns null when nothing usable is found (the page then shows its placeholder).
 */
export function resolveMapEmbedSrc(raw: string | null | undefined): string | null {
  let value = (raw ?? "").trim();
  if (!value) return null;

  const iframeSrc = value.match(/<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
  if (iframeSrc?.[1]) value = iframeSrc[1];
  value = value.replace(/&amp;/g, "&").trim();

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;

  const host = url.hostname.toLowerCase();
  const isGoogle = /(^|\.)google\.[a-z.]+$/.test(host);
  if (!isGoogle) return null;

  // Already embeddable.
  if (url.pathname.startsWith("/maps/embed") || url.searchParams.get("output") === "embed") {
    return url.toString();
  }
  if (!url.pathname.startsWith("/maps")) return null;

  // Regular Maps page URL -> keyless embed URL.
  const place = url.pathname.match(/\/maps\/place\/([^/]+)/);
  const name = place?.[1] ? decodeURIComponent(place[1].replace(/\+/g, " ")) : "";
  const coords = url.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const q =
    url.searchParams.get("q") ||
    (name && coords ? `${name} @${coords[1]},${coords[2]}` : name || (coords ? `${coords[1]},${coords[2]}` : ""));
  if (!q) return null;

  const embed = new URL("https://maps.google.com/maps");
  embed.searchParams.set("q", q);
  embed.searchParams.set("z", "16");
  embed.searchParams.set("output", "embed");
  return embed.toString();
}
