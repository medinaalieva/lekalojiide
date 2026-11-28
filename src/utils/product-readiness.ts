import { PrismaClient, FileType } from "@prisma/client";

/**
 * Пересчитывает и синхронизирует статус производственной готовности товара (readiness_status).
 * Жизненный цикл статусов:
 * - NO_FILES: ни один активный вариант не содержит проверенного PDF-лекала
 * - PARTIALLY_PREPARED: часть вариантов укомплектована, но отсутствуют обязательные PDF
 * - READY_FOR_PUBLICATION: 100% вариантов проверены конструктором, товар в статусе черновика
 * - PUBLISHED: 100% вариантов проверены и товар опубликован для продажи
 */
export async function recalculateProductReadiness(
  prisma: PrismaClient,
  productId: string
): Promise<string> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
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

  const preparedVariants = activeVariants.filter((v) => {
    const pat = v.digitalFiles.find((df) => df.fileType === FileType.PATTERN);
    if (!pat) return false;
    const ver = pat.currentVersion || pat.versions?.[0];
    if (!ver) return false;
    if (Number(ver.fileSizeBytes) < 1024) return false;
    if (ver.isVerified === false) return false;
    return true;
  });

  const preparedCount = preparedVariants.length;

  let newStatus = "NO_FILES";
  if (totalActive === 0 || preparedCount === 0) {
    newStatus = "NO_FILES";
  } else if (preparedCount < totalActive) {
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
