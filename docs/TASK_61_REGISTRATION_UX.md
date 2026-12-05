# TASK 61 — Mobile & Desktop Registration UX Report

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**Файл:** `frontend/src/app/register/page.tsx`

---

## 1. Устранённые дефекты TASK 60

В TASK 60 на ширине `390px` длинный placeholder поля пароля (`"Минимум 8 символов (A-Z, a-z, 0-9)"`) обрезался по правому краю, дублируя текст подсказки под полем.

---

## 2. Внесённые UX-улучшения (без изменения бизнес-логики регистрации)

- **Placeholder пароля:** сокращён до `"Минимум 8 символов"` (не обрезается ни на `360×800`, ни на `390×844`). Требования сложности (`Минимум 8 знаков: заглавная (A–Z), строчная (a–z) и цифра (0–9)`) выведены под полем и связаны через `aria-describedby="register-password-hint"`.
- **Адаптивная сетка Имя/Фамилия:** `grid-cols-1 sm:grid-cols-2 gap-3` — на узких мобильных экранах (`360px` / `390px`) поля не сжимаются.
- **Мобильные клавиатуры и автозаполнение:**
  - `Имя`: `autoComplete="given-name"`, `htmlFor`/`id="register-first-name"`
  - `Фамилия`: `autoComplete="family-name"`, `htmlFor`/`id="register-last-name"`
  - `Email`: `type="email"`, `inputMode="email"`, `autoComplete="email"`, `autoCapitalize="none"`, `spellCheck={false}`
  - `Телефон`: `type="tel"`, `inputMode="tel"`, `autoComplete="tel"`
  - `Пароль`: `type="password"`, `autoComplete="new-password"`, `aria-invalid`
- **Touch targets и предотвращение iOS auto-zoom:** `min-h-[44px]` и `text-base sm:text-sm` на всех полях ввода (фактическая измеренная высота инпутов `46px`, кнопки «Зарегистрироваться» `48px`).
- **Контраст и focus states:** улучшен контраст placeholder (`#8C7B70`), иконок (`#7A6B63`), текста подсказки (`#6E5F57`), добавлены чёткие `focus:border-brand-chocolate focus:ring-2 focus:ring-brand-chocolate/15`.

---

## 3. Результаты проверки на 3 разрешениях

| Разрешение | `body.width` / Viewport | Horizontal Overflow | Placeholder пароля | Touch targets | Валидация |
|---|---|---:|---|---|---|
| `1440×900` (Desktop) | `1434px / 1440px` | `0px` | Без обрезки | `46px` / `48px` | Client-side OK |
| `390×844` (Mobile) | `384px / 390px` | `0px` | Без обрезки | `46px` / `48px` | Client-side OK |
| `360×800` (Small Mobile) | `354px / 360px` | `0px` | Без обрезки | `46px` / `48px` | Client-side OK |

- Клиентская валидация проверена без мутаций БД (`test@example.com` + `123` → HTML5 `minLength`; `test@example.com` + `12345678` → красный alert-баннер + красная рамка + текст требования сложности, `0` запросов к API).
