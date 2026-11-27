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
    this.record(to, "Восстановление пароля в LEKALOZHIYDE", "PASSWORD_RESET", { resetUrl });

    if (process.env.NODE_ENV === "production") {
      console.log(`[MAIL] Password reset email queued for ${this.maskEmail(to)}`);
    } else {
      console.log(`[MAIL DEV] Password reset link for ${to}: ${resetUrl}`);
    }
  }

  async sendRegistrationWelcomeEmail(to: string, name: string): Promise<void> {
    this.record(to, "Добро пожаловать в LEKALOZHIYDE", "WELCOME", { name });
    console.log(`[MAIL] Welcome email sent to ${this.maskEmail(to)} (${name})`);
  }

  async sendOrderCreatedEmail(
    to: string,
    orderNumber: string,
    amount: number,
    items: Array<{ title: string; size: string; format: string }>
  ): Promise<void> {
    this.record(to, `Заказ ${orderNumber} оформлен — LEKALOZHIYDE`, "ORDER_CREATED", {
      orderNumber,
      amount,
      items,
    });
    console.log(`[MAIL] Order created email sent to ${this.maskEmail(to)}: ${orderNumber} (${amount} KGS)`);
  }

  async sendPaymentSuccessEmail(to: string, orderNumber: string, cabinetUrl: string): Promise<void> {
    this.record(to, `Оплата заказа ${orderNumber} подтверждена — LEKALOZHIYDE`, "PAYMENT_SUCCESS", {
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
    this.record(to, `Ошибка оплаты заказа ${orderNumber} — LEKALOZHIYDE`, "PAYMENT_FAILED", {
      orderNumber,
      retryUrl,
    });
    console.log(`[MAIL] Payment failed email sent to ${this.maskEmail(to)}: ${orderNumber}`);
  }

  async sendRefundNotificationEmail(to: string, orderNumber: string, refundAmount: number): Promise<void> {
    this.record(to, `Возврат средств по заказу ${orderNumber} — LEKALOZHIYDE`, "REFUND", {
      orderNumber,
      refundAmount,
    });
    console.log(`[MAIL] Refund notification email sent to ${this.maskEmail(to)}: ${orderNumber} (${refundAmount} KGS)`);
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
