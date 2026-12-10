import { createFileRoute } from "@tanstack/react-router";

import { AlertCircle, Eye, EyeOff, KeyRound, Loader2, Lock, User } from "lucide-react";
import { useEffect, useState } from "react";

import { LogoMark } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PROJECT_HOME, isProjectPage } from "@/lib/access";
import { cn } from "@/lib/utils";

type LoginSearch = { redirect?: string; error?: string };
type Mode = "admin" | "token";

const ERRORS: Record<string, string> = {
  invalid: "Невірний логін або пароль.",
  token: "Невірний токен проєкту.",
  config:
    "Вхід не налаштовано: перевірте ADMIN_LOGIN, ADMIN_PASSWORD_HASH і SESSION_SECRET у .env (деталі — в логах сервера).",
};

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): LoginSearch => {
    const result: LoginSearch = {};
    if (typeof search["redirect"] === "string") result.redirect = search["redirect"];
    if (typeof search["error"] === "string") result.error = search["error"];
    return result;
  },
  head: () => ({ meta: [{ title: "Вхід" }] }),
  server: {
    handlers: {
      // Звичайний POST форми: працює й без JS, сесія ставиться httpOnly cookie.
      POST: async ({ request }) => {
        const { checkCredentials, createSessionToken, safeRedirectPath, sessionCookieHeader } =
          await import("@/core/auth.server");

        const form = await request.formData();

        // Вхід за токеном проєкту: доступ лише до цього проєкту.
        if (form.has("token")) {
          const { checkProjectToken } = await import("@/core/auth.server");
          const wanted = safeRedirectPath(String(form.get("redirect") ?? ""));
          const project = checkProjectToken(String(form.get("token") ?? ""));
          const token = project ? createSessionToken({ project: project.projectId }) : null;
          if (!token) {
            console.warn("[auth] Невдала спроба входу за токеном проєкту");
            return new Response(null, {
              status: 303,
              headers: { location: "/login?error=token" },
            });
          }
          const target = isProjectPage(new URL(wanted, request.url).pathname)
            ? wanted
            : PROJECT_HOME;
          return new Response(null, {
            status: 303,
            headers: { location: target, "set-cookie": sessionCookieHeader(request, token) },
          });
        }

        const login = String(form.get("login") ?? "");
        const password = String(form.get("password") ?? "");
        const redirectTo = safeRedirectPath(String(form.get("redirect") ?? ""));
        const back = (error: string) => {
          const params = new URLSearchParams({ error });
          if (redirectTo !== "/") params.set("redirect", redirectTo);
          return new Response(null, {
            status: 303,
            headers: { location: `/login?${params.toString()}` },
          });
        };

        const result = await checkCredentials(login, password);
        if (!result.ok) {
          if (result.reason === "not_configured") {
            console.warn("[auth] Спроба входу, але ADMIN_* / SESSION_SECRET не налаштовані");
            return back("config");
          }
          console.warn("[auth] Невдала спроба входу");
          return back("invalid");
        }

        const token = createSessionToken(result.login);
        if (!token) return back("config");

        return new Response(null, {
          status: 303,
          headers: { location: redirectTo, "set-cookie": sessionCookieHeader(request, token) },
        });
      },
    },
  },
  component: LoginPage,
});

function LoginPage() {
  const { redirect, error } = Route.useSearch();
  const errorText = error ? (ERRORS[error] ?? ERRORS["invalid"]) : null;
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<Mode>(error === "token" ? "token" : "admin");
  const [submitting, setSubmitting] = useState(false);
  // Спершу — заставка з назвою; форма — після кліку будь-де або натискання клавіші.
  // Після невдалої спроби входу (?error=) заставку не показуємо.
  const [entered, setEntered] = useState(Boolean(error));

  useEffect(() => {
    if (entered) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      setEntered(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [entered]);

  if (!entered) return <Splash onEnter={() => setEntered(true)} />;

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,#fffaf6_0%,#fff1e8_30%,#ffe4d4_65%,#fdd5c2_100%)] px-4 py-10">
      <div className="relative w-full max-w-sm animate-in duration-500 fade-in slide-in-from-bottom-4">
        <div className="mb-8 flex flex-col items-center text-center">
          <LogoMark />
          <h1 className="sr-only">Вхід</h1>
        </div>

        <div className="rounded-2xl border border-orange-100 bg-white/90 p-6 shadow-xl shadow-orange-900/5 backdrop-blur sm:p-7">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-stone-100 p-1">
            {(
              [
                ["admin", "Адміністратор"],
                ["token", "Токен проєкту"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                className={cn(
                  "h-8 rounded-md text-sm font-medium text-stone-500 transition-colors hover:text-stone-800",
                  mode === value && "bg-white text-stone-900 shadow-sm",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <form
            method="post"
            action="/login"
            className="space-y-5"
            onSubmit={() => setSubmitting(true)}
          >
            {redirect ? <input type="hidden" name="redirect" value={redirect} /> : null}

            {errorText ? (
              <div
                role="alert"
                className="flex gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <p>{errorText}</p>
              </div>
            ) : null}

            {mode === "token" ? (
              <div className="space-y-2">
                <Label htmlFor="token" className="text-stone-700">
                  Токен проєкту
                </Label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
                  <Input
                    id="token"
                    name="token"
                    type="password"
                    autoComplete="off"
                    required
                    autoFocus
                    placeholder="pt_…"
                    className="h-10 pl-9 font-mono"
                  />
                </div>
                <p className="text-xs text-stone-500">
                  Токен видає адміністратор; з ним видно лише ваш проєкт.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="login" className="text-stone-700">
                    Логін
                  </Label>
                  <div className="relative">
                    <User className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
                    <Input
                      id="login"
                      name="login"
                      autoComplete="username"
                      required
                      autoFocus
                      placeholder="admin"
                      className="h-10 pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password" className="text-stone-700">
                    Пароль
                  </Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
                    <Input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      placeholder="••••••••"
                      className="h-10 pr-10 pl-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Сховати пароль" : "Показати пароль"}
                      className="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-600"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
              </>
            )}

            <Button type="submit" className="h-10 w-full" disabled={submitting}>
              {submitting ? <Loader2 className="animate-spin" /> : null}
              {submitting ? "Входимо…" : "Увійти"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

/** Заставка перед формою входу: назва проєкту, клік будь-де — перехід до входу. */
function Splash({ onEnter }: { onEnter: () => void }) {
  return (
    <button
      type="button"
      onClick={onEnter}
      aria-label="Перейти до входу"
      className="relative flex min-h-screen w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,#fffaf6_0%,#fff1e8_30%,#ffe4d4_65%,#fdd5c2_100%)] px-4 py-10 focus-visible:outline-none"
    >
      {/* Мʼякі кольорові плями на фоні */}
      <span className="pointer-events-none absolute -top-24 -left-24 size-96 rounded-full bg-orange-200/50 blur-3xl" />
      <span className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full bg-rose-200/50 blur-3xl" />

      <span className="relative flex animate-in flex-col items-center text-center duration-700 fade-in zoom-in-95">
        <LogoMark size="lg" />
      </span>

      <span className="absolute bottom-12 animate-pulse text-sm font-medium text-stone-500">
        Натисніть будь-де, щоб увійти
      </span>
    </button>
  );
}
