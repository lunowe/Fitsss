import { storyCard } from "@/lib/share/cards";
import { getSharedFit } from "@/server/share-queries";

/** The story card as a PNG. `?download` saves it under the fit's name instead of showing it. */
export async function GET(request: Request, { params }: RouteContext<"/f/[id]/story">) {
  const { id } = await params;
  const shared = await getSharedFit(id);
  if (!shared) return new Response("This fit is no longer shared", { status: 404, headers: { "Cache-Control": "no-store" } });

  const download = new URL(request.url).searchParams.has("download");
  return storyCard(shared.fit, {
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="fitsss-${id}.png"`,
    "X-Robots-Tag": "noindex",
  });
}
