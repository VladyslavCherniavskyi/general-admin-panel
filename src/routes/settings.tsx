import { createFileRoute } from "@tanstack/react-router";
import { Globe, LogOut, Moon, ShieldCheck, Sun } from "lucide-react";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";

import { AdminLayout } from "@/components/AdminLayout";
import { GenerationCostSection } from "@/components/settings/GenerationCostSection";
import { ManagersSection } from "@/components/settings/ManagersSection";
import { Button } from "@/components/ui/button";
import { getStoredTheme, setStoredTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { useViewer } from "@/lib/viewer";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [{ title: "Налаштування" }] }),
  component: SettingsPage,
});

const THEMES: { value: Theme; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { value: "light", label: "Світла", icon: Sun },
  { value: "dark", label: "Темна", icon: Moon },
];

function SettingsPage() {
  const viewer = useViewer();
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => setTheme(getStoredTheme()), []);

  const chooseTheme = (value: Theme) => {
    setTheme(value);
    setStoredTheme(value);
  };

  return (
    <AdminLayout title="Налаштування">
      <div className="mx-auto max-w-3xl space-y-5">
        <h2 className="text-2xl font-semibold tracking-tight">Налаштування</h2>

        <Section title="Інтерфейс" description="Зберігається лише в цьому браузері">
          <Row label="Тема">
            <div className="flex items-center gap-1 rounded-lg bg-muted p-1">
              {THEMES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => chooseTheme(t.value)}
                  className={cn(
                    "flex h-7 items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                    theme === t.value && "bg-background text-foreground shadow-sm",
                  )}
                >
                  <t.icon className="size-3.5" />
                  {t.label}
                </button>
              ))}
            </div>
          </Row>
        </Section>

        <ManagersSection />

        <GenerationCostSection />

        <Section title="Регіональні" description="Однакові для всіх, задані в коді">
          <Row label="Мова" icon={Globe}>
            <Value>Українська</Value>
          </Row>
          <Row label="Формат дати">
            <Value>07.12.2026, 14:30</Value>
          </Row>
        </Section>

        <Section title="Обліковий запис">
          <Row label="Сесія" icon={ShieldCheck}>
            <Value>Діє 7 днів після входу</Value>
          </Row>
          {viewer?.role === "project" ? (
            <Row label="Вхід">
              <Value>За токеном проєкту «{viewer.projectName}»</Value>
            </Row>
          ) : (
            <Row label="Пароль">
              <Value>
                Змінюється командою <code className="rounded bg-muted px-1">npm run set-admin</code>
              </Value>
            </Row>
          )}
          <div className="pt-1">
            <form method="post" action="/logout">
              <Button type="submit" variant="outline" size="sm">
                <LogOut />
                Вийти з адмінки
              </Button>
            </form>
          </div>
        </Section>
      </div>
    </AdminLayout>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm md:p-5">
      <h3 className="text-sm font-semibold">{title}</h3>
      {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
      <div className="mt-4 space-y-3">{children}</div>
    </section>
  );
}

function Row({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon?: ComponentType<{ className?: string }>;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="flex items-center gap-2 text-sm">
        {Icon ? <Icon className="size-4 text-muted-foreground" /> : null}
        {label}
      </span>
      {children}
    </div>
  );
}

function Value({ children }: { children: ReactNode }) {
  return <span className="text-sm text-muted-foreground">{children}</span>;
}
