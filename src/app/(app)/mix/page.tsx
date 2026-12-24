import type { Metadata } from "next";

import { EmptyMix } from "@/components/mix/EmptyMix";
import { MixScreen } from "@/components/mix/MixScreen";
import { missingFrom } from "@/components/mix/pick";
import { listBlocks } from "@/server/blocks-queries";

export const metadata: Metadata = { title: "Mix" };

/** A new first fit per visit, decided here so server and client agree on it. */
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

export default async function MixPage() {
  const blocks = await listBlocks();
  const missing = missingFrom(blocks);
  if (missing.length) return <EmptyMix missing={missing} />;
  return <MixScreen blocks={blocks} seed={newSeed()} />;
}
