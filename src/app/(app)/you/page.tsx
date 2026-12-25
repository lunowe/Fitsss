import type { Metadata } from "next";
import { Archive, BookMarked, Cpu, LayoutList, Sparkles } from "lucide-react";

import { typeLabelOf } from "@/components/closet/labels";
import { PaperBar } from "@/components/log/PaperBar";
import { SharedFitsList } from "@/components/share/SharedFitsList";
import { InsetGroup, Row, RowIcon, Screen, SectionHeader } from "@/components/shell";
import { AccountRows } from "@/components/you/AccountRows";
import { AppearanceControl } from "@/components/you/AppearanceControl";
import { ClosetPoster } from "@/components/you/ClosetPoster";
import { LogFacts } from "@/components/you/LogFacts";
import { PaperPiece, PieceShelf } from "@/components/you/PaperPiece";
import { logFacts, mostWorn, restingPieces, wearsPerPiece } from "@/domain/log";
import { dayKey } from "@/lib/day";
import { isAdmin, requireUser } from "@/lib/session";
import { getTimeZone } from "@/lib/timezone";
import { listBlocks } from "@/server/blocks-queries";
import { getFitLog } from "@/server/log-queries";
import { listMySharedFits } from "@/server/share-queries";
import { listStyles } from "@/server/styles-queries";
import { getTasteOverview } from "@/server/taste-queries";

export const metadata: Metadata = {
  title: "You",
};

const APP_VERSION = "0.1.0";
/** Enough to pick from without turning the shelf into a guilt trip. */
const MAX_RESTING = 12;

export default async function YouPage() {
  const [user, taste, allBlocks, log, styles, shared, timeZone] = await Promise.all([
    requireUser(),
    getTasteOverview(),
    listBlocks({ includeArchived: true }),
    getFitLog(),
    listStyles(),
    listMySharedFits(),
    getTimeZone(),
  ]);

  const admin = await isAdmin(user.id);
  const blocks = allBlocks.filter((block) => !block.archivedAt);
  const archived = allBlocks.length - blocks.length;
  const wears = wearsPerPiece(log.fits);
  const facts = logFacts(allBlocks, log.fits);
  const resting = restingPieces(blocks, wears, log.today, (date) => dayKey(date, timeZone)).slice(0, MAX_RESTING);

  const notes = [taste.overall, ...Object.values(taste.byStyle)].reduce(
    (total, profile) => total + profile.lines.length + profile.avoid.length,
    0,
  );

  return (
    <Screen>
      <PaperBar title="You" ink="currentColor">
        <ClosetPoster
          firstName={user.name.trim().split(/\s+/)[0] ?? ""}
          blocks={blocks}
          top={mostWorn(blocks, wears)}
          streak={log.streak}
        />
      </PaperBar>

      <div className="space-y-8 pt-7">
        {facts.length ? (
          <section>
            <h2 className="px-4 text-title-2">From your log</h2>
            <div className="mt-3">
              <LogFacts facts={facts} blocks={allBlocks} />
            </div>
          </section>
        ) : null}

        {resting.length ? (
          <section>
            <h2 className="px-4 text-title-2">Waiting in the back</h2>
            <p className="mt-0.5 px-4 text-subhead text-label-2">
              Not in your log for two months. Tap one to build a fit around it.
            </p>
            <PieceShelf className="mt-3">
              {resting.map(({ block, lastDay, idleDays }) => (
                <PaperPiece
                  key={block.id}
                  block={block}
                  href={`/today?pin=${block.id}`}
                  title={block.nickname ?? typeLabelOf(block)}
                  caption={lastDay ? `${idleDays} days ago` : "Never logged"}
                />
              ))}
            </PieceShelf>
          </section>
        ) : null}

        <section className="px-4">
          <InsetGroup>
            <Row
              leading={
                <RowIcon>
                  <BookMarked aria-hidden />
                </RowIcon>
              }
              title="Styles"
              trailing={styles.length || undefined}
              href="/styles"
            />
            <Row
              leading={
                <RowIcon>
                  <Sparkles aria-hidden />
                </RowIcon>
              }
              title="Taste notes"
              trailing={notes || undefined}
              href="/you/taste"
            />
            <Row
              leading={
                <RowIcon>
                  <Archive aria-hidden />
                </RowIcon>
              }
              title="Archived pieces"
              trailing={archived || undefined}
              href="/closet/archived"
            />
          </InsetGroup>
        </section>

        <section className="px-4">
          <SectionHeader>Setup</SectionHeader>
          <InsetGroup>
            <Row
              leading={
                <RowIcon>
                  <Cpu aria-hidden />
                </RowIcon>
              }
              title="AI model"
              href="/you/model"
            />
            {admin ? (
              <Row
                leading={
                  <RowIcon>
                    <LayoutList aria-hidden />
                  </RowIcon>
                }
                title="Content"
                subtitle="Categories, piece types, artwork"
                href="/you/content"
              />
            ) : null}
          </InsetGroup>
        </section>

        {shared.length ? (
          <section>
            <h2 className="px-4 text-title-2">Shared fits</h2>
            <div className="mt-3 px-4">
              <SharedFitsList fits={shared} />
            </div>
          </section>
        ) : null}

        <section className="px-4">
          <SectionHeader>Appearance</SectionHeader>
          <AppearanceControl />
        </section>

        <section className="px-4">
          <SectionHeader>Account</SectionHeader>
          <AccountRows name={user.name} email={user.email} />
        </section>

        <p className="text-center text-footnote text-label-2">Fitsss {APP_VERSION}</p>
      </div>
    </Screen>
  );
}
