import Link from "next/link";

import { Wordmark } from "@/components/brand/Wordmark";
import { SetType } from "@/components/share/SetType";
import { Silhouette } from "@/components/silhouettes";
import { Button } from "@/components/ui/button";
import { getBackdrop } from "@/domain";
import { setType } from "@/lib/share/type";

/** A link that was stopped, or never was one. */
export default function FitNotFound() {
  const paper = getBackdrop("sky")!;
  const title = setType("Back in the closet", { width: 100, height: 60, maxLines: 3 });
  return (
    <main className="flex flex-1" style={{ backgroundColor: paper.hex, color: paper.ink }}>
      <div className="mx-auto flex min-h-svh w-full max-w-[480px] flex-col px-4 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-[calc(env(safe-area-inset-top)+14px)]">
        <Link href="/" className="-m-2 self-start p-2 text-[24px]" aria-label="Fitsss">
          <Wordmark />
        </Link>
        <div className="@container mt-5">
          <SetType as="h1" set={title} per={100} label="Back in the closet" />
        </div>
        <div className="flex min-h-[220px] flex-1 items-center justify-center py-6">
          <Silhouette typeId="t-shirt" fit="oversized" color={getBackdrop("tomato")!.hex} width="78%" height="100%" />
        </div>
        <p className="text-body">This fit isn’t shared anymore. Its owner took the link down, or the link has a typo.</p>
        <Button asChild className="mt-5 w-full" style={{ backgroundColor: paper.ink, color: paper.hex }}>
          <Link href="/">What would your closet make?</Link>
        </Button>
      </div>
    </main>
  );
}
