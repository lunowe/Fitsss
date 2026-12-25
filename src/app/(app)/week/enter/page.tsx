import type { Metadata } from "next";

import { EnterScreen } from "@/components/week/EnterScreen";
import { getEnterPage } from "@/server/week-queries";

export const metadata: Metadata = { title: "Enter a fit" };

export default async function EnterWeekPage() {
  return <EnterScreen page={await getEnterPage()} />;
}
