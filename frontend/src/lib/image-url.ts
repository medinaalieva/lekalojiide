const FORBIDDEN_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
  "storage.lekalozhiide.local",
]);

const ALLOWED_LOCAL_IMAGE_REGEX =
  /^\/images\/[a-zA-Z0-9/_\-.]+\.(jpg|jpeg|png|webp|avif|gif|svg)$/i;

export function validateClientImageUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  reason?: string;
} {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return { valid: false, reason: "URL изображения обязателен" };
  }
  if (trimmed.length > 1000) {
    return { valid: false, reason: "URL изображения не должен превышать 1000 символов" };
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("data:") ||
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("file:") ||
    lower.startsWith("ftp:")
  ) {
    return {
      valid: false,
      reason: "Недопустимая схема URL (разрешены только HTTPS или локальные /images/...)",
    };
  }

  if (trimmed.startsWith("/")) {
    if (
      trimmed.startsWith("//") ||
      trimmed.includes("..") ||
      trimmed.includes("\\") ||
      /\s/.test(trimmed) ||
      !ALLOWED_LOCAL_IMAGE_REGEX.test(trimmed)
    ) {
      return {
        valid: false,
        reason: "Некорректный локальный путь (ожидается /images/... с расширением изображения)",
      };
    }
    return { valid: true, normalizedUrl: trimmed };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: "Некорректный формат URL изображения" };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, reason: "URL изображения должен начинаться с https://" };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    !host.includes(".") ||
    FORBIDDEN_HOSTS.has(host) ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^10\./.test(host) ||
    /^127\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return {
      valid: false,
      reason: "Локальные, приватные и mock-storage адреса для фотографий запрещены",
    };
  }

  return { valid: true, normalizedUrl: trimmed };
}
