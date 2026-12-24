"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";

import { BottomBar } from "@/components/shell";
import { Button } from "@/components/ui/button";

import { count as countOf } from "../labels";
import { ReadySheet } from "./ReadySheet";
import { useCart } from "./useCart";

/**
 * The action bar of the closet and the add screens. While picked pieces are
 * still waiting it says so, wherever you wandered off to.
 */
export function ReadyBar({ addLink = false }: { addLink?: boolean }) {
  const { count } = useCart();
  const [open, setOpen] = useState(false);
  if (count === 0 && !addLink) return null;
  return (
    <>
      <BottomBar>
        {addLink ? (
          <Button variant={count ? "secondary" : "default"} className={count ? "shrink-0 px-5" : "w-full"} asChild>
            <Link href="/closet/add">
              <Plus size={20} aria-hidden /> {count ? "More" : "Add pieces"}
            </Link>
          </Button>
        ) : null}
        {count ? (
          <Button className="min-w-0 flex-1 tabular-nums" onClick={() => setOpen(true)}>
            {countOf(count, "piece")} ready to add
          </Button>
        ) : null}
      </BottomBar>
      <ReadySheet open={open} onOpenChange={setOpen} />
    </>
  );
}
