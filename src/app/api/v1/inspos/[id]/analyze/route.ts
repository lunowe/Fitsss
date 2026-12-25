import { data } from "@/lib/api/respond";
import { apiInspo, inspoFailure } from "@/lib/api/inspo";
import { withUser } from "@/lib/api/route";
import { analyzeInspoForUser } from "@/server/inspo-core";

type Ctx = RouteContext<"/api/v1/inspos/[id]/analyze">;

/**
 * POST /api/v1/inspos/:id/analyze — reads the picture into pieces and
 * matches them against the closet; answers with the `Inspo`. As slow as the
 * model (tens of seconds). Asking again re-reads it. 502 `analysis_failed`
 * (nothing found, declined, the model failed) is worth a retry; 503 means
 * reading pictures is not set up on the server.
 *
 * `?auto=1` is for a read nobody asked for (the page was opened): it runs only
 * for a picture that was never tried, and otherwise answers how that ended.
 */
export const POST = withUser<Ctx>(async (request, user, ctx) => {
  const { id } = await ctx.params;
  const result = await analyzeInspoForUser(user.id, id, {
    auto: new URL(request.url).searchParams.get("auto") === "1",
  });
  return result.ok ? data(apiInspo(result.inspo)) : inspoFailure(result);
});
