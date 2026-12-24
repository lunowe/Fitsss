"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { InsetGroup, Row, Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

/** Who is signed in, and the two ways to stop being. */
export function AccountRows({ name, email }: { name: string; email: string }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      const { error: failed } = await authClient.signOut();
      if (failed) throw failed;
      router.push("/login");
      router.refresh();
    } catch {
      toast("Could not sign you out. Check your connection.");
      setSigningOut(false);
    }
  }

  async function deleteAccount() {
    if (!password || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      const { error: failed } = await authClient.deleteUser({ password });
      if (failed) {
        setError(
          failed.code === "INVALID_PASSWORD"
            ? "That password is not right."
            : failed.status === 429
              ? "Too many tries. Wait a minute and try again."
              : "Your account could not be deleted. Try again.",
        );
        setDeleting(false);
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      setError("Your account could not be deleted. Check your connection.");
      setDeleting(false);
    }
  }

  return (
    <>
      <InsetGroup>
        <Row title={name || "Signed in"} subtitle={email} />
        <Row title={signingOut ? "Signing out…" : "Sign out"} disabled={signingOut} onClick={() => void signOut()} />
        <Row
          title="Delete account"
          destructive
          onClick={() => {
            setPassword("");
            setError(null);
            setOpen(true);
          }}
        />
      </InsetGroup>

      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Delete your account?"
        footer={
          <div className="space-y-2">
            {error ? (
              <p role="alert" className="text-footnote text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" form="delete-account" variant="destructive" className="w-full" disabled={!password || deleting}>
              {deleting ? "Deleting…" : "Delete everything"}
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setOpen(false)} disabled={deleting}>
              Keep my account
            </Button>
          </div>
        }
      >
        <form
          id="delete-account"
          onSubmit={(event) => {
            event.preventDefault();
            void deleteAccount();
          }}
        >
          <p className="text-callout text-label-2">
            Your closet, looks, log and shared links are erased for good. Nobody can bring them back.
          </p>
          <label htmlFor="delete-password" className="mb-2 mt-5 block text-subhead font-semibold">
            Your password
          </label>
          <Input
            id="delete-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="text-body"
          />
        </form>
      </Sheet>
    </>
  );
}
