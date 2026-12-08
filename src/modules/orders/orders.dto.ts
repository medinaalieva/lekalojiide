import { z } from "zod";
import { OrderStatus } from "@prisma/client";
import { UnprocessableEntityError } from "../../utils/errors";

/**
 * Схема валидации оформления заказа из корзины
 */
export const CheckoutDtoSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(2, { message: "Имя покупателя должно содержать не менее 2 символов" })
    .max(255, { message: "Имя покупателя не может превышать 255 символов" })
    .optional(),
  customerEmail: z
    .string()
    .trim()
    .email({ message: "Некорректный формат email адреса" })
    .max(255, { message: "Email не может превышать 255 символов" })
    .optional(),
  customerPhone: z
    .string()
    .trim()
    .max(50, { message: "Телефон не может превышать 50 символов" })
    .optional()
    .nullable(),
  acceptedLegalTerms: z
    .boolean()
    .optional()
    .refine((val) => val !== false, {
      message:
        "Необходимо подтвердить согласие с условиями использования, политикой конфиденциальности и правилами возврата цифровых товаров",
    }),
});

export type CheckoutDto = z.infer<typeof CheckoutDtoSchema>;

/**
 * TASK 73: Серверная проверка согласия с юридическими документами без изменения схемы БД.
 * - Явный `acceptedLegalTerms: false` блокируется во всех окружениях.
 * - В `NODE_ENV=production` отсутствие `acceptedLegalTerms: true` также блокируется (fail-closed).
 */
export function assertCheckoutLegalConsent(
  dto: { acceptedLegalTerms?: boolean },
  env: NodeJS.ProcessEnv = process.env
): void {
  const isProd = (env.NODE_ENV || "").trim().toLowerCase() === "production";
  if (dto.acceptedLegalTerms === false || (isProd && dto.acceptedLegalTerms !== true)) {
    throw new UnprocessableEntityError(
      "LEGAL_CONSENT_REQUIRED",
      "Необходимо подтвердить согласие с условиями использования, политикой конфиденциальности и правилами возврата цифровых товаров"
    );
  }
}

/**
 * Схема параметров фильтрации и пагинации заказов в админке
 */
export const OrderQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  status: z.nativeEnum(OrderStatus).optional(),
  customerEmail: z.string().trim().optional(),
  email: z.string().trim().optional(),
  search: z.string().trim().optional(),
});

export type OrderQueryDto = z.infer<typeof OrderQuerySchema>;
