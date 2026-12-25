"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

import { AuthHero } from "./auth-hero";

type FieldName = "name" | "email" | "password";
type Errors = Partial<Record<FieldName, string>>;

const MIN_PASSWORD = 8;

/** 17px text keeps iOS from zooming on focus. */
function Field({
  name,
  label,
  hint,
  error,
  trailing,
  className,
  ...props
}: Omit<ComponentProps<"input">, "name"> & {
  name: FieldName;
  label: string;
  hint?: string;
  error?: string;
  trailing?: ReactNode;
}) {
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-subhead font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={name}
          name={name}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${name}-note` : undefined}
          className={cn(
            "h-12 w-full rounded-xl bg-fill px-3.5 text-body text-label outline-none focus-visible:ring-2 focus-visible:ring-tint",
            Boolean(trailing) && "pr-13",
            error && "ring-2 ring-destructive",
            className,
          )}
          {...props}
        />
        {trailing}
      </div>
      {note ? (
        <p
          id={`${name}-note`}
          role={error ? "alert" : undefined}
          className={cn("mt-1.5 text-footnote", error ? "text-destructive" : "text-label-2")}
        >
          {note}
        </p>
      ) : null}
    </div>
  );
}

function check(mode: "login" | "register", values: Record<FieldName, string>): Errors {
  const errors: Errors = {};
  if (mode === "register" && !values.name) errors.name = "Tell us what to call you.";
  if (!values.email) errors.email = "Enter your email.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = "That does not look like an email address.";
  if (!values.password) errors.password = "Enter a password.";
  else if (mode === "register" && values.password.length < MIN_PASSWORD)
    errors.password = `Use at least ${MIN_PASSWORD} characters.`;
  return errors;
}

/** Better Auth's codes, in words. The field decides where the message lands. */
function explain(error: { code?: string; status: number }): Errors | string {
  if (error.status === 429) return "Too many tries. Wait a minute, then try again.";
  switch (error.code) {
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return { email: "This email already has a closet. Sign in instead." };
    case "INVALID_EMAIL_OR_PASSWORD":
      return "Email and password do not match.";
    case "INVALID_EMAIL":
      return { email: "That does not look like an email address." };
    case "PASSWORD_TOO_SHORT":
      return { password: `Use at least ${MIN_PASSWORD} characters.` };
    case "PASSWORD_TOO_LONG":
      return { password: "That password is too long." };
    default:
      return "Something went wrong on our side. Try again.";
  }
}

export function AuthForm({ mode, next, hasNext = false }: { mode: "login" | "register"; next: string; hasNext?: boolean }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");
  const [pending, setPending] = useState(false);
  const [visible, setVisible] = useState(false);
  const isLogin = mode === "login";

  function show(found: Errors) {
    setErrors(found);
    const first = (["name", "email", "password"] as const).find((field) => found[field]);
    if (first) form.current?.querySelector<HTMLInputElement>(`#${first}`)?.focus();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const values = {
      name: String(data.get("name") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      password: String(data.get("password") ?? ""),
    };
    setFailure("");
    const found = check(mode, values);
    show(found);
    if (Object.keys(found).length) return;

    setPending(true);
    const { email, password, name } = values;
    const result = await (
      isLogin ? authClient.signIn.email({ email, password }) : authClient.signUp.email({ email, password, name })
    ).catch(() => null);

    if (!result || (result.error && !result.error.status)) {
      setPending(false);
      setFailure("Couldn't reach the server. Check your connection and try again.");
      return;
    }
    if (result.error) {
      setPending(false);
      const reason = explain(result.error);
      if (typeof reason === "string") setFailure(reason);
      else show(reason);
      return;
    }
    // Stays pending until the next screen replaces this one.
    router.push(next);
  }

  /** An error goes away as soon as you start fixing it. */
  const fix = (field: FieldName) => () => {
    if (errors[field]) setErrors({ ...errors, [field]: undefined });
  };

  const switchHref = `${isLogin ? "/register" : "/login"}${hasNext ? `?next=${encodeURIComponent(next)}` : ""}`;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">
      <AuthHero start={isLogin ? 0 : 1} />

      <div className="relative -mt-7 shrink-0 rounded-t-[28px] bg-card px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-6">
        <h1 className="text-title-1 text-[clamp(23px,7.4vw,28px)]">{isLogin ? "Welcome back" : "Open your closet"}</h1>

        <form ref={form} className="mt-4 space-y-3.5" onSubmit={onSubmit} noValidate>
          {isLogin ? null : (
            <Field
              name="name"
              label="Name"
              type="text"
              autoComplete="name"
              autoCapitalize="words"
              enterKeyHint="next"
              maxLength={80}
              error={errors.name}
              onChange={fix("name")}
            />
          )}
          <Field
            name="email"
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            error={errors.email}
            onChange={fix("email")}
          />
          <Field
            name="password"
            label="Password"
            type={visible ? "text" : "password"}
            autoComplete={isLogin ? "current-password" : "new-password"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            maxLength={128}
            hint={isLogin ? undefined : `At least ${MIN_PASSWORD} characters`}
            error={errors.password}
            onChange={fix("password")}
            trailing={
              <button
                type="button"
                onClick={() => setVisible(!visible)}
                aria-label="Show password"
                aria-pressed={visible}
                className="absolute inset-y-0 right-0.5 flex w-12 items-center justify-center text-label-2 active:opacity-60"
              >
                {visible ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
              </button>
            }
          />

          {failure ? (
            <p role="alert" className="text-subhead text-destructive">
              {failure}
            </p>
          ) : null}

          <Button type="submit" className="!mt-5 w-full" disabled={pending}>
            {pending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : null}
            {isLogin ? (pending ? "Signing in" : "Sign in") : pending ? "Creating your closet" : "Create account"}
          </Button>
        </form>

        <p className="mt-1 text-center text-subhead text-label-2">
          {isLogin ? "New here? " : "Been here before? "}
          <Link className="inline-flex min-h-11 items-center font-medium text-tint active:opacity-60" href={switchHref}>
            {isLogin ? "Create an account" : "Sign in"}
          </Link>
        </p>
      </div>
    </main>
  );
}
