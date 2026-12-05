import { Prisma } from "@prisma/client";

/**
 * TASK 61: Защита от запуска тестовых fixtures/seed-скриптов в Production
 * и изоляция E2E/тестовых товаров от публичной витрины.
 */

const ALLOWED_LOCAL_DB_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "postgres", "db"]);

/**
 * Префиксы slug'ов автоматических E2E-фикстур, которые никогда не должны
 * попадать на публичную витрину каталога.
 */
export const E2E_FIXTURE_SLUG_PREFIXES = [
  "test-coat-e2e-",
  "fp-dress-",
  "stage26-skirt-",
  "task51-coat-",
  "t54-coat-",
  "task61-test-",
] as const;

export const E2E_FIXTURE_CATEGORY_SLUG_PREFIXES = [
  "test-cat-e2e-",
  "fp-cat-",
  "stage26-cat-",
  "task51-cat-",
  "t54-cat-",
  "task61-cat-",
] as const;

const GENERAL_TEST_PRODUCT_REGEX =
  /(^|[-_\s])(e2e|task\d+|t\d{2}|stage\d+|test|тест|тестов|smoke|fixture|mock|dummy|stub)([-_\s]|$)/i;

/**
 * Проверяет, что скрипт с тестовыми данными / фикстурами НЕ запускается
 * в Production и НЕ направлен на удалённую (не локальную) базу данных.
 */
export function assertTestEnvironmentSafe(
  scriptName: string,
  env: NodeJS.ProcessEnv = process.env
): void {
  const nodeEnv = (env.NODE_ENV || "").trim().toLowerCase();
  if (nodeEnv === "production") {
    throw new Error(
      `TEST_ENV_FORBIDDEN_IN_PRODUCTION: Скрипт "${scriptName}" запрещён к выполнению при NODE_ENV=production.`
    );
  }

  const dbUrl = (env.DATABASE_URL || "").trim();
  if (dbUrl && env.ALLOW_REMOTE_TEST_DB !== "true") {
    let host = "";
    try {
      const parsed = new URL(dbUrl);
      host = (parsed.hostname || "").toLowerCase();
    } catch {
      throw new Error(
        `TEST_DB_URL_INVALID: Некорректный DATABASE_URL при запуске тестового скрипта "${scriptName}".`
      );
    }

    if (!ALLOWED_LOCAL_DB_HOSTS.has(host)) {
      throw new Error(
        `TEST_DB_NOT_LOCAL: Скрипт "${scriptName}" заблокирован — хост БД "${host}" не является локальным (localhost/127.0.0.1). Используйте изолированную локальную тестовую БД.`
      );
    }
  }
}

/**
 * Определяет, является ли товар тестовым/E2E-фикстурой по slug, title или категории.
 */
export function isTestOrE2EProduct(product: {
  slug?: string | null;
  title?: string | null;
  category?: { slug?: string | null; title?: string | null } | null;
}): boolean {
  const slug = (product.slug || "").toLowerCase();
  const title = product.title || "";
  const catSlug = (product.category?.slug || "").toLowerCase();
  const catTitle = product.category?.title || "";

  if (E2E_FIXTURE_SLUG_PREFIXES.some((prefix) => slug.startsWith(prefix))) {
    return true;
  }
  if (E2E_FIXTURE_CATEGORY_SLUG_PREFIXES.some((prefix) => catSlug.startsWith(prefix))) {
    return true;
  }
  if (
    GENERAL_TEST_PRODUCT_REGEX.test(slug) ||
    GENERAL_TEST_PRODUCT_REGEX.test(title) ||
    GENERAL_TEST_PRODUCT_REGEX.test(catSlug) ||
    GENERAL_TEST_PRODUCT_REGEX.test(catTitle)
  ) {
    return true;
  }
  return false;
}

/**
 * Prisma WHERE-условие исключения известных E2E-фикстур из публичной витрины каталога.
 * Админ-панель (`isPublic = false`) продолжает видеть все записи для аудита и ручной очистки.
 */
export function buildPublicCatalogTestExclusionWhere(): Prisma.ProductWhereInput {
  return {
    AND: [
      ...E2E_FIXTURE_SLUG_PREFIXES.map((prefix) => ({
        NOT: { slug: { startsWith: prefix } },
      })),
      ...E2E_FIXTURE_CATEGORY_SLUG_PREFIXES.map((prefix) => ({
        NOT: { category: { slug: { startsWith: prefix } } },
      })),
    ],
  };
}
