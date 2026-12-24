import type { Metadata } from "next";

import { TypeWall } from "@/components/closet/add/TypeWall";

export const metadata: Metadata = {
  title: "Add pieces",
};

export default function AddPiecesPage() {
  return <TypeWall />;
}
