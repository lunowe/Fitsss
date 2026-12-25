import { data, notFound } from "@/lib/api/respond";
import { withUser } from "@/lib/api/route";
import { requestTimeZone } from "@/lib/timezone";
import { markWornForUser } from "@/server/looks-core";

type Ctx = RouteContext<"/api/v1/looks/[id]/wear">;

/**
 * POST /api/v1/looks/:id/wear — worn today: bumps the count, records a "worn"
 * event. Once per day in the zone `X-Time-Zone` names.
 */
export const POST = withUser<Ctx>(async (request, user, ctx) => {
  const { id } = await ctx.params;
  const result = await markWornForUser(user.id, id, { timeZone: requestTimeZone(request) });
  return result.ok ? data(result.look) : notFound("No such look");
});
