import { PrismaAdapter } from "@next-auth/prisma-adapter";
import type { UserRole, UserStatus } from "@prisma/client";
import { NextAuthOptions } from "next-auth";
import type { AdapterUser } from "next-auth/adapters";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { getAppConfig } from "./app-config";
import { prisma } from "./db/prisma";

const ACCOUNT_CREATION_DISABLED_ERROR = "Account creation is disabled";

/** Session lasts 14 days from login (per device); no sliding expiry. */
const SESSION_MAX_AGE_SECONDS = 14 * 24 * 60 * 60;

/** Align PKCE/state/csrf cookies with public URL (init uses this for __Secure- / __Host- names). */
const useSecureCookies =
  process.env.NEXTAUTH_URL?.startsWith("https://") ?? false;

function parseNameToFirstLast(name: string | null | undefined): {
  firstName: string | null;
  lastName: string | null;
} {
  if (!name?.trim()) return { firstName: null, lastName: null };
  const parts = name.trim().split(/\s+/);
  const firstName = parts[0] ?? null;
  const lastName = parts.length > 1 ? parts.slice(1).join(" ") : null;
  return { firstName, lastName };
}

const baseAdapter = PrismaAdapter(prisma);

export const authOptions = {
  adapter: {
    ...baseAdapter,
    async getUserByEmail(email: string) {
      const user = await prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
      });
      return user;
    },
    async createUser(data: Omit<AdapterUser, "id">) {
      const config = await getAppConfig();
      const userCount = await prisma.user.count();
      const { firstName, lastName } = parseNameToFirstLast(data.name ?? undefined);

      if (userCount === 0) {
        const user = await prisma.user.create({
          data: {
            name: data.name ?? null,
            email: data.email,
            emailVerified: data.emailVerified ?? null,
            image: data.image ?? null,
            firstName,
            lastName,
            role: "admin",
            status: "active",
          },
        });
        await prisma.appConfig.upsert({
          where: { id: "default" },
          create: {
            id: "default",
            allowAccountCreation: false,
            auditUserCrud: false,
          },
          update: { allowAccountCreation: false },
        });
        return user as ReturnType<typeof baseAdapter.createUser> extends Promise<infer U> ? U : never;
      }

      const existing = await prisma.user.findFirst({
        where: { email: { equals: data.email, mode: "insensitive" } },
      });
      if (existing) {
        return existing as ReturnType<typeof baseAdapter.createUser> extends Promise<infer U> ? U : never;
      }

      if (!config.allowAccountCreation) {
        const err = new Error(ACCOUNT_CREATION_DISABLED_ERROR) as Error & { code?: string };
        err.code = "ACCOUNT_CREATION_DISABLED";
        throw err;
      }

      const user = await prisma.user.create({
        data: {
          name: data.name ?? null,
          email: data.email,
          emailVerified: data.emailVerified ?? null,
          image: data.image ?? null,
          firstName,
          lastName,
          role: "user",
          status: "pending_approval",
        },
      });
      return user as ReturnType<typeof baseAdapter.createUser> extends Promise<infer U> ? U : never;
    },
  },
  // Behind a proxy: NextAuth v4 reads trust from env AUTH_TRUST_HOST (not this key — "trustHost" is ignored).
  useSecureCookies,
  debug: process.env.NEXTAUTH_DEBUG === "1",
  logger: {
    error(code, metadata) {
      console.error("[NextAuth]", code, metadata);
    },
  },
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    CredentialsProvider({
      id: "kiosk",
      name: "Kiosk (tablet)",
      credentials: {
        token: { label: "Kiosk token", type: "password" },
      },
      async authorize(credentials) {
        let token = credentials?.token;
        // application/x-www-form-urlencoded decodes + as space; base64 tokens use +. Restore before compare.
        if (typeof token === "string" && token.includes(" ")) {
          token = token.replace(/ /g, "+");
        }
        // URL/query parsing can drop trailing "=". Compare by trimming trailing "=" so both forms match.
        const trimPadding = (t: string) => t.replace(/=+$/, "");
        const envToken = process.env.KIOSK_TOKEN ?? "";
        const receivedTrimmed = typeof token === "string" ? trimPadding(token) : "";
        const envTrimmed = trimPadding(envToken);
        const tokenMatches = !!(receivedTrimmed && envTrimmed && receivedTrimmed === envTrimmed);
        if (!receivedTrimmed || receivedTrimmed !== envTrimmed) {
          return null;
        }
        // DB may store token with or without trailing "="; look up by both.
        const canonicalToken = envTrimmed + "="; // prefer one "=" for storage so stored form is stable
        let user = await prisma.user.findFirst({
          where: {
            OR: [
              { kioskToken: receivedTrimmed },
              { kioskToken: canonicalToken },
              { kioskToken: typeof token === "string" ? token : "" },
            ].filter((o) => o.kioskToken !== ""),
          },
        });
        if (!user) {
          try {
            user = await prisma.user.create({
              data: {
                email: "kiosk@household.local",
                name: "Kiosk",
                kioskToken: canonicalToken,
                status: "active",
                role: "user",
              },
            });
          } catch (err: unknown) {
            const prismaErr = err as { code?: string };
            if (prismaErr.code === "P2002") {
              const existing = await prisma.user.findFirst({
                where: { email: "kiosk@household.local" },
              });
              if (existing) {
                user = await prisma.user.update({
                  where: { id: existing.id },
                  data: { kioskToken: canonicalToken },
                });
              }
            }
            if (!user) {
              return null;
            }
          }
        }
        if (user.status !== "active") {
          return null;
        }
        return {
          id: user.id,
          email: user.email,
          name: user.name ?? undefined,
          image: user.image ?? undefined,
          role: user.role ?? undefined,
          status: user.status ?? undefined,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      // NextAuth passes a prototype user (name, email, image) without id for first-time OAuth sign-ins.
      // Look up by id first; if no id, fall back to email for manually added users.
      let dbUser: { status: UserStatus | null } | null = null;
      if (user?.id) {
        dbUser = await prisma.user.findUnique({
          where: { id: user.id },
          select: { status: true },
        });
      }
      if (!dbUser && user?.email) {
        dbUser = await prisma.user.findFirst({
          where: { email: { equals: user.email, mode: "insensitive" } },
        select: { status: true },
      });
      }
      const result = (() => {
        if (!dbUser) {
          // New user (not in DB): allow so adapter can createUser; createUser enforces allowAccountCreation
          return true;
        }
        if (dbUser.status === "inactive") {
          return false;
        }
        if (dbUser.status === "pending_approval") {
          return "/login/pending";
        }
        return true;
      })();
      return result;
    },
    async redirect({ url, baseUrl }) {
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      if (new URL(url).origin === baseUrl) return url;
      return baseUrl + "/dashboard";
    },
    async jwt({ token, user, account }) {
      // On sign-in, persist user id and (if available) role/status to the token
      if (user) {
        token.userId = (user as { id?: string }).id;
        const u = user as { role?: UserRole; status?: UserStatus };
        if (u?.role != null) token.role = u.role;
        if (u?.status != null) token.status = u.status;
        // If from OAuth, user may not have role/status; look up from DB
        if (token.role == null || token.status == null) {
          const dbUser = token.userId
            ? await prisma.user.findUnique({ where: { id: token.userId }, select: { role: true, status: true } })
            : (user as { email?: string }).email
              ? await prisma.user.findFirst({ where: { email: { equals: (user as { email: string }).email, mode: "insensitive" } }, select: { role: true, status: true } })
              : null;
          if (dbUser) {
            if (token.role == null) token.role = dbUser.role ?? undefined;
            if (token.status == null) token.status = dbUser.status ?? undefined;
          }
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (!session.user) return session;

      const idFromToken =
        (typeof token.userId === "string" && token.userId) ||
        (typeof token.sub === "string" && token.sub) ||
        "";

      let dbUser =
        idFromToken.length > 0
          ? await prisma.user.findUnique({
              where: { id: idFromToken },
              select: { id: true, role: true, status: true },
            })
          : null;

      const email = session.user.email;
      if (!dbUser && email) {
        dbUser = await prisma.user.findFirst({
          where: { email: { equals: email, mode: "insensitive" } },
          select: { id: true, role: true, status: true },
        });
      }

      const userCount = await prisma.user.count();

      if (dbUser) {
        session.user.id = dbUser.id;
        let role: UserRole | undefined = dbUser.role ?? undefined;
        if (userCount === 1) role = "admin";
        (session.user as { role?: UserRole }).role = role;
        (session.user as { status?: UserStatus }).status =
          dbUser.status ?? undefined;
      } else {
        session.user.id = idFromToken || session.user.id;
        if (token.role != null)
          (session.user as { role?: UserRole }).role = token.role as UserRole;
        if (token.status != null)
          (session.user as { status?: UserStatus }).status =
            token.status as UserStatus;
        if (userCount === 1 && session.user.id) {
          (session.user as { role?: UserRole }).role = "admin";
        }
      }

      return session;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS,
    updateAge: 0, // Expire 14 days from login, do not extend on activity
  },
  cookies: {
    sessionToken: {
      name: useSecureCookies
        ? "__Secure-next-auth.session-token"
        : "next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: useSecureCookies,
        maxAge: SESSION_MAX_AGE_SECONDS,
      },
    },
  },
} as NextAuthOptions;

export { ACCOUNT_CREATION_DISABLED_ERROR };
