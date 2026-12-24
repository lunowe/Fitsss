import { notFound, redirect } from "next/navigation";

import { CATEGORIES } from "@/domain";

/** Categories are sections of the add page now; old links still land on theirs. */
export default async function AddCategoryPage({ params }: PageProps<"/closet/add/[category]">) {
  const { category } = await params;
  if (!(CATEGORIES as readonly string[]).includes(category)) notFound();
  redirect(`/closet/add#${category}`);
}
