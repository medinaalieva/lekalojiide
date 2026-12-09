"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "../components/ui/Button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Логируем только технический идентификатор без утечки чувствительных данных в UI
    if (error?.digest) {
      console.error("[LEKALO ZHIIDE] Unexpected UI error digest:", error.digest);
    }
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 sm:px-6 lg:px-8 py-20 text-center">
      <div className="max-w-md mx-auto">
        <div className="w-16 h-16 rounded-full bg-rose-50 border border-rose-200/70 flex items-center justify-center mx-auto mb-6 text-brand-rose">
          <AlertTriangle className="w-8 h-8 stroke-[1.5]" />
        </div>
        <p className="text-xs uppercase tracking-widest text-brand-800 font-semibold mb-2">
          Временный сбой
        </p>
        <h1 className="text-2xl sm:text-3xl font-serif font-bold text-brand-950 mb-3">
          Не удалось загрузить страницу
        </h1>
        <p className="text-sm text-atelier-muted mb-8 leading-relaxed">
          Произошла непредвиденная ошибка при отображении раздела. Попробуйте обновить страницу или вернуться на главную.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={() => reset()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Повторить попытку
          </Button>
          <Link href="/" className="w-full sm:w-auto">
            <Button variant="secondary" size="lg" className="w-full sm:w-auto">
              На главную
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
