import type { Metadata } from "next";

import { TypeWall } from "@/components/closet/add/TypeWall";
import { applyUserCatalog } from "@/server/catalog-queries";

export const metadata: Metadata = {
  title: "Add pieces",
};

export default async function AddPiecesPage() {
  await applyUserCatalog();
  return <TypeWall />;
}
