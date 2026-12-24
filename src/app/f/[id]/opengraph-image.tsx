import { linkCard } from "@/lib/share/cards";
import { getSharedFit } from "@/server/share-queries";

export const alt = "An outfit on a coloured sheet, with its score";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const shared = await getSharedFit(id);
  if (!shared) return new Response("This fit is no longer shared", { status: 404, headers: { "Cache-Control": "no-store" } });
  return linkCard(shared.fit);
}
