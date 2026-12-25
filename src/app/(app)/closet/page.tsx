import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ClosetBrowser } from "@/components/closet/ClosetBrowser";
import { Garment } from "@/components/closet/Garment";
import { ReadyBar } from "@/components/closet/add/ReadyBar";
import { LargeTitleHeader, Screen } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { getStarterPreset, starterInput } from "@/domain/starter";
import { listBlocks } from "@/server/blocks-queries";
import { applyUserCatalog } from "@/server/catalog-queries";

export const metadata: Metadata = {
  title: "Closet",
};

const HANGING = ["tee-stripe", "leather-jacket", "jeans-blue", "dress-print", "high-top", "beanie"].flatMap(
  (id) => getStarterPreset(id) ?? [],
);

export default async function ClosetPage() {
  await applyUserCatalog();
  const all = await listBlocks({ includeArchived: true });
  const blocks = all.filter((block) => block.archivedAt === null);
  const archivedCount = all.length - blocks.length;

  if (blocks.length === 0) {
    return (
      <Screen hasBottomBar>
        <LargeTitleHeader title="Closet" />
        <ul className="grid grid-cols-3 gap-2 px-4 pt-2" aria-hidden>
          {HANGING.map((preset) => (
            <li key={preset.id} className="aspect-[1/1.12] rounded-[20px] bg-card p-3">
              <Garment piece={starterInput(preset)} />
            </li>
          ))}
        </ul>
        <div className="px-8 pt-6 text-center">
          <h2 className="text-title-2">Nothing hanging here yet</h2>
          <p className="mt-1 text-callout text-label-2">Tap what you own and your first fit is ready. No photos.</p>
          <Button className="mt-5 w-full" asChild>
            <Link href="/welcome">Fill my closet</Link>
          </Button>
          {archivedCount ? (
            <Button variant="ghost" className="mt-1 w-full" asChild>
              <Link href="/closet/archived">See archived pieces</Link>
            </Button>
          ) : null}
        </div>
        <ReadyBar />
      </Screen>
    );
  }

  return (
    <Screen hasBottomBar>
      <Suspense>
        <ClosetBrowser blocks={blocks} archivedCount={archivedCount} />
      </Suspense>
      <ReadyBar addLink />
    </Screen>
  );
}
