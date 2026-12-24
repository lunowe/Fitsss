import { Screen } from "@/components/shell";

/** Skeleton closet: the real layout, drained of colour, pulsing as one. */
export default function ClosetLoading() {
  return (
    <Screen hasBottomBar>
      <div role="status" aria-label="Loading your closet" className="animate-pulse pt-[calc(env(safe-area-inset-top)+44px)] motion-reduce:animate-none">
        <div className="px-4 pb-2 pt-1">
          <div className="h-10 w-40 rounded-lg bg-fill" />
          <div className="mt-1.5 h-4 w-36 rounded bg-fill" />
        </div>

        <div className="flex gap-2 overflow-hidden px-4 pb-2.5 pt-1.5">
          {[48, 84, 96, 112].map((width) => (
            <div key={width} className="h-[38px] shrink-0 rounded-full bg-fill" style={{ width }} />
          ))}
        </div>

        <div className="space-y-7">
          {[0, 1].map((section) => (
            <section key={section}>
              <div className="mb-2 px-4">
                <div className="h-4 w-16 rounded bg-fill" />
              </div>
              <div className="grid grid-cols-3 gap-2 px-4">
                {[0, 1, 2, 3, 4, 5].map((tile) => (
                  <div key={tile} className="h-[172px] rounded-[20px] bg-card" />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </Screen>
  );
}
