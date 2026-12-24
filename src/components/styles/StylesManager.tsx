"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Ellipsis, Loader2, PenLine, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { FitSheet, OutfitSheet } from "@/components/outfit";
import { Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Block, OutfitSlots } from "@/domain";
import { archiveStyle, createStyle, reorderStyles } from "@/server/styles";
import type { Style } from "@/server/styles-queries";
import { MAX_ACTIVE_STYLES } from "@/server/styles-validate";

import { STARTER_STYLES, type StarterStyle } from "./starters";
import { StyleSheet } from "./StyleSheet";

const MENU_ITEM = "min-h-11 gap-3 px-3 text-body [&>svg]:size-[18px]";
const THUMB = "w-[84px] shrink-0 rounded-[14px]";

/**
 * The Styles screen body: your styles, each shown on a fit from your own
 * closet, then ready-made ones to add with one tap.
 */
export function StylesManager({
  styles,
  blocks,
  examples,
}: {
  styles: Style[];
  blocks: Block[];
  /** Per style id: a fit the closet can make in that style. */
  examples: Record<string, OutfitSlots>;
}) {
  const router = useRouter();
  const [items, setItems] = useState(styles);
  const [editing, setEditing] = useState<Style | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Bumped on every open so StyleSheet remounts and re-seeds its fields.
  const [sheetSession, setSheetSession] = useState(0);
  const [confirm, setConfirm] = useState<Style | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // `items` is the optimistic order shown while a reorder is in flight; it
  // snaps back to the server's order as soon as fresh props arrive.
  const [source, setSource] = useState(styles);
  if (source !== styles) {
    setSource(styles);
    setItems(styles);
  }

  const atLimit = items.length >= MAX_ACTIVE_STYLES;
  const taken = new Set(items.map((style) => style.name.toLowerCase()));
  const starters = atLimit ? [] : STARTER_STYLES.filter((starter) => !taken.has(starter.name.toLowerCase()));

  function openSheet(style: Style | null) {
    setEditing(style);
    setSheetSession((session) => session + 1);
    setSheetOpen(true);
  }

  function askDelete(style: Style) {
    setConfirm(style);
    setConfirmOpen(true);
  }

  function move(index: number, delta: number) {
    const before = items;
    const next = [...items];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next);
    startTransition(async () => {
      try {
        const result = await reorderStyles(next.map((style) => style.id));
        if (!result.ok) throw new Error();
        router.refresh();
      } catch {
        setItems(before);
        toast("Could not save the new order");
      }
    });
  }

  function addStarter(starter: StarterStyle) {
    setAdding(starter.name);
    startTransition(async () => {
      try {
        const { name, description, rules } = starter;
        const result = await createStyle({ name, description, rules });
        if (!result.ok) {
          toast(result.errors[0] ?? `Could not add ${name}`);
          return;
        }
        toast(`${name} added`);
        router.refresh();
      } catch {
        toast(`Could not add ${starter.name}. Check your connection.`);
      } finally {
        setAdding(null);
      }
    });
  }

  function remove(style: Style) {
    startTransition(async () => {
      try {
        const result = await archiveStyle(style.id);
        if (!result.ok) {
          toast(result.errors[0] ?? "Could not delete this style");
          return;
        }
        setConfirmOpen(false);
        toast("Style deleted");
        router.refresh();
      } catch {
        toast("Could not delete this style. Check your connection.");
      }
    });
  }

  // Before the first style, the ready-made ones go first.
  const writeOwn = atLimit ? null : (
    <Button variant={items.length ? "default" : "secondary"} className="w-full" onClick={() => openSheet(null)}>
      <Plus size={20} aria-hidden /> Write your own
    </Button>
  );

  return (
    <>
      <div className="space-y-8 px-4 pt-2">
        {items.length ? (
          <section>
            <ul className="overflow-hidden rounded-xl bg-card">
              {items.map((style, index) => {
                // Until the closet can make a fit, a ready-made style keeps its own picture.
                const starter = STARTER_STYLES.find((entry) => entry.name === style.name);
                return (
                <li key={style.id} className="relative flex items-stretch [&+li]:border-t [&+li]:border-separator">
                  <button
                    type="button"
                    onClick={() => openSheet(style)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 py-3 pl-3 text-left transition-colors duration-100 active:bg-fill"
                  >
                    {examples[style.id] ? (
                      <OutfitSheet blocks={blocks} slots={examples[style.id]} className={THUMB} />
                    ) : starter ? (
                      <FitSheet pieces={starter.pieces} className={THUMB} />
                    ) : null}
                    <span className="min-w-0 flex-1 py-1">
                      <span className="line-clamp-2 text-headline">{style.name}</span>
                      {style.description ? (
                        <span className="mt-1 line-clamp-2 text-subhead text-label-2">{style.description}</span>
                      ) : null}
                      {style.rules ? (
                        <span className="mt-1 line-clamp-1 text-footnote text-label-2">{style.rules.split("\n").join(", ")}</span>
                      ) : null}
                    </span>
                  </button>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={`More for ${style.name}`}
                      className="flex w-12 shrink-0 items-center justify-center text-label-2 transition-opacity duration-150 active:opacity-50"
                    >
                      <Ellipsis size={22} aria-hidden />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-[200px] rounded-2xl">
                      <DropdownMenuItem className={MENU_ITEM} onSelect={() => openSheet(style)}>
                        <PenLine aria-hidden /> Edit
                      </DropdownMenuItem>
                      {index > 0 ? (
                        <DropdownMenuItem className={MENU_ITEM} disabled={pending} onSelect={() => move(index, -1)}>
                          <ArrowUp aria-hidden /> Move up
                        </DropdownMenuItem>
                      ) : null}
                      {index < items.length - 1 ? (
                        <DropdownMenuItem className={MENU_ITEM} disabled={pending} onSelect={() => move(index, 1)}>
                          <ArrowDown aria-hidden /> Move down
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuItem className={MENU_ITEM} variant="destructive" onSelect={() => askDelete(style)}>
                        <Trash2 aria-hidden /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
                );
              })}
            </ul>
            <p className="mt-2.5 px-1 text-footnote text-label-2 text-pretty">
              {atLimit
                ? `${MAX_ACTIVE_STYLES} styles is the limit. Delete one to add another.`
                : "Today starts on Any. Pick a style there and your fits follow it."}
            </p>
          </section>
        ) : (
          <p className="text-body text-label-2">
            Pick the ones you actually wear. Your fits lean towards them, and you can change every word later.
          </p>
        )}

        {items.length ? writeOwn : null}

        {starters.length ? (
          <section>
            <h2 className="text-title-2">{items.length ? "Add another" : "Start with one of these"}</h2>
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-5">
              {starters.map((starter) => (
                <button
                  key={starter.name}
                  type="button"
                  aria-label={`Add ${starter.name}`}
                  disabled={pending}
                  onClick={() => addStarter(starter)}
                  className="block text-left transition-[transform,opacity] duration-150 ease-out active:scale-[0.97] disabled:opacity-60"
                >
                  <FitSheet pieces={starter.pieces} className="rounded-[20px]" />
                  <span className="mt-2 flex items-center gap-2 px-1">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-subhead font-semibold">{starter.name}</span>
                      <span className="mt-0.5 block text-footnote text-label-2">{starter.blurb}</span>
                    </span>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-ink-fg">
                      {adding === starter.name ? (
                        <Loader2 size={16} strokeWidth={2.5} className="animate-spin motion-reduce:animate-none" aria-hidden />
                      ) : (
                        <Plus size={18} strokeWidth={2.5} aria-hidden />
                      )}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {items.length ? null : writeOwn}
      </div>

      <StyleSheet
        key={sheetSession}
        style={editing}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onRequestDelete={(style) => {
          setSheetOpen(false);
          askDelete(style);
        }}
      />

      <Sheet open={confirmOpen} onOpenChange={setConfirmOpen} title={confirm ? `Delete ${confirm.name}?` : "Delete style"}>
        <p className="text-callout text-label-2">Fits you saved with it stay in Looks.</p>
        <div className="mt-5 space-y-2 pb-2">
          <Button variant="destructive" className="w-full" disabled={pending} onClick={() => confirm && remove(confirm)}>
            {pending ? "Deleting…" : "Delete"}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setConfirmOpen(false)}>
            Cancel
          </Button>
        </div>
      </Sheet>
    </>
  );
}
