import Link from "next/link";
import { Image as ImageIcon } from "lucide-react";

import { EmptyState } from "@/components/shell";
import { Button } from "@/components/ui/button";
import type { Inspo } from "@/domain";

import { inspoName } from "./labels";

export type InspoStyleName = { id: string; name: string };

/** One picture in the grid: the image, then the name its reading gave it. */
function InspoTile({ inspo, styleName }: { inspo: Inspo; styleName?: string }) {
  return (
    <Link
      href={`/inspo/${inspo.id}`}
      className="block transition-transform duration-150 ease-out active:scale-[0.97]"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- served by an authenticated route, not the image optimizer */}
      <img
        src={inspo.imageUrl}
        alt={inspo.analysis?.summary ?? "Inspiration picture"}
        className="aspect-[4/5] w-full rounded-[20px] bg-fill object-cover"
        loading="lazy"
      />
      <p className="truncate px-1 pt-2 text-subhead font-semibold text-label">
        {inspo.analysis ? inspoName(inspo.analysis) : "Not read yet"}
      </p>
      {styleName ? <p className="mt-0.5 truncate px-1 text-footnote text-label-2">For {styleName}</p> : null}
    </Link>
  );
}

/**
 * The wall of saved pictures. Shared by /inspo and the Inspo segment on Looks,
 * so both read as the same shelf.
 */
export function InspoGrid({
  inspos,
  styles = [],
  className,
}: {
  inspos: Inspo[];
  styles?: InspoStyleName[];
  className?: string;
}) {
  if (inspos.length === 0) {
    return (
      <EmptyState
        icon={ImageIcon}
        title="Bring a look you like"
        body="Paste a Pinterest link or add a photo. Fitsss finds the closest pieces you own."
        action={
          <Button className="w-full" asChild>
            <Link href="/inspo/new">Add a picture</Link>
          </Button>
        }
      />
    );
  }

  const nameOf = new Map(styles.map((style) => [style.id, style.name]));

  return (
    <div className={className ?? "grid grid-cols-2 gap-x-3 gap-y-5 px-4 pt-2"}>
      {inspos.map((inspo) => (
        <InspoTile
          key={inspo.id}
          inspo={inspo}
          styleName={inspo.styleId ? nameOf.get(inspo.styleId) : undefined}
        />
      ))}
    </div>
  );
}
