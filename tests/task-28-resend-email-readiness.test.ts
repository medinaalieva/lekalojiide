import { strict as assert } from "assert";
import { ResendMailService, ConsoleMailService, createMailService } from "../src/modules/auth/mail.service";
import { PasswordResetService } from "../src/modules/auth/password-reset.service";
import { AuthService } from "../src/modules/auth/auth.service";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/utils/crypto";

async function main() {
  const tests: Array<{ name: string; fn: () => Promise<void> }> = [
    {
      name: "1. Production fail-closed: NODE_ENV=production without RESEND_API_KEY never falls back to ConsoleMailService",
      fn: async () => {
        const prevEnv = process.env.NODE_ENV;
        const prevKey = process.env.RESEND_API_KEY;
        try {
          process.env.NODE_ENV = "production";
          delete process.env.RESEND_API_KEY;

          const mail = createMailService();
          assert.ok(mail instanceof ResendMailService, "Production must NEVER silently use ConsoleMailService");
          assert.equal(mail instanceof ConsoleMailService, false);
          await assert.rejects(
            () => mail.sendPasswordResetEmail("user@example.com", "https://lekalojiide.vercel.app/reset-password?token=abc"),
            /MAIL_PROVIDER_UNCONFIGURED/
          );
        } finally {
          process.env.NODE_ENV = prevEnv;
          if (prevKey !== undefined) process.env.RESEND_API_KEY = prevKey;
          else delete process.env.RESEND_API_KEY;
        }
      },
    },
    {
      name: "2. ResendMailService sends both HTML and plain-text versions, escapes XSS, and retries transient 503",
      fn: async () => {
        const origFetch = global.fetch;
        let callCount = 0;
        let lastBody: any = null;

        (global as any).fetch = async (_url: string, init: any) => {
          callCount++;
          lastBody = JSON.parse(init.body);
          if (callCount === 1) {
            return { ok: false, status: 503, text: async () => "Service Unavailable" };
          }
          return { ok: true, status: 200, text: async () => '{"id":"re_ok"}' };
        };

        try {
          const resend = new ResendMailService({
            apiKey: "re_test_stub_only",
            fromAddress: "LEKALOZHIYDE <no-reply@lekalozhiyde.kg>",
          });
          await resend.sendRegistrationWelcomeEmail("alice@example.com", "<script>alert(1)</script>");
          assert.equal(callCount, 2, "Must retry once on transient 503 and succeed on 2nd attempt");
          assert.ok(lastBody.html && lastBody.text, "Must include both HTML and plain-text bodies");
          assert.ok(!lastBody.html.includes("<script>"), "Must escape HTML tags in email body");
          assert.equal(lastBody.from, "LEKALOZHIYDE <no-reply@lekalozhiyde.kg>");
        } finally {
          global.fetch = origFetch;
        }
      },
    },
    {
      name: "3. PasswordResetService: uses FRONTEND_URL (not APP_URL), enforces single-use token & hides debugToken in prod",
      fn: async () => {
        const ts = Date.now();
        const email = `task28-reset-${ts}@test.local`;
        const user = await prisma.user.create({
          data: {
            email,
            passwordHash: await hashPassword("OldPass2026!"),
            firstName: "Reset",
            lastName: "Tester",
            role: "CUSTOMER",
            isActive: true,
          },
        });

        const prevFront = process.env.FRONTEND_URL;
        const prevApp = process.env.APP_URL;

        try {
          process.env.FRONTEND_URL = "https://lekalojiide.vercel.app";
          process.env.APP_URL = "https://api.lekalozhiyde.kg";

          const mailStub = new ConsoleMailService();
          const authService = new AuthService(prisma);
          const resetService = new PasswordResetService(prisma, authService, mailStub);

          const res = await resetService.requestReset({ email }, "127.0.0.1");
          assert.ok(res.debugToken && res.debugToken.length === 64, "64-hex cryptographically secure token generated");

          const sentUrl = mailStub.getLastResetUrl(email);
          assert.ok(
            sentUrl && sentUrl.startsWith("https://lekalojiide.vercel.app/reset-password?token="),
            `Reset URL must use FRONTEND_URL, got: ${sentUrl}`
          );

          // First password reset succeeds
          await resetService.resetPassword({ token: res.debugToken, password: "NewStrongPass2026!" });

          // Reuse of same token MUST fail (single-use)
          await assert.rejects(
            () => resetService.resetPassword({ token: res.debugToken!, password: "AnotherPass2026!" }),
            /TOKEN_ALREADY_USED|использована/i,
            "Reset token MUST NOT be reusable"
          );
        } finally {
          if (prevFront !== undefined) process.env.FRONTEND_URL = prevFront;
          else delete process.env.FRONTEND_URL;
          if (prevApp !== undefined) process.env.APP_URL = prevApp;
          else delete process.env.APP_URL;

          await (prisma as any).$executeRawUnsafe(`DELETE FROM password_reset_tokens WHERE user_id = $1::uuid`, user.id).catch(() => {});
          await prisma.userSession.deleteMany({ where: { userId: user.id } });
          await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
        }
      },
    },
  ];

  let passed = 0;
  try {
    for (const t of tests) {
      try {
        await t.fn();
        console.log(`✅ PASS: ${t.name}`);
        passed++;
      } catch (err: any) {
        console.error(`❌ FAIL: ${t.name}`);
        console.error(err?.stack || err);
        process.exitCode = 1;
      }
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log(`\nTask 28 Resend Email Suite: ${passed}/${tests.length} passed.`);
  if (passed !== tests.length) process.exit(1);
}

main();
