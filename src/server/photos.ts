/**
 * A real photo of a sight, from Wikipedia and Wikimedia Commons.
 *
 * Only a picture whose title is about the place, taken where the place is: a
 * wrong photo is worse than none. The file is copied into the app's own
 * storage, as Commons asks, and its author and licence are kept with it,
 * because showing them is the condition for using it.
 */
import { putUpload } from "./uploads";
import { sameName } from "../shared/names";
import type { Point } from "../shared/itinerary";

const HEADERS = { "User-Agent": "OpenTripPlanner/1.0 (https://github.com/clawnify/OpenTripPlanner)" };
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 4 * 1024 * 1024;

export interface PlacePhoto {
  image_url: string;
  /** "Mister No, CC BY 3.0" */
  image_credit: string;
  /** The file's own page, with its full terms. */
  image_source: string;
}

interface ImageInfo {
  thumburl?: string;
  descriptionurl?: string;
  extmetadata?: Record<string, { value?: string } | undefined>;
}

interface Page {
  title: string;
  index?: number;
  pageimage?: string;
  /** Other names the article is found under: "Livraria Lello" is "Lello & Irmão" too. */
  redirects?: Array<{ title: string }>;
  missing?: boolean;
  imageinfo?: ImageInfo[];
}

async function wiki(host: "en.wikipedia.org" | "commons.wikimedia.org", params: Record<string, string>, tries = 2): Promise<Page[]> {
  const qs = new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params });
  const res = await fetch(`https://${host}/w/api.php?${qs}`, { headers: HEADERS, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`${host} answered ${res.status}`);
  // A busy search answers 200 with an error in the body: that is not "no photo".
  const data = (await res.json()) as { query?: { pages?: Page[] }; error?: { code?: string } };
  if (data.error) {
    if (tries <= 1) throw new Error(`${host}: ${data.error.code}`);
    await new Promise((done) => setTimeout(done, 1500));
    return wiki(host, params, tries - 1);
  }
  return (data.query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
}

const IMAGE_INFO = {
  prop: "imageinfo",
  iiprop: "url|extmetadata",
  iiurlwidth: "640",
  iiextmetadatafilter: "Artist|LicenseShortName",
};

/** The author comes as HTML, usually a link around the name. */
const plain = (html = "") =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

/** The article's own title first; one of its other names only when no title fits. */
function articlePhoto(name: string, articles: Page[]): string | undefined {
  const pictured = articles.filter((p) => p.pageimage);
  const about = pictured.find((p) => sameName(name, p.title))
    ?? pictured.find((p) => p.redirects?.some((r) => sameName(name, r.title)));
  return about?.pageimage;
}

async function findImage(name: string, at: Point): Promise<ImageInfo | null> {
  const coord = `${at.lat}|${at.lng}`;

  // The picture an article about the place leads with is nearly always the good one.
  const articles = await wiki("en.wikipedia.org", {
    generator: "geosearch", ggscoord: coord, ggsradius: "500", ggslimit: "10",
    prop: "pageimages|redirects", piprop: "name", pilicense: "free", rdprop: "title", rdnamespace: "0", rdlimit: "max",
  });
  const lead = articlePhoto(name, articles);
  if (lead) {
    const [file] = await wiki("commons.wikimedia.org", { titles: `File:${lead}`, ...IMAGE_INFO });
    if (file?.imageinfo?.[0]) return file.imageinfo[0];
  }

  const files = await wiki("commons.wikimedia.org", {
    generator: "geosearch", ggsnamespace: "6", ggscoord: coord, ggsradius: "200", ggslimit: "30", ...IMAGE_INFO,
  });
  return files.find((f) => sameName(name, f.title) && /\.(jpe?g|png|webp)$/i.test(f.title))?.imageinfo?.[0] ?? null;
}

/** Find a photo of the place and keep a copy. Null when there is none to be sure of. */
export async function findPhoto(name: string, at: Point): Promise<PlacePhoto | null> {
  const info = await findImage(name, at);
  const licence = plain(info?.extmetadata?.LicenseShortName?.value);
  if (!info?.thumburl || !info.descriptionurl || !licence) return null;

  const url = new URL(info.thumburl);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".wikimedia.org")) return null;
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(10_000) });
  const type = res.headers.get("Content-Type")?.split(";")[0] ?? "";
  if (!res.ok || !TYPES[type]) return null;
  const bytes = await res.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > MAX_BYTES) return null;

  const author = plain(info.extmetadata?.Artist?.value).slice(0, 120) || "Unknown author";
  return {
    image_url: await putUpload(`${crypto.randomUUID()}.${TYPES[type]}`, bytes, type),
    image_credit: `${author}, ${licence}`,
    image_source: info.descriptionurl,
  };
}
