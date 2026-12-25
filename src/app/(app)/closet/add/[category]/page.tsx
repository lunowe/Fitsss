import { notFound, redirect } from "next/navigation";

import { getCatalogCategory } from "@/domain";
import { applyUserCatalog } from "@/server/catalog-queries";

/** Categories are sections of the add page now; old links still land on theirs. */
export default async function AddCategoryPage({ params }: PageProps<"/closet/add/[category]">) {
  const { category } = await params;
  await applyUserCatalog();
  if (!getCatalogCategory(category)) notFound();
  redirect(`/closet/add#${category}`);
}
