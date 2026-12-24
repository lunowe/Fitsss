/** The public origin, for links that leave the app. */
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3100").replace(/\/+$/, "");

/** How the address reads on a picture: no scheme, no www. */
export const SITE_HOST = SITE_URL.replace(/^https?:\/\/(www\.)?/, "");

export const fitUrl = (id: string) => `${SITE_URL}/f/${id}`;
export const storyPath = (id: string) => `/f/${id}/story`;
