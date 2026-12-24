import type { Metadata } from "next";

import { StarterWall } from "@/components/onboarding/StarterWall";
import { TimeZoneCookie } from "@/components/shell";
import { requireUser } from "@/lib/session";
import { listBlocks } from "@/server/blocks-queries";

export const metadata: Metadata = {
  title: "What do you own?",
};

export default async function WelcomePage() {
  const user = await requireUser();
  const blocks = await listBlocks();
  return (
    <>
      <StarterWall userId={user.id} existing={blocks.map((block) => block.category)} />
      <TimeZoneCookie />
    </>
  );
}
