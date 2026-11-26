import React, { useState } from "react";
import Link from "next/link";
import { Product } from "../../types";

interface ProductCardProps {
  product: Product;
  priority?: boolean;
}

export function ProductCard({ product, priority = false }: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const basePrice = product.basePrice ?? product.priceFromKgs ?? 0;
  const currentPrice =
    product.currentPrice ??
    (product.isDiscountActive && product.discountPrice ? product.discountPrice : basePrice);
  const isDiscount = Boolean(
    product.isDiscountActive && product.discountPrice && product.discountPrice < basePrice
  );
  const discountPercent =
    product.discountPercent ??
    (isDiscount ? Math.round(((basePrice - product.discountPrice!) / basePrice) * 100) : 0);

  const categoryName = (product.category as any)?.title || product.category?.name;

  // Resolve cover image safely
  let coverImageUrl: string | undefined =
    typeof product.coverImage === "string"
      ? product.coverImage
      : (product.coverImage as any)?.imageUrl;
  if (!coverImageUrl && product.images && product.images.length > 0) {
    const coverObj = (product.images as any[]).find(
      (img) => typeof img === "object" && img?.isCover
    );
    const firstImg = product.images[0];
    coverImageUrl = coverObj
      ? coverObj.imageUrl || coverObj
      : typeof firstImg === "string"
      ? firstImg
      : firstImg?.imageUrl;
  }

  // Single subtle badge determination
  let singleBadgeText: string | null = null;
  let singleBadgeClass = "bg-white/95 text-brand-chocolate";

  if (isDiscount) {
    singleBadgeText = `-${discountPercent}%`;
    singleBadgeClass = "bg-brand-rose text-white";
  } else if (product.isNew) {
    singleBadgeText = "Новинка";
    singleBadgeClass = "bg-white/95 text-brand-graphite border border-[#EAE5DC]";
  } else if (product.isBestseller) {
    singleBadgeText = "Бестселлер";
    singleBadgeClass = "bg-[#F3EFE9] text-brand-chocolate border border-[#E5DFD5]";
  }

  return (
    <Link
      href={`/catalog/${product.slug}`}
      className="group flex flex-col transition-all duration-300"
    >
      {/* 1. Image container (aspect 3:4, clean background) */}
      <div className="relative aspect-[3/4] bg-[#F7F5F2] rounded-xs overflow-hidden">
        {coverImageUrl && !imgError ? (
          <img
            src={coverImageUrl}
            alt={product.title}
            className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-500 ease-out"
            loading={priority ? "eager" : "lazy"}
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="flex flex-col items-center justify-center p-6 text-[#A58E80] w-full h-full">
            <span className="text-[11px] uppercase tracking-wider text-[#A58E80]">
              LEKALOZHIYDE
            </span>
          </div>
        )}

        {/* Single subtle badge in top-left */}
        {singleBadgeText && (
          <div className="absolute top-2.5 left-2.5 z-10">
            <span
              className={`inline-block px-2 py-0.5 text-[10px] font-medium tracking-tight rounded-xs shadow-2xs ${singleBadgeClass}`}
            >
              {singleBadgeText}
            </span>
          </div>
        )}
      </div>

      {/* 2. Content underneath - clean, minimal editorial typography */}
      <div className="pt-3 pb-1 flex flex-col flex-1 justify-between">
        <div>
          {categoryName && (
            <p className="text-[11px] text-[#8C7E75] mb-0.5 truncate font-normal">
              {categoryName}
            </p>
          )}
          <h3 className="text-sm font-normal sm:font-medium text-brand-graphite group-hover:text-brand-chocolate transition-colors line-clamp-1 leading-snug">
            {product.title}
          </h3>
        </div>

        <div className="mt-1 flex items-baseline justify-between pt-1">
          <div className="flex items-baseline space-x-2">
            <span className="text-sm font-medium text-brand-chocolate">
              {currentPrice > 0 ? `${currentPrice.toLocaleString("ru-RU")} KGS` : "Бесплатно"}
            </span>
            {isDiscount && (
              <span className="text-xs text-[#A58E80] line-through font-normal">
                {basePrice.toLocaleString("ru-RU")} KGS
              </span>
            )}
          </div>

          <span className="text-xs text-[#8C7E75] group-hover:text-brand-chocolate transition-colors">
            Выбрать →
          </span>
        </div>
      </div>
    </Link>
  );
}
