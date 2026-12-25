import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Configurator } from "@/components/closet/add/Configurator";
import { CATEGORIES, categoryIdOf, getPieceType } from "@/domain";
import { closetSummary } from "@/server/blocks-queries";
import { applyUserCatalog } from "@/server/catalog-queries";

export async function generateMetadata({
  params,
}: PageProps<"/closet/add/[category]/[typeId]">): Promise<Metadata> {
  const { typeId } = await params;
  await applyUserCatalog();
  return { title: getPieceType(typeId)?.label ?? "Add pieces" };
}

export default async function ConfigurePiecePage({ params }: PageProps<"/closet/add/[category]/[typeId]">) {
  const { category, typeId } = await params;
  const { byCategory } = await closetSummary();
  await applyUserCatalog();
  const type = getPieceType(typeId);
  if (!type || categoryIdOf(type) !== category) notFound();

  return <Configurator type={type} owned={CATEGORIES.filter((c) => byCategory[c] > 0)} />;
}
