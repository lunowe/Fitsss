import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { eq } from "drizzle-orm";
import { bearer } from "better-auth/plugins/bearer";
import { db } from "@/db";
import * as schema from "@/db/schema";

function envList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

const trustedProxies = envList(process.env.TRUSTED_PROXIES);

export const auth = betterAuth({
  // A native client cannot carry the session cookie, so sign-in also returns
  // the token in `set-auth-token` and `Authorization: Bearer <token>` is
  // accepted on the way back in. The web app keeps using the cookie.
  plugins: [bearer()],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  trustedOrigins: [...envList(process.env.BETTER_AUTH_URL), ...envList(process.env.TRUSTED_ORIGINS)],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  user: {
    deleteUser: {
      enabled: true,
      // Everything else hangs off the user row and cascades.
      afterDelete: async (user) => {
        await db.delete(schema.usageCounters).where(eq(schema.usageCounters.scope, user.id));
      },
    },
  },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  // Per client IP, kept in memory: each server instance counts for itself.
  rateLimit: {
    enabled: true,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 10 },
      "/delete-user": { window: 60, max: 5 },
    },
  },
  advanced: {
    ipAddress: trustedProxies.length > 0 ? { trustedProxies } : {},
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Better Auth lets a session younger than a day delete the account
      // without a password. A borrowed phone should not be enough.
      if (ctx.path === "/delete-user" && !ctx.body?.password) {
        throw new APIError("BAD_REQUEST", { message: "Enter your password to delete your account." });
      }
    }),
  },
});
