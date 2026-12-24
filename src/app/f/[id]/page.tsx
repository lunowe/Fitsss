import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Wordmark } from "@/components/brand/Wordmark";
import { FitSheet, ScoreBadge, backdropOf } from "@/components/outfit";
import { OwnerPanel } from "@/components/share/OwnerPanel";
import { SetType } from "@/components/share/SetType";
import { VotePanel } from "@/components/share/VotePanel";
import { InsetGroup, Row } from "@/components/shell";
import { Silhouette, silhouetteOf } from "@/components/silhouettes";
import { Button } from "@/components/ui/button";
import { BACKDROPS, getBackdrop, verdictFor, type SharedFit } from "@/domain";
import { getSession } from "@/lib/session";
import { fitUrl } from "@/lib/share/site";
import { setType, titleOf } from "@/lib/share/type";
import { VOTER_COOKIE, isVoterId, totalVotes } from "@/lib/share/votes";
import { plainWords } from "@/lib/share/words";
import { countVotes, getSharedFit, getVote } from "@/server/share-queries";

const paperOf = (fit: SharedFit) => getBackdrop(fit.backdrop) ?? backdropOf(fit.pieces);

/** "White tee, denim jeans and red sneakers." */
function inWords(fit: SharedFit): string {
  const [first, ...rest] = fit.pieces.map(plainWords);
  const others = rest.map((words) => words.toLowerCase());
  if (!others.length) return `${first}.`;
  return `${[first, ...others.slice(0, -1)].join(", ")} and ${others.at(-1)}.`;
}

export async function generateMetadata({ params }: PageProps<"/f/[id]">): Promise<Metadata> {
  const shared = await getSharedFit((await params).id);
  const robots = { index: false, follow: true };
  if (!shared) return { title: "This fit is gone", robots };
  const { fit } = shared;
  const title = `${fit.name}. Would you wear it?`;
  const description = `${inWords(fit)} Scored ${fit.score} out of 100. Vote with one tap.`;
  return {
    title: fit.name,
    description,
    robots,
    alternates: { canonical: `/f/${fit.id}` },
    openGraph: { type: "website", siteName: "Fitsss", title, description, url: `/f/${fit.id}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

export async function generateViewport({ params }: PageProps<"/f/[id]">): Promise<Viewport> {
  const shared = await getSharedFit((await params).id);
  return shared ? { themeColor: paperOf(shared.fit).hex } : {};
}

export default async function SharedFitPage({ params }: PageProps<"/f/[id]">) {
  const { id } = await params;
  const shared = await getSharedFit(id);
  if (!shared) notFound();
  const { fit, ownerId } = shared;

  const cookie = (await cookies()).get(VOTER_COOKIE)?.value;
  const [session, counts, vote] = await Promise.all([getSession(), countVotes([id]), getVote(id, isVoterId(cookie) ? cookie : null)]);
  const votes = counts.get(id)!;
  const isOwner = session?.user.id === ownerId;

  const paper = paperOf(fit);
  // The closing panel is cut from another roll, so the page changes scene.
  const next = BACKDROPS[(BACKDROPS.findIndex((b) => b.id === paper.id) + 3) % BACKDROPS.length];
  const cta = session ? { href: "/mix", label: "Shuffle my closet" } : { href: "/", label: "What would your closet make?" };
  const title = setType(titleOf(fit.name), { width: 100, height: 34, maxLines: 2, maxSize: 26 });
  const question = setType("What would your closet make?", { width: 100, height: 90, maxLines: 4 });

  const score = (
    <div className="shrink-0 text-right">
      <p className="text-footnote font-semibold">{verdictFor(fit.score)}</p>
      <ScoreBadge score={fit.score} className="mt-1 block text-[52px] leading-[0.75]" />
    </div>
  );

  return (
    <main className="flex-1 bg-bg">
      <section style={{ backgroundColor: paper.hex, color: paper.ink }}>
        <div className="mx-auto flex min-h-svh w-full max-w-[480px] flex-col px-4 pb-[calc(env(safe-area-inset-bottom)+8px)] pt-[calc(env(safe-area-inset-top)+14px)]">
          <header className="flex h-8 items-center justify-between">
            <Link href="/" className="-m-2 p-2 text-[24px]" aria-label="Fitsss">
              <Wordmark />
            </Link>
            {fit.byline ? <p className="text-subhead font-semibold">by {fit.byline}</p> : null}
          </header>

          <div className="@container mt-5 [@media(max-height:700px)]:mt-3">
            <SetType as="h1" set={title} per={100} label={fit.name} />
          </div>

          <div className="relative my-2 min-h-[272px] flex-1">
            <div className="absolute inset-0 flex justify-center">
              <FitSheet pieces={fit.pieces} backdrop={paper.id} enter className="h-full w-auto max-w-full overflow-visible rounded-none" />
            </div>
          </div>

          {isOwner ? (
            <OwnerPanel url={fitUrl(id)} name={fit.name} paper={paper.hex} score={score} votes={votes} />
          ) : (
            <VotePanel
              id={id}
              paper={paper.hex}
              ink={paper.ink}
              score={score}
              initialVote={vote}
              initialVotes={vote ? votes : null}
              total={totalVotes(votes)}
              next={cta}
            />
          )}
        </div>
      </section>

      <section className="mx-auto w-full max-w-[480px] px-4 py-10">
        <h2 className="text-title-2">What’s in it</h2>
        <InsetGroup className="mt-3">
          {fit.pieces.map((piece, i) => (
            <Row key={i} leading={<Silhouette {...silhouetteOf(piece)} size={40} />} title={<span className="whitespace-normal">{plainWords(piece)}</span>} />
          ))}
        </InsetGroup>
      </section>

      {isOwner ? null : (
        <section style={{ backgroundColor: next.hex, color: next.ink }}>
          <div className="mx-auto w-full max-w-[480px] px-4 pb-[calc(env(safe-area-inset-bottom)+40px)] pt-14">
            <div className="@container">
              <SetType as="h2" set={question} per={100} label="What would your closet make?" />
            </div>
            <p className="mt-6 max-w-[34ch] text-body">
              Tap in what you own, shuffle it, and see what scores. No photos needed.
            </p>
            <Button asChild className="mt-6 w-full" style={{ backgroundColor: next.ink, color: next.hex }}>
              <Link href={cta.href}>{session ? cta.label : "Try it with yours"}</Link>
            </Button>
          </div>
        </section>
      )}
    </main>
  );
}
