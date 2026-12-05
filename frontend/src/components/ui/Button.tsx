import React from "react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: any[]) {
  return twMerge(clsx(inputs));
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "chocolate";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      isLoading = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-medium font-sans transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-chocolate focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none tracking-wide cursor-pointer active:scale-[0.99]";

    // Brandbook v2.0 Color Variants
    const variants = {
      // Primary Action CTA: Dusty Rose (#B77D78) with white text
      primary: "bg-brand-rose text-white hover:bg-brand-roseHover shadow-xs hover:shadow-sm active:bg-[#965E59]",
      
      // Secondary Surface Action: Warm Beige (#D8C4B3) with Chocolate text (#49352E)
      secondary: "bg-brand-beige text-brand-chocolate hover:bg-[#CBB4A1] active:bg-[#BFA692]",
      
      // Chocolate Action: (#49352E) with white text
      chocolate: "bg-brand-chocolate text-white hover:bg-brand-chocolateHover shadow-xs active:bg-[#2C1D18]",
      
      // Outline: Taupe border (#A58E80) with Chocolate text
      outline: "border border-brand-taupe/60 bg-transparent text-brand-chocolate hover:bg-brand-beige/25 hover:border-brand-chocolate active:bg-brand-beige/40",
      
      // Ghost: Chocolate text with light ivory hover
      ghost: "text-brand-chocolate hover:bg-brand-beige/30 active:bg-brand-beige/50",
      
      // Semantic Danger
      danger: "bg-red-700 text-white hover:bg-red-800 active:bg-red-900 shadow-xs",
    };

    const sizes = {
      sm: "h-9 px-3.5 text-xs rounded-md",
      md: "h-11 min-h-[44px] px-5 text-sm rounded-md",
      lg: "h-12 min-h-[48px] px-7 text-[15px] rounded-md font-semibold",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {isLoading && (
          <svg
            className="mr-2.5 h-4 w-4 animate-spin text-current"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v8H4z"
            ></path>
          </svg>
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
