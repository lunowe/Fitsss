import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { AuthForm } from "../auth-form";
import { safeNext } from "../next-path";

export const metadata: Metadata = {
  title: "Sign in",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const target = safeNext(next, "");
  if (await getSession()) redirect(target || "/today");
  return <AuthForm mode="login" next={target || "/today"} hasNext={target !== ""} />;
}
