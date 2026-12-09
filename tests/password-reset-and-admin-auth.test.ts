import test from "node:test";
import * as assert from "node:assert/strict";
import { Role } from "@prisma/client";
import {
  PasswordResetService,
  resolvePasswordResetBaseUrl,
} from "../src/modules/auth/password-reset.service";
import { AuthService } from "../src/modules/auth/auth.service";
import { ResendMailService } from "../src/modules/auth/mail.service";
import { extractAuthUser, checkRolePermissions } from "../src/modules/auth/auth.guard";
import { hashPassword, hashToken } from "../src/utils/crypto";
import {
  BadRequestError,
  ServiceUnavailableError,
  UnauthorizedError,
} from "../src/utils/errors";
import { InMemoryRateLimiter } from "../src/utils/rate-limiter";

function createInMemoryAuthPrisma() {
  const users = new Map<string, any>();
  const sessions = new Map<string, any>();
  const resetTokens = new Map<string, any>();

  const prisma: any = {
    user: {
      findUnique: async ({ where }: any) => {
        if (where.id) return users.get(where.id) || null;
        if (where.email) {
          for (const u of users.values()) {
            if (u.email === where.email) return u;
          }
        }
        return null;
      },
      create: async ({ data }: any) => {
        const record = {
          id: data.id || `00000000-0000-4000-8000-${String(users.size + 1).padStart(12, "0")}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        users.set(record.id, record);
        return record;
      },
      update: async ({ where, data }: any) => {
        const existing = users.get(where.id);
        if (!existing) throw new Error("User not found");
        const updated = { ...existing, ...data };
        users.set(where.id, updated);
        return updated;
      },
    },
    userSession: {
      create: async ({ data }: any) => {
        const record = { ...data, isRevoked: false, createdAt: new Date(), lastActiveAt: new Date() };
        sessions.set(record.id, record);
        return record;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, sess] of sessions.entries()) {
          if (where.userId && sess.userId !== where.userId) continue;
          if (where.isRevoked !== undefined && sess.isRevoked !== where.isRevoked) continue;
          sessions.set(id, { ...sess, ...data });
          count++;
        }
        return { count };
      },
    },
    $executeRawUnsafe: async (sql: string, ...args: any[]) => {
      if (sql.includes("INSERT INTO password_reset_tokens")) {
        const [id, userId, tokenHash, expiresAt, isUsed, createdAt] = args;
        resetTokens.set(tokenHash, { id, userId, tokenHash, expiresAt, isUsed, createdAt });
        return 1;
      }
      if (sql.includes("DELETE FROM password_reset_tokens")) {
        const [tokenHash] = args;
        return resetTokens.delete(tokenHash) ? 1 : 0;
      }
      if (sql.includes("UPDATE password_reset_tokens")) {
        const [tokenHash] = args;
        const rec = resetTokens.get(tokenHash);
        if (!rec || rec.isUsed || new Date() > new Date(rec.expiresAt)) {
          return 0;
        }
        rec.isUsed = true;
        resetTokens.set(tokenHash, rec);
        return 1;
      }
      return 0;
    },
    $queryRawUnsafe: async (sql: string, ...args: any[]) => {
      if (sql.includes("FROM password_reset_tokens")) {
        const [tokenHash] = args;
        const rec = resetTokens.get(tokenHash);
        return rec ? [{ ...rec }] : [];
      }
      return [];
    },
    _stores: { users, sessions, resetTokens },
  };

  return prisma;
}

test("1. resolvePasswordResetBaseUrl: never falls back to localhost in Preview/Production and blocks spoofed origins", () => {
  const previewOrigin = "https://lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app";

  assert.equal(
    resolvePasswordResetBaseUrl(previewOrigin, {
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      VERCEL_BRANCH_URL: "lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app",
    }),
    previewOrigin
  );

  // Spoofed origin must be rejected in favor of trusted Vercel branch URL
  assert.equal(
    resolvePasswordResetBaseUrl("https://evil.example.com", {
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      VERCEL_BRANCH_URL: "lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app",
    }),
    previewOrigin
  );

  // Production without FRONTEND_URL falls back to production domain, never localhost
  assert.equal(
    resolvePasswordResetBaseUrl(undefined, {
      NODE_ENV: "production",
      FRONTEND_URL: "http://localhost:3001",
    }),
    "https://lekalojiide.vercel.app"
  );

  // Explicit HTTPS FRONTEND_URL takes top priority
  assert.equal(
    resolvePasswordResetBaseUrl(previewOrigin, {
      NODE_ENV: "production",
      FRONTEND_URL: "https://lekalo-zhiide.kg/",
    }),
    "https://lekalo-zhiide.kg"
  );
});

test("2. PasswordResetService: full E2E reset flow via Resend (hashed token, TTL, single-use, session invalidation, login with new password)", async () => {
  const prisma = createInMemoryAuthPrisma();
  const authService = new AuthService(prisma, new InMemoryRateLimiter(60_000, 100));

  const oldPass = "OldUserPass2026!";
  const newPass = "NewUserPass2026!";
  const registered = await authService.register({
    email: "reset-e2e@example.com",
    password: oldPass,
    firstName: "Aida",
  });
  assert.equal(prisma._stores.sessions.size, 1);

  let sentResetUrl = "";
  const origFetch = globalThis.fetch;
  (globalThis as any).fetch = async (_url: string, init: any) => {
    const payload = JSON.parse(init.body);
    const match = String(payload.text || "").match(/https?:\/\/\S+\/reset-password\?token=([a-f0-9]+)/i);
    if (match) sentResetUrl = match[0];
    return { ok: true, status: 200, text: async () => JSON.stringify({ id: "re_ok" }) };
  };

  try {
    const mailService = new ResendMailService({
      apiKey: "re_test_valid_key",
      fromAddress: "LEKALO ZHIIDE <no-reply@lekalo-zhiide.kg>",
    });
    const resetService = new PasswordResetService(
      prisma,
      authService,
      mailService,
      new InMemoryRateLimiter(60_000, 10)
    );

    const previewOrigin = "https://lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app";
    const prevBranchUrl = process.env.VERCEL_BRANCH_URL;
    const prevVercelEnv = process.env.VERCEL_ENV;
    process.env.VERCEL_BRANCH_URL = "lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app";
    process.env.VERCEL_ENV = "preview";
    try {
      await resetService.requestReset({ email: "reset-e2e@example.com" }, "127.0.0.1", previewOrigin);
    } finally {
      if (prevBranchUrl === undefined) delete process.env.VERCEL_BRANCH_URL;
      else process.env.VERCEL_BRANCH_URL = prevBranchUrl;
      if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = prevVercelEnv;
    }

    assert.ok(sentResetUrl.startsWith(`${previewOrigin}/reset-password?token=`));
    const rawToken = new URL(sentResetUrl).searchParams.get("token")!;
    assert.equal(rawToken.length, 64);

    // Only SHA-256 hash is stored in DB, never rawToken
    const expectedHash = hashToken(rawToken);
    assert.ok(prisma._stores.resetTokens.has(expectedHash));
    assert.equal(prisma._stores.resetTokens.has(rawToken), false);

    // Simulate cold serverless container (empty in-memory store -> must verify via DB)
    resetService.clearStore();
    const resetRes = await resetService.resetPassword({ token: rawToken, newPassword: newPass });
    assert.ok(resetRes.message.includes("успешно обновлён"));

    // All prior sessions must be revoked
    const priorSession = prisma._stores.sessions.get(registered.sessionId);
    assert.equal(priorSession.isRevoked, true);

    // Reusing the same token must fail (single-use protection)
    await assert.rejects(
      () => resetService.resetPassword({ token: rawToken, newPassword: "AnotherPass2026!" }),
      (err: any) => err instanceof BadRequestError && err.code === "TOKEN_ALREADY_USED"
    );

    // Old password must fail; new password must succeed
    await assert.rejects(
      () => authService.login({ email: "reset-e2e@example.com", password: oldPass }),
      (err: any) => err instanceof UnauthorizedError
    );
    const loginRes = await authService.login({ email: "reset-e2e@example.com", password: newPass });
    assert.equal(loginRes.user.email, "reset-e2e@example.com");
    assert.ok(loginRes.accessToken);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("3. PasswordResetService: rejects expired token and cleans up unsent token when Resend fails with 503", async () => {
  const prisma = createInMemoryAuthPrisma();
  const authService = new AuthService(prisma, new InMemoryRateLimiter(60_000, 100));
  const user = await prisma.user.create({
    data: {
      email: "expired-test@example.com",
      passwordHash: await hashPassword("InitPass2026!"),
      role: Role.CUSTOMER,
      isActive: true,
      isEmailVerified: true,
    },
  });

  // Unconfigured Resend must throw 503 and leave ZERO orphaned tokens in DB
  const failingReset = new PasswordResetService(
    prisma,
    authService,
    new ResendMailService({ apiKey: "" }),
    new InMemoryRateLimiter(60_000, 10)
  );
  await assert.rejects(
    () => failingReset.requestReset({ email: user.email }, "127.0.0.1"),
    (err: any) => err instanceof ServiceUnavailableError && err.statusCode === 503
  );
  assert.equal(prisma._stores.resetTokens.size, 0);

  // Expired token in DB must be rejected with TOKEN_EXPIRED
  const expiredRaw = "a".repeat(64);
  prisma._stores.resetTokens.set(hashToken(expiredRaw), {
    id: "00000000-0000-4000-8000-000000000999",
    userId: user.id,
    tokenHash: hashToken(expiredRaw),
    expiresAt: new Date(Date.now() - 60_000),
    isUsed: false,
    createdAt: new Date(Date.now() - 20 * 60_000),
  });

  await assert.rejects(
    () => failingReset.resetPassword({ token: expiredRaw, newPassword: "ValidPass2026!" }),
    (err: any) => err instanceof BadRequestError && err.code === "TOKEN_EXPIRED"
  );
});

test("4. Admin Auth: Argon2id verification, ADMIN role JWT claim, RBAC guard, and 401 on wrong password", async () => {
  const prisma = createInMemoryAuthPrisma();
  const authService = new AuthService(prisma, new InMemoryRateLimiter(60_000, 100));
  const syntheticAdminPass = "SyntheticAdminPass2026!";

  await prisma.user.create({
    data: {
      email: "admin-synthetic@example.com",
      passwordHash: await hashPassword(syntheticAdminPass),
      role: Role.ADMIN,
      isActive: true,
      isEmailVerified: true,
    },
  });

  // Wrong password -> 401 INVALID_CREDENTIALS
  await assert.rejects(
    () => authService.login({ email: "admin-synthetic@example.com", password: "WrongPassword1!" }),
    (err: any) => err instanceof UnauthorizedError && err.code === "INVALID_CREDENTIALS"
  );

  // Valid password -> ADMIN role + valid JWT passing admin RBAC guard
  const loginRes = await authService.login({
    email: "admin-synthetic@example.com",
    password: syntheticAdminPass,
  });
  assert.equal(loginRes.user.role, Role.ADMIN);
  const claims = extractAuthUser(`Bearer ${loginRes.accessToken}`);
  assert.equal(claims.role, Role.ADMIN);
  assert.doesNotThrow(() => checkRolePermissions(claims.role, [Role.ADMIN]));
});
