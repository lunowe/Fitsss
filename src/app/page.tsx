import { redirect } from "next/navigation";

import { Landing } from "@/components/landing/Landing";
import { getSession } from "@/lib/session";

export default async function Home() {
  if (await getSession()) redirect("/today");
  return <Landing />;
}
