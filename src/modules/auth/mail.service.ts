import { ServiceUnavailableError } from "../../utils/errors";

/**
 * Интерфейс сервиса отправки электронных писем и транзакционных уведомлений
 */
export interface IMailService {
  sendPasswordResetEmail(to: string, resetUrl: string): Promise<void>;
  sendRegistrationWelcomeEmail(to: string, name: string): Promise<void>;
  sendOrderCreatedEmail(
    to: string,
    orderNumber: string,
    amount: number,
    items: Array<{ title: string; size: string; format: string }>
  ): Promise<void>;
  sendPaymentSuccessEmail(to: string, orderNumber: string, cabinetUrl: string): Promise<void>;
  sendDigitalDeliveryEmail(
    to: string,
    orderNumber: string,
    items: Array<{ title: string; size: string; downloadUrl?: string }>
  ): Promise<void>;
  sendPaymentFailedEmail(to: string, orderNumber: string, retryUrl: string): Promise<void>;
  sendRefundNotificationEmail(to: string, orderNumber: string, refundAmount: number): Promise<void>;
  sendOrderStatusChangedEmail?(to: string, orderNumber: string, newStatus: string, note?: string): Promise<void>;
  sendAdminAlertEmail?(subject: string, details: string): Promise<void>;
}

export interface SentEmailRecord {
  to: string;
  subject: string;
  template: string;
  sentAt: Date;
  payload: Record<string, any>;
}

/**
 * Сервис отправки транзакционных писем для разработки, тестов и логирования.
 * Безопасен: в production маскирует персональные данные и email-адреса.
 */
export class ConsoleMailService implements IMailService {
  private lastSentLinks = new Map<string, string>();
  private sentHistory: SentEmailRecord[] = [];

  async sendPasswordResetEmail(to: string, resetUrl: string): Promise<void> {
    this.lastSentLinks.set(to.toLowerCase(), resetUrl);
    this.record(to, "Восстановление пароля в LEKALO ZHIIDE", "PASSWORD_RESET", { resetUrl });

    if (process.env.NODE_ENV === "production") {
      console.log(`[MAIL] Password reset email queued for ${this.maskEmail(to)}`);
    } else {
      console.log(`[MAIL DEV] Password reset link for ${to}: ${resetUrl}`);
    }
  }

  async sendRegistrationWelcomeEmail(to: string, name: string): Promise<void> {
    this.record(to, "Добро пожаловать в LEKALO ZHIIDE", "WELCOME", { name });
    console.log(`[MAIL] Welcome email sent to ${this.maskEmail(to)} (${name})`);
  }

  async sendOrderCreatedEmail(
    to: string,
    orderNumber: string,
    amount: number,
    items: Array<{ title: string; size: string; format: string }>
  ): Promise<void> {
    this.record(to, `Заказ ${orderNumber} оформлен — LEKALO ZHIIDE`, "ORDER_CREATED", {
      orderNumber,
      amount,
      items,
    });
    console.log(`[MAIL] Order created email sent to ${this.maskEmail(to)}: ${orderNumber} (${amount} KGS)`);
  }

  async sendPaymentSuccessEmail(to: string, orderNumber: string, cabinetUrl: string): Promise<void> {
    this.record(to, `Оплата заказа ${orderNumber} подтверждена — LEKALO ZHIIDE`, "PAYMENT_SUCCESS", {
      orderNumber,
      cabinetUrl,
    });
    console.log(`[MAIL] Payment success email sent to ${this.maskEmail(to)}: ${orderNumber}`);
  }

  async sendDigitalDeliveryEmail(
    to: string,
    orderNumber: string,
    items: Array<{ title: string; size: string; downloadUrl?: string }>
  ): Promise<void> {
    this.record(to, `Ваши цифровые выкройки готовы к скачиванию (Заказ ${orderNumber})`, "DIGITAL_DELIVERY", {
      orderNumber,
      items,
    });
    console.log(`[MAIL] Digital delivery email sent to ${this.maskEmail(to)}: ${orderNumber}`);
  }

  async sendPaymentFailedEmail(to: string, orderNumber: string, retryUrl: string): Promise<void> {
    this.record(to, `Ошибка оплаты заказа ${orderNumber} — LEKALO ZHIIDE`, "PAYMENT_FAILED", {
      orderNumber,
      retryUrl,
    });
    console.log(`[MAIL] Payment failed email sent to ${this.maskEmail(to)}: ${orderNumber}`);
  }

  async sendRefundNotificationEmail(to: string, orderNumber: string, refundAmount: number): Promise<void> {
    this.record(to, `Возврат средств по заказу ${orderNumber} — LEKALO ZHIIDE`, "REFUND", {
      orderNumber,
      refundAmount,
    });
    console.log(`[MAIL] Refund notification email sent to ${this.maskEmail(to)}: ${orderNumber} (${refundAmount} KGS)`);
  }

  async sendOrderStatusChangedEmail(
    to: string,
    orderNumber: string,
    newStatus: string,
    note?: string
  ): Promise<void> {
    this.record(to, `Статус заказа ${orderNumber} изменён: ${newStatus}`, "ORDER_STATUS_CHANGED", {
      orderNumber,
      newStatus,
      note,
    });
    console.log(`[MAIL] Order status email sent to ${this.maskEmail(to)}: ${orderNumber} -> ${newStatus}`);
  }

  async sendAdminAlertEmail(subject: string, details: string): Promise<void> {
    const adminEmail = process.env.ADMIN_ALERT_EMAIL || "admin@lekalojiide.com";
    this.record(adminEmail, `[ADMIN ALERT] ${subject}`, "ADMIN_ALERT", { details });
    console.warn(`[MAIL ADMIN ALERT] ${subject}`);
  }

  getLastResetUrl(to: string): string | undefined {
    return this.lastSentLinks.get(to.toLowerCase());
  }

  getSentHistory(): SentEmailRecord[] {
    return [...this.sentHistory];
  }

  private record(to: string, subject: string, template: string, payload: Record<string, any>) {
    this.sentHistory.push({
      to,
      subject,
      template,
      sentAt: new Date(),
      payload,
    });
  }

  private maskEmail(email: string): string {
    const [name, domain] = email.split("@");
    if (!name || !domain) return "***@***";
    const maskedName = name.length > 2 ? `${name[0]}***${name.slice(-1)}` : `${name[0]}***`;
    return `${maskedName}@${domain}`;
  }
}

/**
 * Возвращает true, только если настроен RESEND_API_KEY и задан собственный доменный отправитель
 * MAIL_FROM (не тестовый onboarding@resend.dev и не заглушка).
 * Безопасно для health-проверок: не раскрывает адрес или API-ключ.
 */
export function isCustomMailDomainConfigured(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  const apiKey = (env.RESEND_API_KEY || "").trim();
  const mailFrom = (env.MAIL_FROM || "").trim().toLowerCase();
  if (!apiKey || !mailFrom) return false;
  if (mailFrom.includes("onboarding@resend.dev")) return false;
  if (mailFrom.includes("example.com") || mailFrom.includes("localhost")) return false;
  return /@([a-z0-9-]+\.)+[a-z]{2,}/i.test(mailFrom);
}

/**
 * Stage 25 — Production Transactional Email Service (Resend HTTP API)
 * Features:
 * - Zero external SDK dependencies (native fetch)
 * - Automatic exponential-backoff retry (up to 3 attempts) on transient 429/5xx errors
 * - Strict PII masking in logs (never logs tokens, passwords, or raw customer emails)
 */
export class ResendMailService implements IMailService {
  private readonly apiKey: string;
  private readonly fromAddress: string;
  private readonly adminAlertEmail: string;
  private readonly maxRetries = 3;

  constructor(options?: { apiKey?: string; fromAddress?: string; adminAlertEmail?: string }) {
    this.apiKey = (options?.apiKey ?? process.env.RESEND_API_KEY ?? "").trim();
    this.fromAddress = (
      options?.fromAddress ??
      process.env.MAIL_FROM ??
      "LEKALO ZHIIDE <no-reply@lekalojiide.com>"
    ).trim();
    this.adminAlertEmail = (
      options?.adminAlertEmail ??
      process.env.ADMIN_ALERT_EMAIL ??
      "admin@lekalojiide.com"
    ).trim();
  }

  private async dispatch(
    to: string,
    subject: string,
    html: string,
    text: string,
    template: string
  ): Promise<void> {
    if (!this.apiKey) {
      throw new ServiceUnavailableError(
        "MAIL_PROVIDER_UNCONFIGURED",
        `Сервис отправки писем временно недоступен (RESEND_API_KEY не задан для шаблона ${template})`
      );
    }

    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: this.fromAddress,
            to: [to],
            subject,
            html,
            text,
          }),
          signal: controller.signal,
        });

        if (res.ok) {
          console.log(`[MAIL:RESEND] Delivered template=${template} to=${this.maskEmail(to)} attempt=${attempt}`);
          return;
        }

        const errText = await res.text();
        lastError = new Error(`Resend HTTP ${res.status}: ${errText.slice(0, 200)}`);
        if (res.status < 500 && res.status !== 429) {
          break; // 4xx client/config error — do not retry
        }
      } catch (err: any) {
        lastError = err instanceof Error ? err : new Error(String(err));
      } finally {
        clearTimeout(timeoutId);
      }

      if (attempt < this.maxRetries) {
        await new Promise((r) => setTimeout(r, 250 * Math.pow(2, attempt - 1)));
      }
    }

    console.error(`[MAIL:RESEND] Failed template=${template} to=${this.maskEmail(to)}: ${lastError?.message}`);
    throw lastError || new Error("Email delivery failed");
  }

  async sendPasswordResetEmail(to: string, resetUrl: string): Promise<void> {
    const safeUrl = escapeHtml(resetUrl);
    await this.dispatch(
      to,
      "Восстановление пароля — LEKALO ZHIIDE",
      `<p>Вы запросили сброс пароля в LEKALO ZHIIDE.</p><p><a href="${safeUrl}">Сбросить пароль</a></p><p>Ссылка действительна 15 минут. Если вы не делали этот запрос, проигнорируйте письмо.</p>`,
      `Вы запросили сброс пароля в LEKALO ZHIIDE.\nПерейдите по ссылке (действует 15 минут): ${resetUrl}\nЕсли вы не делали этот запрос, проигнорируйте письмо.`,
      "PASSWORD_RESET"
    );
  }

  async sendRegistrationWelcomeEmail(to: string, name: string): Promise<void> {
    await this.dispatch(
      to,
      "Добро пожаловать в LEKALO ZHIIDE",
      `<p>Здравствуйте, ${escapeHtml(name)}!</p><p>Ваш аккаунт в LEKALO ZHIIDE успешно создан.</p>`,
      `Здравствуйте, ${name}!\nВаш аккаунт в LEKALO ZHIIDE успешно создан.`,
      "WELCOME"
    );
  }

  async sendOrderCreatedEmail(
    to: string,
    orderNumber: string,
    amount: number,
    items: Array<{ title: string; size: string; format: string }>
  ): Promise<void> {
    const listHtml = items.map((i) => `<li>${escapeHtml(i.title)} (${escapeHtml(i.size)}, ${escapeHtml(i.format)})</li>`).join("");
    const listText = items.map((i) => `- ${i.title} (${i.size}, ${i.format})`).join("\n");
    await this.dispatch(
      to,
      `Заказ ${orderNumber} оформлен — LEKALO ZHIIDE`,
      `<p>Ваш заказ <strong>${escapeHtml(orderNumber)}</strong> на сумму <strong>${amount} KGS</strong> создан.</p><ul>${listHtml}</ul>`,
      `Ваш заказ ${orderNumber} на сумму ${amount} KGS создан.\n${listText}`,
      "ORDER_CREATED"
    );
  }

  async sendPaymentSuccessEmail(to: string, orderNumber: string, cabinetUrl: string): Promise<void> {
    const safeUrl = escapeHtml(cabinetUrl);
    await this.dispatch(
      to,
      `Оплата заказа ${orderNumber} подтверждена — LEKALO ZHIIDE`,
      `<p>Оплата по заказу <strong>${escapeHtml(orderNumber)}</strong> успешно получена.</p><p><a href="${safeUrl}">Открыть личный кабинет и скачать выкройки</a></p>`,
      `Оплата по заказу ${orderNumber} успешно получена.\nЛичный кабинет: ${cabinetUrl}`,
      "PAYMENT_SUCCESS"
    );
  }

  async sendDigitalDeliveryEmail(
    to: string,
    orderNumber: string,
    items: Array<{ title: string; size: string; downloadUrl?: string }>
  ): Promise<void> {
    const listHtml = items.map((i) => `<li>${escapeHtml(i.title)} (${escapeHtml(i.size)})</li>`).join("");
    const listText = items.map((i) => `- ${i.title} (${i.size})`).join("\n");
    await this.dispatch(
      to,
      `Ваши цифровые выкройки готовы (Заказ ${orderNumber})`,
      `<p>Файлы по заказу <strong>${escapeHtml(orderNumber)}</strong> доступны в вашем личном кабинете:</p><ul>${listHtml}</ul>`,
      `Файлы по заказу ${orderNumber} доступны в вашем личном кабинете:\n${listText}`,
      "DIGITAL_DELIVERY"
    );
  }

  async sendPaymentFailedEmail(to: string, orderNumber: string, retryUrl: string): Promise<void> {
    const safeUrl = escapeHtml(retryUrl);
    await this.dispatch(
      to,
      `Ошибка оплаты заказа ${orderNumber} — LEKALO ZHIIDE`,
      `<p>Оплата по заказу <strong>${escapeHtml(orderNumber)}</strong> не прошла.</p><p><a href="${safeUrl}">Повторить оплату</a></p>`,
      `Оплата по заказу ${orderNumber} не прошла.\nПовторить оплату: ${retryUrl}`,
      "PAYMENT_FAILED"
    );
  }

  async sendRefundNotificationEmail(to: string, orderNumber: string, refundAmount: number): Promise<void> {
    await this.dispatch(
      to,
      `Возврат средств по заказу ${orderNumber} — LEKALO ZHIIDE`,
      `<p>Оформлен возврат средств по заказу <strong>${escapeHtml(orderNumber)}</strong> на сумму <strong>${refundAmount} KGS</strong>.</p>`,
      `Оформлен возврат средств по заказу ${orderNumber} на сумму ${refundAmount} KGS.`,
      "REFUND"
    );
  }

  async sendOrderStatusChangedEmail(
    to: string,
    orderNumber: string,
    newStatus: string,
    note?: string
  ): Promise<void> {
    await this.dispatch(
      to,
      `Статус заказа ${orderNumber}: ${newStatus}`,
      `<p>Статус заказа <strong>${escapeHtml(orderNumber)}</strong> изменён на <strong>${escapeHtml(newStatus)}</strong>.</p>${note ? `<p>${escapeHtml(note)}</p>` : ""}`,
      `Статус заказа ${orderNumber} изменён на ${newStatus}.${note ? `\n${note}` : ""}`,
      "ORDER_STATUS_CHANGED"
    );
  }

  async sendAdminAlertEmail(subject: string, details: string): Promise<void> {
    await this.dispatch(
      this.adminAlertEmail,
      `[LEKALO ZHIIDE ALERT] ${subject}`,
      `<pre>${escapeHtml(details)}</pre>`,
      details,
      "ADMIN_ALERT"
    );
  }

  private maskEmail(email: string): string {
    const [name, domain] = email.split("@");
    if (!name || !domain) return "***@***";
    const maskedName = name.length > 2 ? `${name[0]}***${name.slice(-1)}` : `${name[0]}***`;
    return `${maskedName}@${domain}`;
  }
}

function escapeHtml(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Factory selecting ResendMailService in production (fail-closed if RESEND_API_KEY is missing,
 * never silently pretending email succeeded) and ConsoleMailService in development/test.
 */
export function createMailService(): IMailService {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  if (apiKey) {
    return new ResendMailService({ apiKey });
  }
  if (process.env.NODE_ENV === "production") {
    console.error(
      "[MAIL] ERROR: NODE_ENV=production но RESEND_API_KEY не задан. Возвращён fail-closed ResendMailService — фиктивная отправка писем запрещена."
    );
    return new ResendMailService({ apiKey: "" });
  }
  return new ConsoleMailService();
}
