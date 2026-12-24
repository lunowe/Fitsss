import type { Metadata } from "next";
import Link from "next/link";

import { Silhouette } from "@/components/silhouettes";
import { paperHex } from "@/domain";

export const metadata: Metadata = {
  title: "Not found",
};

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-[calc(env(safe-area-inset-top)+28px)] text-black" style={{ backgroundColor: paperHex("butter") }}>
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col">
        <h1 className="text-display text-[clamp(52px,17.5vw,84px)]">
          <span className="block" style={{ fontStretch: "74%" }}>
            Nothing
          </span>
          <span className="block" style={{ fontStretch: "68%" }}>
            on this rail
          </span>
        </h1>
        <p className="mt-4 text-body">The link is old, or somebody stopped sharing it.</p>
        <div className="flex min-h-0 flex-1 items-center justify-center py-6" aria-hidden>
          <Silhouette typeId="sneakers" variant="high-top" color="#c8322b" width="62%" height="100%" className="max-h-[260px] -rotate-12" />
        </div>
        <Link
          href="/"
          className="flex h-[54px] items-center justify-center rounded-full bg-black text-headline text-white transition-transform duration-150 ease-out active:scale-[0.97]"
        >
          Go to Fitsss
        </Link>
      </div>
    </main>
  );
}
