import React from "react";
import Link from "next/link";
import { LEGAL_CONFIG } from "../../config/legal";

interface LogoProps {
  variant?: "horizontal" | "mark" | "inverted" | "monochrome";
  size?: "sm" | "md" | "lg";
  withSlogan?: boolean;
  className?: string;
  asLink?: boolean;
}

export function LogoMark({
  variant = "horizontal",
  className = "w-9 h-9",
}: {
  variant?: "horizontal" | "mark" | "inverted" | "monochrome";
  className?: string;
}) {
  const isDark = variant === "inverted";
  const strokeColor = isDark ? "#F5E9DD" : "#49352E"; // Ivory on dark, Chocolate on light
  const secondaryStroke = isDark ? "#D8C4B3" : "#A58E80"; // Beige / Taupe
  const accentColor = isDark ? "#F5E9DD" : "#B77D78"; // Rose / Ivory

  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label={`Символ выкройки ${LEGAL_CONFIG.brandName}: контур лекала, пунктир, игла и нить`}
    >
      {/* 1. Bodice pattern piece outline (Контур детали выкройки) */}
      <path
        d="M 32 24 C 36 21 44 20 50 20 C 56 20 64 21 68 24 L 66 32 C 60 35 56 42 58 50 C 60 58 64 64 68 76 C 58 79 42 79 32 76 C 36 64 40 58 42 50 C 44 42 40 35 34 32 Z"
        stroke={strokeColor}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 2. Dotted seamline markup (Пунктирная линия разметки припуска) */}
      <path
        d="M 37 32 C 40 30 45 29 50 29 C 55 29 60 30 63 32 L 61 38 C 56 42 53 47 54 53 C 55 60 59 65 62 72 C 55 74 45 74 38 72 C 41 65 45 60 46 53 C 47 47 44 42 39 38 Z"
        stroke={secondaryStroke}
        strokeWidth="1.2"
        strokeDasharray="2.5 2.5"
        strokeLinecap="round"
      />

      {/* 3. Flowing thread (Нить, проходящая сквозь ткань и ушко) */}
      <path
        d="M 18 68 C 26 72 34 70 38 64 C 44 55 42 38 48 30 C 53 23 64 22 72 26 C 80 30 84 42 79 52 C 74 62 62 70 52 75 C 44 79 36 82 28 80 C 22 78 18 72 22 66 C 26 60 38 60 46 64"
        stroke={accentColor}
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* 4. Sewing needle (Игла с ушком) diagonally piercing through */}
      <path
        d="M 75 18 L 41 82"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Needle eye (Ушко иглы) */}
      <ellipse
        cx="72.5"
        cy="22.5"
        rx="1.2"
        ry="3.2"
        transform="rotate(-28 72.5 22.5)"
        fill={isDark ? "#49352E" : "#F5E9DD"}
        stroke={strokeColor}
        strokeWidth="1"
      />
    </svg>
  );
}

export function Logo({
  variant = "horizontal",
  size = "md",
  withSlogan = false,
  className = "",
  asLink = true,
}: LogoProps) {
  const isDark = variant === "inverted";
  const textColor = isDark ? "text-brand-ivory" : "text-brand-chocolate";
  const descColor = isDark ? "text-brand-beige" : "text-brand-taupe";
  const lineColor = isDark ? "bg-brand-beige/60" : "bg-brand-taupe/60";
  const sloganColor = isDark ? "text-brand-beige" : "text-brand-chocolate/80";

  // Sizing definitions matching Brandbook requirements (min ~150px)
  const sizeMap = {
    sm: {
      mark: "w-7 h-7 sm:w-8 sm:h-8",
      title: "text-xs sm:text-base tracking-[0.14em] sm:tracking-[0.18em]",
      desc: "text-[6.5px] sm:text-[7.5px] tracking-[0.18em] sm:tracking-[0.24em]",
      slogan: "text-[8.5px] sm:text-[9px]",
    },
    md: {
      mark: "w-8 h-8 sm:w-10 sm:h-10",
      title: "text-sm sm:text-xl tracking-[0.14em] sm:tracking-[0.2em]",
      desc: "text-[7px] sm:text-[9.5px] tracking-[0.18em] sm:tracking-[0.28em]",
      slogan: "text-[9px] sm:text-xs",
    },
    lg: {
      mark: "w-12 h-12 sm:w-16 sm:h-16",
      title: "text-xl sm:text-3xl tracking-[0.18em] sm:tracking-[0.22em]",
      desc: "text-[8.5px] sm:text-xs tracking-[0.22em] sm:tracking-[0.3em]",
      slogan: "text-xs sm:text-sm",
    },
  };

  const currentSize = sizeMap[size];

  if (variant === "mark") {
    const markContent = (
      <div className={`inline-flex items-center justify-center ${className}`}>
        <LogoMark variant={variant} className={currentSize.mark} />
      </div>
    );
    if (!asLink) return markContent;
    return (
      <Link href="/" aria-label={`${LEGAL_CONFIG.brandName} — Главная`} className="inline-flex">
        {markContent}
      </Link>
    );
  }

  const content = (
    <div className={`flex items-center space-x-3 group select-none ${className}`}>
      {/* Icon Mark */}
      <div className="shrink-0 transition-transform group-hover:scale-105 duration-300">
        <LogoMark variant={variant} className={currentSize.mark} />
      </div>

      {/* Wordmark & Typography */}
      <div className="flex flex-col justify-center">
        {/* Brand wordmark */}
        <span
          className={`font-serif font-bold uppercase leading-none transition-colors duration-200 ${textColor} ${currentSize.title}`}
          style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
        >
          {LEGAL_CONFIG.brandName}
        </span>

        {/* Descriptor: — В Ы К Р О Й К И   О Н Л А Й Н — */}
        <div className="flex items-center space-x-1.5 mt-1">
          <span className={`h-[1px] w-3 sm:w-5 ${lineColor}`} />
          <span
            className={`font-sans uppercase font-medium leading-tight whitespace-nowrap ${descColor} ${currentSize.desc}`}
          >
            ВЫКРОЙКИ ОНЛАЙН
          </span>
          <span className={`h-[1px] w-3 sm:w-5 ${lineColor}`} />
        </div>

        {/* Optional Slogan: «Твоя идея. Твоя форма.» */}
        {withSlogan && (
          <span
            className={`font-serif italic mt-1 leading-tight font-normal ${sloganColor} ${currentSize.slogan}`}
            style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
          >
            Твоя идея. Твоя форма.
          </span>
        )}
      </div>
    </div>
  );

  if (!asLink) return content;

  return (
    <Link href="/" aria-label={`${LEGAL_CONFIG.brandName} — Главная страница`} className="inline-flex py-1">
      {content}
    </Link>
  );
}
