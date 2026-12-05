import { Injectable, Optional } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { PrismaService } from "../../lib/prisma.service";
import { prisma as defaultPrisma } from "../../lib/prisma";
import { AddToCartDto, UpdateCartItemDto } from "./cart.dto";
import { calculateEffectivePrice } from "../../utils/pricing";
import {
  NotFoundError,
  BadRequestError,
  ConflictError,
} from "../../utils/errors";
import {
  checkPatternAvailability,
  checkFullBundleAvailability,
  assertPatternAvailable,
} from "../../utils/pattern-availability";

export interface CartResponseItem {
  id: string;
  variantId: string | null;
  productId: string;
  title: string;
  slug: string;
  coverImage: string | null;
  sku: string;
  size: { id: string; code: string; label: string };
  height: { id: string; code: string; label: string };
  format: { id: string; code: string; label: string };
  price: number;
  originalPrice?: number;
  isDiscountActive?: boolean;
  isBundle?: boolean;
  isFullBundle?: boolean;
  bundleVariantsCount?: number;
  bundleLabel?: string;
  currency: string;
  isAvailable: boolean;
  unavailableReason?: string;
  unavailableMessage?: string;
  createdAt: string;
}

export interface CartResponse {
  id: string;
  items: CartResponseItem[];
  totalItems: number;
  totalAmount: number;
  currency: string;
  updatedAt: string;
}

@Injectable()
export class CartService {
  private prisma: PrismaClient;

  constructor(
    @Optional() prismaService?: PrismaService,
    @Optional() customPrisma?: PrismaClient
  ) {
    if (customPrisma) {
      this.prisma = customPrisma;
    } else if (prismaService?.client) {
      this.prisma = prismaService.client;
    } else {
      this.prisma = defaultPrisma;
    }
  }

  /**
   * Получение или ленивое создание корзины пользователя в БД
   */
  async getOrCreateRawCart(userId: string) {
    let cart = await this.prisma.cart.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    if (!cart) {
      cart = await this.prisma.cart.create({
        data: {
          userId,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 дней
        },
      });
    }

    return cart;
  }

  /**
   * Форматирование корзины с серверным расчётом цен и актуальной суммы в сомах (KGS)
   */
  private formatCart(cart: any): CartResponse {
    let total = 0;
    const items: CartResponseItem[] = (cart.items || []).map((item: any) => {
      // 1. Полный комплект ALL на уровне товара (без фиктивного ProductVariant)
      if (item.isFullBundle && item.product) {
        const product = item.product;
        const price = Number(product.bundlePrice ?? 0);
        total += price;

        const coverImage =
          product.images?.find((img: any) => img.isCover)?.imageUrl ||
          product.images?.[0]?.imageUrl ||
          null;

        const bundleAvail = checkFullBundleAvailability(product);
        const regularVariants = (product.variants || []).filter(
          (c: any) => c.isActive !== false && c.size?.code !== "ALL"
        );
        const sizeCodes = Array.from(
          new Set(regularVariants.map((c: any) => c.size?.code).filter(Boolean))
        ).sort();
        const heightCodes = Array.from(
          new Set(regularVariants.map((c: any) => c.height?.code).filter(Boolean))
        ).sort();

        return {
          id: item.id,
          variantId: null,
          productId: product.id,
          title: product.title,
          slug: product.slug,
          coverImage,
          sku: `${String(product.slug || "BUNDLE").toUpperCase()}-ALL`,
          size: {
            id: "ALL",
            code: "ALL",
            label: sizeCodes.length > 0 ? `Все размеры (${sizeCodes.join(", ")})` : "Все размеры",
          },
          height: {
            id: "ALL",
            code: "ALL",
            label: heightCodes.length > 0 ? `Все ростовки (${heightCodes.join(", ")} см)` : "Все ростовки",
          },
          format: {
            id: "ALL",
            code: "ALL",
            label: "A4 + Плоттер 900 мм",
          },
          price,
          originalPrice: price,
          isDiscountActive: false,
          isBundle: true,
          isFullBundle: true,
          bundleVariantsCount: bundleAvail.totalVariantsCount,
          bundleLabel: "Комплект ALL — все размеры и ростовки",
          currency: "KGS",
          isAvailable: bundleAvail.isAvailable,
          unavailableReason: bundleAvail.reason,
          unavailableMessage: bundleAvail.message,
          createdAt: item.createdAt.toISOString(),
        };
      }

      // 2. Обычный вариант выкройки (или legacy ALL variant)
      const v = item.variant;
      const product = v.product;
      const isBundleVariant = v.size.code === "ALL";
      const pricing = calculateEffectivePrice(
        {
          basePrice: product.basePrice,
          discountPrice: product.discountPrice,
          discountFrom: product.discountFrom,
          discountUntil: product.discountUntil,
          bundlePrice: product.bundlePrice,
        },
        { isBundleVariant, priceOverride: v.priceOverride }
      );
      const price = pricing.currentPrice;
      total += price;

      const coverImage =
        product.images?.find((img: any) => img.isCover)?.imageUrl ||
        product.images?.[0]?.imageUrl ||
        null;

      let childVariants: any[] | undefined = undefined;
      if (isBundleVariant && product.variants) {
        childVariants = product.variants.filter(
          (c: any) =>
            c.size?.code !== "ALL" &&
            c.heightId === v.heightId &&
            c.formatId === v.formatId &&
            c.isActive
        );
      }

      const availCheck = checkPatternAvailability(
        {
          ...v,
          product: {
            id: product.id,
            title: product.title,
            isActive: product.isActive,
            instructions: product.instructions,
          },
        },
        childVariants
      );
      const isAvailable = Boolean(v.isActive && product.isActive && availCheck.isAvailable);

      return {
        id: item.id,
        variantId: v.id,
        productId: product.id,
        title: product.title,
        slug: product.slug,
        coverImage,
        sku: v.sku,
        size: { id: v.size.id, code: v.size.code, label: v.size.label },
        height: { id: v.height.id, code: v.height.code, label: v.height.label },
        format: { id: v.format.id, code: v.format.code, label: v.format.label },
        price,
        originalPrice: pricing.originalPrice,
        isDiscountActive: pricing.isDiscountActive,
        isBundle: pricing.isBundle,
        isFullBundle: false,
        currency: "KGS",
        isAvailable,
        unavailableReason: availCheck.reason,
        unavailableMessage: availCheck.message,
        createdAt: item.createdAt.toISOString(),
      };
    });

    const roundedTotal = Math.round(total * 100) / 100;

    return {
      id: cart.id,
      items,
      totalItems: items.length,
      totalAmount: roundedTotal,
      currency: "KGS",
      updatedAt: cart.updatedAt ? cart.updatedAt.toISOString() : new Date().toISOString(),
    };
  }

  /**
   * Получение текущей корзины пользователя с позициями и пересчётом стоимости
   */
  async getUserCart(userId: string): Promise<CartResponse> {
    const rawCart = await this.getOrCreateRawCart(userId);

    const cart = await this.prisma.cart.findUnique({
      where: { id: rawCart.id },
      include: {
        items: {
          include: {
            product: {
              include: {
                images: {
                  orderBy: [{ isCover: "desc" }, { displayOrder: "asc" }],
                },
                instructions: {
                  where: { isActive: true },
                  orderBy: { version: "desc" },
                },
                variants: {
                  where: { isActive: true },
                  include: {
                    size: true,
                    height: true,
                    format: true,
                    digitalFiles: {
                      where: { isActive: true },
                      include: {
                        currentVersion: true,
                        versions: true,
                      },
                    },
                  },
                },
              },
            },
            variant: {
              include: {
                product: {
                  include: {
                    images: {
                      orderBy: [{ isCover: "desc" }, { displayOrder: "asc" }],
                    },
                    instructions: {
                      where: { isActive: true },
                      orderBy: { version: "desc" },
                    },
                    variants: {
                      where: { isActive: true },
                      include: {
                        size: true,
                        height: true,
                        format: true,
                        digitalFiles: {
                          where: { isActive: true },
                          include: {
                            currentVersion: true,
                            versions: true,
                          },
                        },
                      },
                    },
                  },
                },
                size: true,
                height: true,
                format: true,
                digitalFiles: {
                  where: { isActive: true },
                  include: {
                    currentVersion: true,
                    versions: true,
                  },
                },
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return this.formatCart(cart);
  }

  /**
   * Добавление варианта выкройки или полного комплекта ALL в корзину
   */
  async addItem(userId: string, dto: AddToCartDto): Promise<CartResponse> {
    // Ветка A: Полный комплект ALL (без фиктивного ProductVariant)
    if (dto.isFullBundle) {
      if (!dto.productId) {
        throw new BadRequestError("PRODUCT_ID_REQUIRED", "Для добавления комплекта ALL необходимо указать productId");
      }

      const product = await this.prisma.product.findUnique({
        where: { id: dto.productId },
        include: {
          instructions: {
            where: { isActive: true },
            orderBy: { version: "desc" },
          },
          variants: {
            where: { isActive: true },
            include: {
              size: true,
              height: true,
              format: true,
              digitalFiles: {
                where: { isActive: true },
                include: {
                  currentVersion: true,
                  versions: true,
                },
              },
            },
          },
        },
      });

      if (!product) {
        throw new NotFoundError("PRODUCT_NOT_FOUND", "Выкройка не найдена");
      }

      if (!product.isActive) {
        throw new BadRequestError("PRODUCT_INACTIVE", "Выкройка снята с публикации и недоступна для покупки");
      }

      const bundleAvail = checkFullBundleAvailability(product);
      if (!bundleAvail.isAvailable) {
        const errorCode =
          bundleAvail.reason === "MISSING_INSTRUCTIONS"
            ? "MISSING_INSTRUCTIONS"
            : "PATTERN_FILE_NOT_READY";
        throw new BadRequestError(
          errorCode,
          bundleAvail.message ||
            `Комплект ALL для «${product.title}» пока готовится конструктором и недоступен для заказа`
        );
      }

      const rawCart = await this.getOrCreateRawCart(userId);

      const existingBundle = await this.prisma.cartItem.findFirst({
        where: {
          cartId: rawCart.id,
          productId: product.id,
          isFullBundle: true,
        },
      });

      if (existingBundle) {
        throw new ConflictError(
          "VARIANT_ALREADY_IN_CART",
          "Комплект ALL для этой выкройки уже добавлен в корзину"
        );
      }

      await this.prisma.cartItem.create({
        data: {
          cartId: rawCart.id,
          productId: product.id,
          productVariantId: null,
          isFullBundle: true,
        },
      });

      await this.prisma.cart.update({
        where: { id: rawCart.id },
        data: { updatedAt: new Date() },
      });

      return this.getUserCart(userId);
    }

    // Ветка B: Обычный вариант выкройки
    // 1. Проверяем существование варианта
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: dto.variantId! },
      include: {
        product: {
          include: {
            instructions: {
              where: { isActive: true },
              orderBy: { version: "desc" },
            },
          },
        },
        size: true,
        height: true,
        format: true,
        digitalFiles: {
          where: { isActive: true },
          include: {
            currentVersion: true,
            versions: true,
          },
        },
      },
    });

    if (!variant) {
      throw new NotFoundError("VARIANT_NOT_FOUND", "Выбранный вариант выкройки не найден");
    }

    // 2. Проверяем активность товара (выкройки)
    if (!variant.product.isActive) {
      throw new BadRequestError("PRODUCT_INACTIVE", "Выкройка снята с публикации и недоступна для покупки");
    }

    // 3. Проверяем активность самого варианта
    if (!variant.isActive) {
      throw new BadRequestError("VARIANT_INACTIVE", "Выбранный вариант выкройки недоступен для заказа");
    }

    // 3.5. Проверяем наличие готового производственного PDF-лекала
    let childVariants: any[] | undefined = undefined;
    if (variant.size?.code === "ALL") {
      childVariants = await this.prisma.productVariant.findMany({
        where: {
          productId: variant.productId,
          heightId: variant.heightId,
          formatId: variant.formatId,
          isActive: true,
          size: { code: { not: "ALL" } },
        },
        include: {
          digitalFiles: {
            where: { isActive: true },
            include: {
              currentVersion: true,
              versions: true,
            },
          },
        },
      });
    }

    assertPatternAvailable(variant, undefined, childVariants);

    // 4. Проверяем принадлежность варианта указанной выкройке (если productId передан)
    if (dto.productId && variant.productId !== dto.productId) {
      throw new BadRequestError("VARIANT_MISMATCH", "Вариант не принадлежит указанной выкройке");
    }

    // 5. Получаем или создаем корзину пользователя
    const rawCart = await this.getOrCreateRawCart(userId);

    // 6. Проверяем, не добавлен ли уже этот вариант в корзину
    const existingItem = await this.prisma.cartItem.findUnique({
      where: {
        cartId_productVariantId: {
          cartId: rawCart.id,
          productVariantId: variant.id,
        },
      },
    });

    if (existingItem) {
      throw new ConflictError("VARIANT_ALREADY_IN_CART", "Выбранный вариант выкройки уже добавлен в корзину");
    }

    // 7. Добавляем позицию в корзину
    await this.prisma.cartItem.create({
      data: {
        cartId: rawCart.id,
        productVariantId: variant.id,
        productId: variant.productId,
        isFullBundle: false,
      },
    });

    await this.prisma.cart.update({
      where: { id: rawCart.id },
      data: { updatedAt: new Date() },
    });

    return this.getUserCart(userId);
  }

  /**
   * Изменение выбранного варианта в существующей позиции корзины
   */
  async updateItemVariant(
    userId: string,
    itemId: string,
    dto: UpdateCartItemDto
  ): Promise<CartResponse> {
    const rawCart = await this.getOrCreateRawCart(userId);

    // 1. Ищем существующую позицию в корзине пользователя
    const cartItem = await this.prisma.cartItem.findFirst({
      where: {
        id: itemId,
        cartId: rawCart.id,
      },
      include: {
        variant: true,
      },
    });

    if (!cartItem) {
      throw new NotFoundError("CART_ITEM_NOT_FOUND", "Позиция не найдена в вашей корзине");
    }

    if (cartItem.isFullBundle || !cartItem.variant) {
      throw new BadRequestError(
        "BUNDLE_VARIANT_CHANGE_NOT_SUPPORTED",
        "Для полного комплекта ALL нельзя сменить отдельный размер — удалите комплект и выберите нужный размер."
      );
    }

    // Если вариант тот же самый, ничего не меняем
    if (cartItem.productVariantId === dto.newVariantId) {
      return this.getUserCart(userId);
    }

    // 2. Ищем новый вариант
    const newVariant = await this.prisma.productVariant.findUnique({
      where: { id: dto.newVariantId },
      include: {
        product: {
          include: {
            instructions: {
              where: { isActive: true },
              orderBy: { version: "desc" },
            },
          },
        },
        size: true,
        height: true,
        format: true,
        digitalFiles: {
          where: { isActive: true },
          include: {
            currentVersion: true,
            versions: true,
          },
        },
      },
    });

    if (!newVariant) {
      throw new NotFoundError("VARIANT_NOT_FOUND", "Новый вариант выкройки не найден");
    }

    if (!newVariant.product.isActive) {
      throw new BadRequestError("PRODUCT_INACTIVE", "Выкройка снята с публикации");
    }

    if (!newVariant.isActive) {
      throw new BadRequestError("VARIANT_INACTIVE", "Выбранный вариант выкройки недоступен");
    }

    // Проверяем наличие готового производственного PDF-лекала
    let newChildVariants: any[] | undefined = undefined;
    if (newVariant.size?.code === "ALL") {
      newChildVariants = await this.prisma.productVariant.findMany({
        where: {
          productId: newVariant.productId,
          heightId: newVariant.heightId,
          formatId: newVariant.formatId,
          isActive: true,
          size: { code: { not: "ALL" } },
        },
        include: {
          digitalFiles: {
            where: { isActive: true },
            include: {
              currentVersion: true,
              versions: true,
            },
          },
        },
      });
    }

    assertPatternAvailable(newVariant, undefined, newChildVariants);

    // Вариант должен принадлежать той же выкройке
    if (newVariant.productId !== cartItem.variant.productId) {
      throw new BadRequestError("VARIANT_MISMATCH", "Новый вариант принадлежит другой выкройке");
    }

    // 3. Проверяем, нет ли уже такого варианта в корзине
    const existingOther = await this.prisma.cartItem.findUnique({
      where: {
        cartId_productVariantId: {
          cartId: rawCart.id,
          productVariantId: dto.newVariantId,
        },
      },
    });

    if (existingOther && existingOther.id !== itemId) {
      throw new ConflictError("VARIANT_ALREADY_IN_CART", "Выбранный вариант выкройки уже есть в корзине");
    }

    // 4. Обновляем позицию
    await this.prisma.cartItem.update({
      where: { id: itemId },
      data: { productVariantId: dto.newVariantId },
    });

    await this.prisma.cart.update({
      where: { id: rawCart.id },
      data: { updatedAt: new Date() },
    });

    return this.getUserCart(userId);
  }

  /**
   * Удаление позиции из корзины
   */
  async removeItem(userId: string, itemId: string): Promise<CartResponse> {
    const rawCart = await this.getOrCreateRawCart(userId);

    const cartItem = await this.prisma.cartItem.findFirst({
      where: {
        id: itemId,
        cartId: rawCart.id,
      },
    });

    if (!cartItem) {
      throw new NotFoundError("CART_ITEM_NOT_FOUND", "Позиция не найдена в вашей корзине");
    }

    await this.prisma.cartItem.delete({
      where: { id: itemId },
    });

    await this.prisma.cart.update({
      where: { id: rawCart.id },
      data: { updatedAt: new Date() },
    });

    return this.getUserCart(userId);
  }

  /**
   * Полная очистка корзины текущего пользователя
   */
  async clearCart(userId: string): Promise<CartResponse> {
    const rawCart = await this.getOrCreateRawCart(userId);

    await this.prisma.cartItem.deleteMany({
      where: { cartId: rawCart.id },
    });

    await this.prisma.cart.update({
      where: { id: rawCart.id },
      data: { updatedAt: new Date() },
    });

    return this.getUserCart(userId);
  }
}
