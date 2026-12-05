import { z } from "zod";

/**
 * Схема валидации добавления товара/варианта или полного комплекта ALL в корзину
 */
export const AddToCartSchema = z
  .object({
    variantId: z.string().uuid({ message: "Некорректный ID варианта выкройки" }).optional(),
    productVariantId: z.string().uuid({ message: "Некорректный ID варианта выкройки" }).optional(),
    productId: z.string().uuid({ message: "Некорректный ID выкройки" }).optional(),
    isFullBundle: z.boolean().optional().default(false),
  })
  .refine(
    (data) => {
      if (data.isFullBundle) {
        return Boolean(data.productId);
      }
      return Boolean(data.variantId || data.productVariantId);
    },
    {
      message:
        "Укажите variantId для отдельного размера или productId + isFullBundle=true для полного комплекта ALL",
    }
  )
  .transform((data) => ({
    variantId: data.isFullBundle ? undefined : data.variantId || data.productVariantId,
    productId: data.productId,
    isFullBundle: Boolean(data.isFullBundle),
  }));

export type AddToCartDto = z.infer<typeof AddToCartSchema>;

/**
 * Схема валидации изменения выбранного варианта в корзине
 */
export const UpdateCartItemSchema = z.object({
  newVariantId: z.string().uuid({ message: "Некорректный ID нового варианта выкройки (ожидается UUID)" }),
});

export type UpdateCartItemDto = z.infer<typeof UpdateCartItemSchema>;
