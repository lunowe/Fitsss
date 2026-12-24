import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Configurator } from "@/components/closet/add/Configurator";
import { CATEGORIES, getPieceType } from "@/domain";
import { closetSummary } from "@/server/blocks-queries";

export async function generateMetadata({
  params,
}: PageProps<"/closet/add/[category]/[typeId]">): Promise<Metadata> {
  const { typeId } = await params;
  return { title: getPieceType(typeId)?.label ?? "Add pieces" };
}

export default async function ConfigurePiecePage({ params }: PageProps<"/closet/add/[category]/[typeId]">) {
  const { category, typeId } = await params;
  const type = getPieceType(typeId);
  if (!type || type.category !== category) notFound();

  const { byCategory } = await closetSummary();
  return <Configurator type={type} owned={CATEGORIES.filter((c) => byCategory[c] > 0)} />;
}
