import { strict as assert } from "assert";
import * as fs from "fs";
import * as path from "path";
import {
  getR2Config,
  validateR2Config,
  R2_ENV_CANONICAL_ALIASES,
} from "../src/config/r2.config";
import {
  resolveStorageDriverName,
  resolveStorageService,
} from "../src/modules/storage/storage.module";
import { StorageAdminController } from "../src/modules/storage/storage-admin.controller";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { S3StorageService } from "../src/modules/storage/s3-storage.service";
import { R2StorageService } from "../src/modules/storage/r2-storage.service";

async function main() {
  const mockStorage = new MockStorageService();
  const s3Storage = new S3StorageService();
  const r2Storage = new R2StorageService();

  const tests: Array<{ name: string; fn: () => void | Promise<void> }> = [
    {
      name: "1. Canonical Production R2 config passes validation and resolves exact values",
      fn: () => {
        const env: NodeJS.ProcessEnv = {
          NODE_ENV: "production",
          STORAGE_DRIVER: "r2",
          R2_ENDPOINT: "https://acc123.r2.cloudflarestorage.com",
          R2_ACCESS_KEY_ID: "prod_key_id",
          R2_SECRET_ACCESS_KEY: "prod_secret_key",
          R2_PATTERN_BUCKET: "lekalojiide-pattern-files-prod",
          R2_IMAGES_BUCKET: "lekalojiide-product-images-prod",
          R2_PUBLIC_IMAGES_URL: "https://cdn.lekalozhiide.kg",
        };
        const res = validateR2Config(env);
        assert.equal(res.isValid, true);
        assert.deepEqual(res.missingFields, []);
        assert.equal(res.config.patternBucket, "lekalojiide-pattern-files-prod");
        assert.equal(res.config.imagesBucket, "lekalojiide-product-images-prod");
        assert.equal(res.config.publicImagesUrl, "https://cdn.lekalozhiide.kg");
      },
    },
    {
      name: "2. Backward-compatible alias-only Production R2 config passes validation",
      fn: () => {
        const env: NodeJS.ProcessEnv = {
          NODE_ENV: "production",
          STORAGE_DRIVER: "r2",
          R2_ACCOUNT_ID: "acc999",
          R2_ACCESS_KEY_ID: "prod_key_id",
          R2_SECRET_ACCESS_KEY: "prod_secret_key",
          R2_BUCKET_PATTERNS: "lekalojiide-pattern-files-staging",
          R2_BUCKET_IMAGES: "lekalojiide-product-images-staging",
          R2_PUBLIC_IMAGES_BASE_URL: "https://cdn-staging.lekalozhiide.kg",
        };
        const res = validateR2Config(env);
        assert.equal(res.isValid, true);
        assert.deepEqual(res.missingFields, []);
        assert.equal(res.config.endpoint, "https://acc999.r2.cloudflarestorage.com");
        assert.equal(res.config.patternBucket, "lekalojiide-pattern-files-staging");
        assert.equal(res.config.imagesBucket, "lekalojiide-product-images-staging");
        assert.equal(res.config.publicImagesUrl, "https://cdn-staging.lekalozhiide.kg");
      },
    },
    {
      name: "3. Precedence: canonical env vars always override legacy aliases; blank canonical falls back to alias",
      fn: () => {
        const bothSet = getR2Config({
          R2_PATTERN_BUCKET: "canonical-patterns",
          R2_BUCKET_PATTERNS: "legacy-patterns",
          R2_IMAGES_BUCKET: "canonical-images",
          R2_BUCKET_IMAGES: "legacy-images",
          R2_PUBLIC_IMAGES_URL: "https://canonical.cdn.kg",
          R2_PUBLIC_IMAGES_BASE_URL: "https://legacy.cdn.kg",
        });
        assert.equal(bothSet.patternBucket, "canonical-patterns");
        assert.equal(bothSet.imagesBucket, "canonical-images");
        assert.equal(bothSet.publicImagesUrl, "https://canonical.cdn.kg");

        const blankCanonical = getR2Config({
          R2_PATTERN_BUCKET: "   ",
          R2_BUCKET_PATTERNS: "fallback-patterns",
          R2_IMAGES_BUCKET: "",
          R2_BUCKET_IMAGES: "fallback-images",
          R2_PUBLIC_IMAGES_URL: "  ",
          R2_PUBLIC_IMAGES_BASE_URL: "https://fallback.cdn.kg",
        });
        assert.equal(blankCanonical.patternBucket, "fallback-patterns");
        assert.equal(blankCanonical.imagesBucket, "fallback-images");
        assert.equal(blankCanonical.publicImagesUrl, "https://fallback.cdn.kg");

        assert.equal(R2_ENV_CANONICAL_ALIASES.patternBucket.canonical, "R2_PATTERN_BUCKET");
        assert.equal(R2_ENV_CANONICAL_ALIASES.imagesBucket.canonical, "R2_IMAGES_BUCKET");
        assert.equal(R2_ENV_CANONICAL_ALIASES.publicImagesUrl.canonical, "R2_PUBLIC_IMAGES_URL");
      },
    },
    {
      name: "4. Production validation rejects -dev suffix on BOTH canonical and alias bucket names",
      fn: () => {
        const canonicalDev = validateR2Config({
          NODE_ENV: "production",
          R2_ENDPOINT: "https://acc123.r2.cloudflarestorage.com",
          R2_ACCESS_KEY_ID: "ak",
          R2_SECRET_ACCESS_KEY: "sk",
          R2_PATTERN_BUCKET: "lekalojiide-pattern-files-dev",
          R2_IMAGES_BUCKET: "lekalojiide-product-images-dev",
          R2_PUBLIC_IMAGES_URL: "https://cdn.lekalozhiide.kg",
        });
        assert.equal(canonicalDev.isValid, false);
        assert.ok(canonicalDev.missingFields.some((f) => f.includes("R2_PATTERN_BUCKET")));
        assert.ok(canonicalDev.missingFields.some((f) => f.includes("R2_IMAGES_BUCKET")));

        const aliasDev = validateR2Config({
          NODE_ENV: "production",
          R2_ENDPOINT: "https://acc123.r2.cloudflarestorage.com",
          R2_ACCESS_KEY_ID: "ak",
          R2_SECRET_ACCESS_KEY: "sk",
          R2_BUCKET_PATTERNS: "lekalojiide-pattern-files-dev",
          R2_BUCKET_IMAGES: "lekalojiide-product-images-dev",
          R2_PUBLIC_IMAGES_BASE_URL: "https://cdn.lekalozhiide.kg",
        });
        assert.equal(aliasDev.isValid, false);
        assert.ok(aliasDev.missingFields.some((f) => f.includes("R2_PATTERN_BUCKET")));
        assert.ok(aliasDev.missingFields.some((f) => f.includes("R2_IMAGES_BUCKET")));
      },
    },
    {
      name: "5. Production validation rejects missing credentials, missing buckets, and missing CDN URL",
      fn: () => {
        const emptyProd = validateR2Config({ NODE_ENV: "production" });
        assert.equal(emptyProd.isValid, false);
        assert.ok(emptyProd.missingFields.some((f) => f.includes("R2_ENDPOINT")));
        assert.ok(emptyProd.missingFields.includes("R2_ACCESS_KEY_ID"));
        assert.ok(emptyProd.missingFields.includes("R2_SECRET_ACCESS_KEY"));
        assert.ok(emptyProd.missingFields.includes("R2_PATTERN_BUCKET"));
        assert.ok(emptyProd.missingFields.includes("R2_IMAGES_BUCKET"));
        assert.ok(emptyProd.missingFields.includes("R2_PUBLIC_IMAGES_URL"));
      },
    },
    {
      name: "6. Fail-closed Production storage resolution forbids mock, local, vfs, and unconfigured storage",
      fn: () => {
        assert.throws(
          () =>
            resolveStorageService(mockStorage, s3Storage, r2Storage, {
              NODE_ENV: "production",
              STORAGE_DRIVER: "mock",
            }),
          /STORAGE_MOCK_FORBIDDEN_IN_PRODUCTION/
        );
        assert.throws(
          () =>
            resolveStorageService(mockStorage, s3Storage, r2Storage, {
              NODE_ENV: "production",
              STORAGE_DRIVER: "local",
            }),
          /STORAGE_DRIVER_INVALID/
        );
        assert.throws(
          () =>
            resolveStorageService(mockStorage, s3Storage, r2Storage, {
              NODE_ENV: "production",
            }),
          /STORAGE_UNCONFIGURED_IN_PRODUCTION/
        );

        // Implicit R2 via R2_ACCOUNT_ID + keys in production calls validateStartupConfig
        const aliasProdEnv: NodeJS.ProcessEnv = {
          NODE_ENV: "production",
          R2_ACCOUNT_ID: "acc999",
          R2_ACCESS_KEY_ID: "ak",
          R2_SECRET_ACCESS_KEY: "sk",
          R2_BUCKET_PATTERNS: "patterns-prod",
          R2_BUCKET_IMAGES: "images-prod",
          R2_PUBLIC_IMAGES_URL: "https://cdn.lekalozhiide.kg",
        };
        const fakeR2 = {
          validateStartupConfig: () => {
            const v = validateR2Config(aliasProdEnv);
            if (!v.isValid) throw new Error("R2_CONFIG_INVALID");
          },
        } as any;
        const resolved = resolveStorageService(mockStorage, s3Storage, fakeR2, aliasProdEnv);
        assert.equal(resolved, fakeR2);
      },
    },
    {
      name: "7. Env templates (.env.example and .env.staging.example) use canonical R2 variable names",
      fn: () => {
        const root = path.resolve(__dirname, "..");
        for (const filename of [".env.example", ".env.staging.example"]) {
          const content = fs.readFileSync(path.join(root, filename), "utf8");
          assert.ok(
            /^R2_PATTERN_BUCKET=/m.test(content),
            `${filename} must define canonical R2_PATTERN_BUCKET=`
          );
          assert.ok(
            /^R2_IMAGES_BUCKET=/m.test(content),
            `${filename} must define canonical R2_IMAGES_BUCKET=`
          );
          assert.ok(
            /^R2_PUBLIC_IMAGES_URL=/m.test(content),
            `${filename} must define canonical R2_PUBLIC_IMAGES_URL=`
          );
          assert.equal(
            /^R2_BUCKET_PATTERNS=/m.test(content),
            false,
            `${filename} must not assign legacy R2_BUCKET_PATTERNS= as active key`
          );
          assert.equal(
            /^R2_BUCKET_IMAGES=/m.test(content),
            false,
            `${filename} must not assign legacy R2_BUCKET_IMAGES= as active key`
          );
        }
      },
    },
    {
      name: "8. R-01: APP_STORAGE_DRIVER takes priority over STORAGE_DRIVER, avoids Buildah collision, and preserves fallback",
      fn: () => {
        // Priority: APP_STORAGE_DRIVER overrides legacy STORAGE_DRIVER (including Buildah 'vfs')
        assert.equal(
          resolveStorageDriverName({ APP_STORAGE_DRIVER: "r2", STORAGE_DRIVER: "vfs" }),
          "r2"
        );
        assert.equal(
          resolveStorageDriverName({ APP_STORAGE_DRIVER: "  R2  ", STORAGE_DRIVER: "s3" }),
          "r2"
        );
        // Blank APP_STORAGE_DRIVER falls back to STORAGE_DRIVER
        assert.equal(
          resolveStorageDriverName({ APP_STORAGE_DRIVER: "   ", STORAGE_DRIVER: "s3" }),
          "s3"
        );
        // Unset both returns undefined
        assert.equal(resolveStorageDriverName({}), undefined);

        // Production R2 works with APP_STORAGE_DRIVER=r2 alone (STORAGE_DRIVER unset)
        const prodR2Env: NodeJS.ProcessEnv = {
          NODE_ENV: "production",
          APP_STORAGE_DRIVER: "r2",
          R2_ENDPOINT: "https://acc123.r2.cloudflarestorage.com",
          R2_ACCESS_KEY_ID: "prod_key",
          R2_SECRET_ACCESS_KEY: "prod_secret",
          R2_PATTERN_BUCKET: "lekalo-patterns-prod",
          R2_IMAGES_BUCKET: "lekalo-images-prod",
          R2_PUBLIC_IMAGES_URL: "https://cdn.lekalozhiide.kg",
        };
        const fakeR2 = {
          validateStartupConfig: () => {
            const v = validateR2Config(prodR2Env);
            if (!v.isValid) throw new Error("R2_CONFIG_INVALID");
          },
        } as any;
        assert.equal(resolveStorageService(mockStorage, s3Storage, fakeR2, prodR2Env), fakeR2);

        // Production R2 also succeeds if APP_STORAGE_DRIVER=r2 even when Buildah sets STORAGE_DRIVER=vfs
        const mixedEnv: NodeJS.ProcessEnv = { ...prodR2Env, STORAGE_DRIVER: "vfs" };
        assert.equal(resolveStorageService(mockStorage, s3Storage, fakeR2, mixedEnv), fakeR2);

        // Fail-closed: invalid APP_STORAGE_DRIVER throws STORAGE_DRIVER_INVALID
        assert.throws(
          () =>
            resolveStorageService(mockStorage, s3Storage, r2Storage, {
              NODE_ENV: "production",
              APP_STORAGE_DRIVER: "vfs",
            }),
          /STORAGE_DRIVER_INVALID/
        );

        // StorageAdminController honors APP_STORAGE_DRIVER over STORAGE_DRIVER
        const ctrl = new StorageAdminController(mockStorage, { client: {} } as any);
        const prevApp = process.env.APP_STORAGE_DRIVER;
        const prevLegacy = process.env.STORAGE_DRIVER;
        const prevPat = process.env.R2_PATTERN_BUCKET;
        const prevImg = process.env.R2_IMAGES_BUCKET;
        try {
          process.env.APP_STORAGE_DRIVER = "r2";
          process.env.STORAGE_DRIVER = "s3";
          process.env.R2_PATTERN_BUCKET = "prod-r2-patterns";
          process.env.R2_IMAGES_BUCKET = "prod-r2-images";
          assert.equal((ctrl as any).getPatternBucket(), "prod-r2-patterns");
          assert.equal((ctrl as any).getImagesBucket(), "prod-r2-images");
        } finally {
          if (prevApp === undefined) delete process.env.APP_STORAGE_DRIVER;
          else process.env.APP_STORAGE_DRIVER = prevApp;
          if (prevLegacy === undefined) delete process.env.STORAGE_DRIVER;
          else process.env.STORAGE_DRIVER = prevLegacy;
          if (prevPat === undefined) delete process.env.R2_PATTERN_BUCKET;
          else process.env.R2_PATTERN_BUCKET = prevPat;
          if (prevImg === undefined) delete process.env.R2_IMAGES_BUCKET;
          else process.env.R2_IMAGES_BUCKET = prevImg;
        }
      },
    },
  ];

  let passed = 0;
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
  console.log(`\nTask 94 R2 Config Consistency Suite: ${passed}/${tests.length} passed.`);
  if (passed !== tests.length) process.exit(1);
}

main();
