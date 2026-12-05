import { PrismaClient } from "@prisma/client";
import {
  checkSingleVariantFile,
  checkProductInstructionAvailability,
} from "./pattern-availability";

/**
 * Пересчитывает и синхронизирует статус производственной готовности товара (readiness_status).
 * Жизненный цикл статусов:
 * - NO_FILES: ни один активный вариант не содержит проверенного PDF-лекала
 * - PARTIALLY_PREPARED: часть вариантов укомплектована или отсутствует валидная инструкция по пошиву
 * - READY_FOR_PUBLICATION: 100% вариантов проверены конструктором + валидная инструкция, товар в статусе черновика
 * - PUBLISHED: 100% вариантов проверены + валидная инструкция и товар опубликован для продажи
 */
export async function recalculateProductReadiness(
  prisma: PrismaClient,
  productId: string
): Promise<string> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      instructions: {
        where: { isActive: true },
        orderBy: { version: "desc" },
      },
      variants: {
        where: { isActive: true },
        include: {
          size: true,
          digitalFiles: {
            where: { isActive: true },
            include: {
              currentVersion: true,
              versions: {
                orderBy: { versionNumber: "desc" },
              },
            },
          },
        },
      },
    },
  });

  if (!product) return "NO_FILES";

  const activeVariants = product.variants.filter((v) => v.size.code !== "ALL");
  const totalActive = activeVariants.length;

  const preparedVariants = activeVariants.filter((v) => checkSingleVariantFile(v).isAvailable);
  const preparedCount = preparedVariants.length;
  const instCheck = checkProductInstructionAvailability(product);

  let newStatus = "NO_FILES";
  if (totalActive === 0 || (preparedCount === 0 && !instCheck.isAvailable)) {
    newStatus = "NO_FILES";
  } else if (preparedCount < totalActive || !instCheck.isAvailable) {
    newStatus = "PARTIALLY_PREPARED";
  } else {
    newStatus = product.isActive ? "PUBLISHED" : "READY_FOR_PUBLICATION";
  }

  if (product.readinessStatus !== newStatus && typeof prisma.product?.update === "function") {
    await prisma.product.update({
      where: { id: productId },
      data: { readinessStatus: newStatus },
    });
  }

  return newStatus;
}
