import React from "react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { DifficultyLevel } from "../../types";

function cn(...inputs: any[]) {
  return twMerge(clsx(inputs));
}

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?:
    | "default"
    | "secondary"
    | "outline"
    | "success"
    | "warning"
    | "danger"
    | "neutral"
    | "rose"
    | "chocolate";
}

export function Badge({
  className,
  variant = "default",
  children,
  ...props
}: BadgeProps) {
  const variants = {
    // Brand default: Ivory background with Chocolate text
    default: "bg-brand-ivory text-brand-chocolate border-brand-beige",
    // Surface secondary: Warm Beige background
    secondary: "bg-brand-beige/60 text-brand-chocolate border-brand-taupe/40",
    // Outline: Clean Taupe border
    outline: "text-brand-chocolate border border-brand-taupe/60 bg-white/70",
    // Brand Accent: Dusty Rose
    rose: "bg-brand-rose text-white border-transparent shadow-2xs",
    // Brand Accent: Chocolate
    chocolate: "bg-brand-chocolate text-white border-transparent",
    // Semantic soft colors (non-conflicting with brand rose)
    success: "bg-emerald-50 text-emerald-900 border-emerald-200",
    warning: "bg-amber-50 text-amber-900 border-amber-200",
    danger: "bg-rose-50 text-red-800 border-red-200",
    neutral: "bg-gray-100 text-gray-700 border-gray-200",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 text-[11px] font-sans font-medium uppercase tracking-wider rounded-xs border",
        variants[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export function DifficultyBadge({ difficulty }: { difficulty?: DifficultyLevel | string }) {
  if (!difficulty) return null;

  const map: Record<
    string,
    { label: string; variant: "default" | "secondary" | "success" | "warning" | "danger" }
  > = {
    BEGINNER: { label: "Для начинающих", variant: "default" },
    EASY: { label: "Простой уровень", variant: "default" },
    MEDIUM: { label: "Средняя сложность", variant: "secondary" },
    INTERMEDIATE: { label: "Средняя сложность", variant: "secondary" },
    ADVANCED: { label: "Продвинутый", variant: "secondary" },
    EXPERT: { label: "Для опытных мастеров", variant: "secondary" },
  };

  const item = map[difficulty] || { label: difficulty, variant: "secondary" };

  return <Badge variant={item.variant}>{item.label}</Badge>;
}
