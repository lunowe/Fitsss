import { StageSkeleton } from "@/components/closet/PaperStage";
import { Screen } from "@/components/shell";

export default function PieceLoading() {
  return (
    <Screen>
      <StageSkeleton className="h-[clamp(300px,58dvh,560px)]" />
    </Screen>
  );
}
