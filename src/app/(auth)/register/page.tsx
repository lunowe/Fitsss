import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { AuthForm } from "../auth-form";
import { safeNext } from "../next-path";

export const metadata: Metadata = {
  title: "Create account",
};

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { next } = await searchParams;
  const target = safeNext(next, "");
  if (await getSession()) redirect(target || "/today");
  return <AuthForm mode="register" next={target || "/welcome"} hasNext={target !== ""} />;
}
