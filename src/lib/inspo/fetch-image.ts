import { lookup, type LookupAddress } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP, isIPv4, isIPv6, type LookupFunction } from "node:net";
import { pipeline, type Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

import { looksComplete, readImageInfo, type ImageMime } from "./image-size";

/**
 * Pulling a picture off the internet on the user's behalf.
 *
 * Everything here is hostile-input handling: the URL comes from a share sheet
 * or a paste box, so it can point at the loopback interface, at the cloud
 * metadata endpoint, at a 4 GB file, or at an HTML page that redirects to any
 * of those. The guards below are the whole point of the module; the happy
 * path (Pinterest pin page → og:image → JPEG bytes) is three lines.
 *
 * No resizing happens here. The bytes are stored as received: the UI resizes
 * before upload, and a URL import that is too big is refused rather than
 * silently degraded, because we have no native image encoder.
 */

export const USER_AGENT = "Mozilla/5.0 (compatible; Fitsss/0.1)";
export const FETCH_TIMEOUT_MS = 6_000;
export const MAX_REDIRECTS = 3;
/** Hard ceiling on any downloaded image. */
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
/** URL imports we accept without a client-side resize step. */
export const MAX_URL_IMAGE_BYTES = Math.round(2.5 * 1024 * 1024);
/** We only ever read the head of a page looking for a meta tag. */
export const MAX_HTML_BYTES = 256 * 1024;
/** A tag longer than this is not one we want to read. */
const MAX_TAG_LENGTH = 8 * 1024;
/** Meta and img tags looked at per page. */
const MAX_TAGS = 1_000;

export type FetchImageCode = "invalid" | "fetch" | "too-large";

export interface FetchedImage {
  bytes: Buffer;
  mime: ImageMime;
  width: number;
  height: number;
  /** The URL the bytes actually came from, after og:image and redirects. */
  imageUrl: string;
}

export type ResolveImageResult =
  | { ok: true; image: FetchedImage }
  | { ok: false; code: FetchImageCode; error: string };

/* ------------------------------------------------------------------ */
/* SSRF guards                                                         */
/* ------------------------------------------------------------------ */

function ipv4Bytes(value: string): number[] {
  return value.split(".").map(Number);
}

/** The 16 bytes of an address `isIPv6` has already accepted (zone removed). */
function ipv6Bytes(value: string): number[] {
  let text = value;
  // A dotted tail ("::ffff:127.0.0.1") is the last two groups in disguise.
  const lastColon = text.lastIndexOf(":");
  if (text.includes(".")) {
    const [a, b, c, d] = ipv4Bytes(text.slice(lastColon + 1));
    text = `${text.slice(0, lastColon + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, tail] = text.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : 8 - left.length - right.length;
  const groups = [...left, ...Array<string>(zeros).fill("0"), ...right];
  return groups.flatMap((group) => {
    const n = parseInt(group, 16);
    return [n >> 8, n & 0xff];
  });
}

function isBlockedIpv4(bytes: number[]): boolean {
  const [a, b, c] = bytes;
  if (a === 0) return true; // 0.0.0.0/8 "this network"
  if (a === 10) return true; // private
  if (a === 127) return true; // loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
  if (a === 169 && b === 254) return true; // link-local, incl. cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF assignments, documentation
  if (a === 192 && b === 88 && c === 99) return true; // 6to4 relay anycast
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // documentation
  if (a === 203 && b === 0 && c === 113) return true; // documentation
  if (a >= 224) return true; // multicast, reserved, broadcast
  return false;
}

function isBlockedIpv6(bytes: number[]): boolean {
  const zero = (from: number, to: number) => bytes.slice(from, to).every((byte) => byte === 0);
  const group = (index: number) => (bytes[index * 2] << 8) | bytes[index * 2 + 1];

  // Forms that carry an IPv4 address are judged by that address.
  const mapped = zero(0, 10) && (group(5) === 0xffff || group(5) === 0); // ::ffff:a.b.c.d, ::a.b.c.d
  const translated = zero(0, 8) && group(4) === 0xffff && group(5) === 0; // ::ffff:0:a.b.c.d
  const nat64 = group(0) === 0x64 && group(1) === 0xff9b && zero(4, 12); // 64:ff9b::/96
  if (mapped || translated || nat64) return isBlockedIpv4(bytes.slice(12));
  if (group(0) === 0x2002) return isBlockedIpv4(bytes.slice(2, 6)); // 6to4

  // Only 2000::/3 is global unicast. This drops ::1, fc00::/7, fe80::/10,
  // fec0::/10, ff00::/8, 100::/64 and 64:ff9b:1::/48 without naming them.
  if (bytes[0] >> 5 !== 1) return true;
  if (group(0) === 0x2001 && group(1) < 0x200) return true; // 2001::/23, incl. Teredo
  if (group(0) === 0x2001 && group(1) === 0xdb8) return true; // documentation
  if (group(0) === 0x3fff && group(1) < 0x1000) return true; // documentation
  return false;
}

/**
 * True for any address we refuse to talk to: loopback, private, link-local,
 * carrier-grade NAT, multicast and reserved space, in both IP families and in
 * every notation that smuggles one family inside the other.
 */
export function isBlockedAddress(address: string): boolean {
  // Strip a zone index ("fe80::1%en0"); it is not part of the address.
  const raw = address.trim().toLowerCase().split("%")[0];
  if (isIPv4(raw)) return isBlockedIpv4(ipv4Bytes(raw));
  if (isIPv6(raw)) return isBlockedIpv6(ipv6Bytes(raw));
  return true; // not an address we understand
}

export type UrlCheck = { ok: true; url: URL } | { ok: false; error: string };

/** Syntactic checks only: scheme, credentials, port, shape. No DNS. */
export function checkUrl(raw: string): UrlCheck {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed) return { ok: false, error: "That link is empty." };
  if (trimmed.length > 2048) return { ok: false, error: "That link is too long." };

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: "That does not look like a link." };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, error: "Only http and https links work here." };
  }
  if (url.username || url.password) {
    return { ok: false, error: "Links with a username or password in them are not allowed." };
  }
  if (!url.hostname) return { ok: false, error: "That link has no host." };
  // `port` is empty for the scheme's own default.
  if (url.port && url.port !== "80" && url.port !== "443") {
    return { ok: false, error: "Links with an unusual port do not work here." };
  }
  return { ok: true, url };
}

const PRIVATE_ERROR = "That link points inside a private network.";

class BlockedHostError extends Error {}

/**
 * The resolver the socket itself uses. Checking here, rather than in a lookup
 * of our own beforehand, means the address that was vetted is the address that
 * gets connected to: a name that answers differently the second time (DNS
 * rebinding) has no second time.
 */
export const guardedLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) return callback(error, "", 0);
    if (addresses.length === 0 || addresses.some(({ address }) => isBlockedAddress(address))) {
      return callback(new BlockedHostError(PRIVATE_ERROR), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

/** Hosts that can be refused by name alone. A literal IP never reaches the resolver. */
function isBlockedHost(hostname: string): boolean {
  const bare = hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (isIP(bare)) return isBlockedAddress(bare);
  return bare === "localhost" || bare.endsWith(".localhost") || bare.endsWith(".local");
}

/* ------------------------------------------------------------------ */
/* Guarded fetch                                                       */
/* ------------------------------------------------------------------ */

export interface GuardedResponse {
  url: string;
  status: number;
  contentType: string;
  body: Readable;
}

/** One GET, no redirects, connected to a vetted address on a socket of its own. */
function get(url: URL, accept: string): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    const request = send(
      url,
      {
        agent: false,
        lookup: guardedLookup,
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { "user-agent": USER_AGENT, accept, "accept-encoding": "gzip, br" },
      },
      resolve,
    );
    // Stays attached after the response: a late abort must not go unhandled.
    request.on("error", reject);
    request.end();
  });
}

/** Undoes the transfer encoding. The size cap applies to what comes out. */
function decoded(response: IncomingMessage): Readable {
  const encoding = response.headers["content-encoding"]?.trim().toLowerCase();
  const decoder =
    encoding === "gzip" || encoding === "x-gzip"
      ? createGunzip()
      : encoding === "br"
        ? createBrotliDecompress()
        : encoding === "deflate"
          ? createInflate()
          : null;
  // `readCapped` sees the failure as a stream error; nothing to do here.
  return decoder ? pipeline(response, decoder, () => {}) : response;
}

/**
 * A GET with redirects followed by hand so every hop is re-checked. Returns
 * the response without reading the body, so the caller can cap the size.
 */
export async function guardedFetch(
  raw: string,
  accept: string,
): Promise<{ ok: true; response: GuardedResponse } | { ok: false; code: FetchImageCode; error: string }> {
  let current = raw;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const checked = checkUrl(current);
    if (!checked.ok) return { ok: false, code: "invalid", error: checked.error };
    if (isBlockedHost(checked.url.hostname)) return { ok: false, code: "invalid", error: PRIVATE_ERROR };

    let response: IncomingMessage;
    try {
      response = await get(checked.url, accept);
    } catch (error) {
      if (error instanceof BlockedHostError) return { ok: false, code: "invalid", error: PRIVATE_ERROR };
      if ((error as NodeJS.ErrnoException)?.code === "ENOTFOUND") {
        return { ok: false, code: "invalid", error: "That host could not be found." };
      }
      return { ok: false, code: "fetch", error: "That link could not be loaded." };
    }

    const status = response.statusCode ?? 0;
    if (status >= 300 && status < 400) {
      const location = response.headers.location;
      response.destroy();
      if (!location) return { ok: false, code: "fetch", error: "That link redirects nowhere." };
      if (hop === MAX_REDIRECTS) break;
      try {
        current = new URL(location, checked.url).toString();
      } catch {
        return { ok: false, code: "fetch", error: "That link redirects nowhere." };
      }
      continue;
    }

    if (status < 200 || status >= 300) {
      response.destroy();
      return { ok: false, code: "fetch", error: `That link returned ${status}.` };
    }

    return {
      ok: true,
      response: {
        url: checked.url.toString(),
        status,
        contentType: (response.headers["content-type"] ?? "").toLowerCase(),
        body: decoded(response),
      },
    };
  }

  return { ok: false, code: "fetch", error: "That link redirects too many times." };
}

/**
 * Reads at most `limit` bytes. Anything longer is an error, unless the caller
 * only wants the start of it.
 */
async function readCapped(
  body: Readable,
  limit: number,
  { truncate = false }: { truncate?: boolean } = {},
): Promise<{ ok: true; bytes: Buffer } | { ok: false; overflow: boolean }> {
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    // Leaving the loop early destroys the stream, and with it the socket.
    for await (const chunk of body as AsyncIterable<Buffer>) {
      total += chunk.byteLength;
      chunks.push(chunk);
      if (total > limit) {
        if (!truncate) return { ok: false, overflow: true };
        return { ok: true, bytes: Buffer.concat(chunks).subarray(0, limit) };
      }
    }
  } catch {
    return { ok: false, overflow: false };
  }
  return { ok: true, bytes: Buffer.concat(chunks, total) };
}

/* ------------------------------------------------------------------ */
/* og:image extraction                                                 */
/* ------------------------------------------------------------------ */

/**
 * Every quantifier in front of the `=` is bounded and a match may only start at
 * the start of a name, so a long run of name characters is walked once.
 */
const ATTR_RE = /(?<![a-z0-9:_-])([a-z0-9:_-]{1,64})\s{0,8}=\s{0,8}("([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;

/**
 * The `<meta …>` and `<img …>` tags of a page, in order. A plain scan rather
 * than `/<meta[^>]*>/g`, which re-reads the rest of the page for every tag that
 * is opened and never closed.
 */
function* contentTags(html: string): Generator<{ name: "meta" | "img"; tag: string }> {
  let found = 0;
  let at = html.indexOf("<");
  while (at >= 0 && found < MAX_TAGS) {
    const opener = /^<(meta|img)(?![a-z0-9_])/i.exec(html.slice(at, at + 6));
    let next = at + 1;
    if (opener) {
      found++;
      const end = html.slice(at, at + MAX_TAG_LENGTH).indexOf(">");
      if (end >= 0) {
        yield { name: opener[1].toLowerCase() as "meta" | "img", tag: html.slice(at, at + end + 1) };
        next = at + end + 1;
      }
    }
    at = html.indexOf("<", next);
  }
}

function attributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR_RE.exec(tag)) !== null) {
    out[m[1].toLowerCase()] = decodeEntities(m[3] ?? m[4] ?? m[5] ?? "");
  }
  return out;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

/** Meta names we trust, best first. Pinterest pin pages expose og:image. */
const META_KEYS = ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"];

/**
 * Finds the picture a page is about: the Open Graph image if it declares one,
 * otherwise the first `<img>` big enough to be content rather than chrome.
 * Deliberately not an HTML parser — we do not want one in the bundle for four
 * meta tags, and a malformed page should return null, not throw.
 */
export function extractImageUrl(html: string, baseUrl: string): string | null {
  const head = html.slice(0, MAX_HTML_BYTES);

  const metas: Record<string, string> = {};
  const images: string[] = [];
  for (const { name, tag } of contentTags(head)) {
    if (name === "img") {
      images.push(tag);
      continue;
    }
    const attrs = attributes(tag);
    const key = (attrs.property ?? attrs.name ?? attrs.itemprop ?? "").toLowerCase();
    const value = attrs.content ?? attrs.value ?? "";
    if (key && value && !metas[key]) metas[key] = value;
  }

  for (const key of META_KEYS) {
    const found = absolute(metas[key], baseUrl);
    if (found) return found;
  }

  let best: { url: string; area: number } | null = null;
  for (const tag of images) {
    const attrs = attributes(tag);
    const src = attrs.src || attrs["data-src"] || firstFromSrcset(attrs.srcset);
    const url = absolute(src, baseUrl);
    if (!url) continue;
    const width = Number(attrs.width) || 0;
    const height = Number(attrs.height) || 0;
    const area = width * height;
    // Unsized images are plausible content; sized ones must be reasonably big.
    if (area > 0 && (width < 200 || height < 200)) continue;
    if (!best || area > best.area) best = { url, area };
    if (best.area === 0 && area === 0) break; // first unsized image wins
  }
  return best?.url ?? null;
}

function firstFromSrcset(srcset: string | undefined): string {
  if (!srcset) return "";
  const first = srcset.split(",")[0]?.trim() ?? "";
  return first.split(/\s+/)[0] ?? "";
}

function absolute(value: string | undefined, baseUrl: string): string | null {
  const raw = value?.trim();
  if (!raw || raw.startsWith("data:")) return null;
  try {
    const url = new URL(raw, baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* resolveImageUrl                                                     */
/* ------------------------------------------------------------------ */

const TOO_LARGE_HINT =
  "That picture is too big to import from a link. Take a screenshot and upload it instead.";

function toImage(bytes: Buffer, imageUrl: string): ResolveImageResult {
  const info = readImageInfo(bytes);
  if (!info) {
    return { ok: false, code: "invalid", error: "That file is not a JPEG, PNG, WebP or GIF." };
  }
  if (!looksComplete(bytes, info.mime)) {
    return { ok: false, code: "invalid", error: "That picture is cut off or damaged." };
  }
  return { ok: true, image: { bytes, mime: info.mime, width: info.width, height: info.height, imageUrl } };
}

async function downloadImage(url: string, limit: number): Promise<ResolveImageResult> {
  const fetched = await guardedFetch(url, "image/jpeg,image/png,image/webp,image/gif;q=0.9,*/*;q=0.1");
  if (!fetched.ok) return fetched;

  const type = fetched.response.contentType.split(";")[0].trim();
  if (type && !type.startsWith("image/")) {
    fetched.response.body.destroy();
    return { ok: false, code: "invalid", error: "That link is not a picture." };
  }

  const read = await readCapped(fetched.response.body, Math.min(limit, MAX_IMAGE_BYTES));
  if (!read.ok) {
    return read.overflow
      ? { ok: false, code: "too-large", error: TOO_LARGE_HINT }
      : { ok: false, code: "fetch", error: "That picture could not be downloaded." };
  }
  return toImage(read.bytes, fetched.response.url);
}

/**
 * Takes whatever the user shared — a direct image link or a page about a
 * picture — and comes back with the bytes.
 *
 * A direct image is downloaded straight away. A page is read (head only),
 * its og:image is resolved against the page URL, and that is downloaded as a
 * second, separately guarded request.
 */
export async function resolveImageUrl(pageUrl: string): Promise<ResolveImageResult> {
  const checked = checkUrl(pageUrl);
  if (!checked.ok) return { ok: false, code: "invalid", error: checked.error };

  const fetched = await guardedFetch(checked.url.toString(), "text/html,image/*;q=0.9,*/*;q=0.1");
  if (!fetched.ok) return fetched;

  const type = fetched.response.contentType.split(";")[0].trim();

  if (type.startsWith("image/")) {
    const read = await readCapped(fetched.response.body, MAX_URL_IMAGE_BYTES);
    if (!read.ok) {
      return read.overflow
        ? { ok: false, code: "too-large", error: TOO_LARGE_HINT }
        : { ok: false, code: "fetch", error: "That picture could not be downloaded." };
    }
    return toImage(read.bytes, fetched.response.url);
  }

  const html = await readCapped(fetched.response.body, MAX_HTML_BYTES, { truncate: true });
  if (!html.ok) {
    return { ok: false, code: "fetch", error: "That page could not be read." };
  }

  const imageUrl = extractImageUrl(html.bytes.toString("utf8"), fetched.response.url);
  if (!imageUrl) {
    return {
      ok: false,
      code: "fetch",
      error: "No picture was found on that page. Save the image and upload it instead.",
    };
  }

  return downloadImage(imageUrl, MAX_URL_IMAGE_BYTES);
}
