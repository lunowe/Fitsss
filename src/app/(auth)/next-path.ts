/**
 * Where to go after signing in, from `?next=`. Only paths on this origin
 * count: anything a browser could read as another host falls back.
 */
export function safeNext(raw: string | string[] | undefined | null, fallback: string): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  // Browsers drop tabs and newlines and treat "\" as "/", so "/\evil.com" leaves the site.
  if (!value || !value.startsWith("/") || /[\\\u0000-\u0020\u007f]/.test(value) || value.startsWith("//")) return fallback;
  try {
    const base = "http://fitsss.invalid";
    const url = new URL(value, base);
    if (url.origin !== base || url.pathname.startsWith("//")) return fallback;
    // Back to a form you just completed, or to a raw API response, helps nobody.
    if (/^\/(login|register|api)(\/|$)/.test(url.pathname)) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
