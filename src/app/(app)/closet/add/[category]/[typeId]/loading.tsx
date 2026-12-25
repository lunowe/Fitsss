import { StageSkeleton } from "@/components/closet/PaperStage";
import { Screen } from "@/components/shell";

export default function ConfiguratorLoading() {
  return (
    <Screen>
      <StageSkeleton className="h-[clamp(196px,36dvh,340px)]" />
    </Screen>
  );
}
