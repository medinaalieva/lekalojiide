# STAGE 25 — Production Security Checklist (LEKALOZHIYDE)

| # | Область безопасности | Статус | Реализованный контроль |
|---|---|---|---|
| 1 | **RBAC** | `VERIFIED` | `extractAuthUser` + `checkRolePermissions` на всех `/admin/*`, `/constructor/*`, `/measurements/*` (проверено в `auth.test.ts`, `admin-users-stats.test.ts`, `stage-19`). |
| 2 | **IDOR** | `VERIFIED` | Изоляция заказов, библиотеки выкроек (`PurchaseEntitlement`) и `MeasurementProfile` по `userId` (проверено в `cabinet-e2e.test.ts`, `stage-19`). |
| 3 | **CSRF & CORS** | `VERIFIED` | Строгий whitelist доверенных Origin в `src/config/http.config.ts`, `SameSite=Lax`, проверка Origin на мутирующих auth-запросах (`auth-http.test.ts`). |
| 4 | **HTTP Security Headers** | `VERIFIED (Stage 25)` | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Strict-Transport-Security` (в production) добавлены в `src/main.ts`. |
| 5 | **XSS & SQL Injection** | `VERIFIED` | Параметризованные запросы Prisma ORM (нет строковой интерполяции SQL), экранирование HTML в `ResendMailService`, Zod-валидация всех DTO. |
| 6 | **Rate Limiting** | `VERIFIED` | Brute-force защита логина с ограниченным размером памяти (защита от OOM DoS) + лимит скачиваний в кабинете (10/мин, HTTP 429). |
| 7 | **JWT, Refresh & Passwords** | `VERIFIED` | Argon2id хеширование паролей, обязательный сильный `JWT_SECRET` в production, одноразовая ротация Refresh Token + reuse detection, безопасный `PasswordResetService`. |
| 8 | **Защита файлов (Cloudflare R2)** | `VERIFIED (Stage 25)` | Запрет исполняемых расширений, проверка **magic bytes** (`%PDF-`, `glTF`, PNG/JPEG/WebP, DXF), лимиты размеров (10/30/50 МБ), SHA-256 метаданные, запрет публичных URL для `patternBucket`, Presigned GET URL с TTL 600 с. |
| 9 | **Платежи (Freedom Pay)** | `VERIFIED (Stage 25)` | Проверка подписи `pg_sig`, идемпотентность webhook, fail-closed в `NODE_ENV=production` при отсутствии реальных ключей. |
| 10 | **Production Gatekeeper** | `VERIFIED` | Запрет активной публикации изделий без ручного протокола физического отшива (`PHYSICALLY_VERIFIED`). |
| 11 | **PII и секреты в логах** | `VERIFIED` | Маскировка email в `ConsoleMailService`/`ResendMailService`, `maskSecret` в `R2StorageService`, отсутствие секретов в `/health/ready`. |
| 12 | **Аудит действий админа** | `VERIFIED` | Все действия конструктора, BOM, физического утверждения и публикации пишутся в `ConstructorAuditLog`. |
