"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../../lib/auth-context";
import { Button } from "../../components/ui/Button";
import { AlertCircle, Lock, Mail } from "lucide-react";

function getSafeRedirectUrl(param: string | null): string {
  if (!param) return "/cabinet";
  // Safe internal path check: must start with a single slash, not //, no backslashes, no protocol
  if (
    param.startsWith("/") &&
    !param.startsWith("//") &&
    !param.includes("\\") &&
    !param.includes("://")
  ) {
    return param;
  }
  return "/cabinet";
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const redirectParam = searchParams.get("redirect");
  const targetRedirect = getSafeRedirectUrl(redirectParam);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const loggedUser = await login(email, password);
      if (redirectParam) {
        router.push(targetRedirect);
      } else if (loggedUser?.role === "ADMIN") {
        router.push("/admin");
      } else {
        router.push("/cabinet");
      }
    } catch (err: any) {
      setError(
        err.message || "Неверный логин или пароль. Пожалуйста, проверьте данные."
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md w-full bg-white p-7 sm:p-8 border border-[#EFECE6] rounded-xs shadow-2xs space-y-5">
      <div className="text-center">
        <span className="text-xs text-[#8C7E75] font-medium">
          Личный кабинет
        </span>
        <h1 className="font-serif text-2xl font-normal text-brand-chocolate mt-1">
          Вход в аккаунт
        </h1>
        <p className="text-xs text-[#8C7E75] mt-1.5">
          Войдите для доступа к купленным выкройкам и оформлению заказов
        </p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xs flex items-start space-x-2 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-brand-chocolate mb-1">
            Email *
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-[#8C7E75] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#E0DBD1] rounded-xs focus:outline-none focus:border-brand-chocolate"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-medium text-brand-chocolate">
              Пароль *
            </label>
            <Link
              href="/forgot-password"
              className="text-xs text-brand-rose hover:text-brand-chocolate hover:underline"
            >
              Забыли пароль?
            </Link>
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-[#8C7E75] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Минимум 8 символов"
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#E0DBD1] rounded-xs focus:outline-none focus:border-brand-chocolate"
            />
          </div>
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full text-sm mt-2 min-h-[44px]"
          isLoading={isLoading}
          disabled={isLoading}
        >
          Войти
        </Button>
      </form>

      <div className="pt-4 border-t border-[#EFECE6] text-center text-xs text-[#8C7E75]">
        Нет аккаунта?{" "}
        <Link
          href={
            redirectParam
              ? `/register?redirect=${encodeURIComponent(redirectParam)}`
              : "/register"
          }
          className="text-brand-chocolate hover:text-brand-rose font-medium underline"
        >
          Зарегистрироваться
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="bg-white min-h-[80vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <Suspense
        fallback={
          <div className="max-w-md w-full bg-white p-8 border border-atelier-border rounded-sm shadow-sm text-center py-12 text-xs text-atelier-muted">
            Загрузка формы входа...
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}
