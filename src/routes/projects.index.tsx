import { queryOptions, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FolderKanban,
  Globe,
  Plug,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { useState, type ComponentType } from "react";

import { AdminLayout } from "@/components/AdminLayout";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ProjectStatus } from "@/core/types";
import { cn } from "@/lib/utils";
import { TIME_ZONE } from "@/lib/format";
import { fromSnapshot, loadSnapshot } from "@/lib/queries";
import { getProjectStatuses } from "@/server-fns/projects";

const projectsQuery = queryOptions({
  queryKey: ["projects", "status"],
  queryFn: () => getProjectStatuses(),
  staleTime: 60_000,
});

export const Route = createFileRoute("/projects/")({
  head: () => ({ meta: [{ title: "Проєкти — shessemu hub" }] }),
  loader: ({ context }) => loadSnapshot(context.queryClient, projectsQuery),
  component: ProjectsPage,
});

type State = ProjectStatus["state"];

const STATE_STYLE: Record<
  State,
  {
    label: string;
    icon: ComponentType<{ className?: string }>;
    dot: string;
    pill: string;
    panel: string;
  }
> = {
  online: {
    label: "Онлайн",
    icon: CheckCircle2,
    dot: "bg-emerald-500",
    pill: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    panel: "",
  },
  error: {
    label: "Помилка зʼєднання",
    icon: XCircle,
    dot: "bg-rose-500",
    pill: "bg-rose-50 text-rose-700 ring-rose-600/20",
    panel: "border-rose-200 bg-rose-50/60 text-rose-800",
  },
  config_error: {
    label: "Помилка конфігурації",
    icon: AlertTriangle,
    dot: "bg-amber-500",
    pill: "bg-amber-50 text-amber-800 ring-amber-600/20",
    panel: "border-amber-200 bg-amber-50/60 text-amber-900",
  },
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("uk-UA", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: TIME_ZONE,
  });
}

function StatusPill({ state }: { state: State }) {
  const style = STATE_STYLE[state];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
        style.pill,
      )}
    >
      <span className="relative flex size-2">
        {state === "online" ? (
          <span
            className={cn(
              "absolute inline-flex size-full animate-ping rounded-full opacity-60",
              style.dot,
            )}
          />
        ) : null}
        <span className={cn("relative inline-flex size-2 rounded-full", style.dot)} />
      </span>
      {style.label}
    </span>
  );
}

function ProjectCard({ project, dimmed }: { project: ProjectStatus; dimmed: boolean }) {
  const style = STATE_STYLE[project.state];
  const Icon = style.icon;
  const initial = project.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <article
      className={cn(
        "group flex flex-col rounded-xl border bg-card p-5 shadow-sm transition-all",
        "hover:-translate-y-0.5 hover:shadow-md",
        dimmed && "opacity-60",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-orange-50 to-orange-100 text-base font-semibold text-orange-800 ring-1 ring-orange-200">
            {initial}
          </div>
          <div className="min-w-0">
            <h3 className="truncate font-semibold leading-tight">{project.name}</h3>
            <p className="truncate font-mono text-xs text-muted-foreground">{project.id}</p>
          </div>
        </div>
        <StatusPill state={project.state} />
      </div>

      <dl className="mt-5 space-y-2 text-sm">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Plug className="size-4 shrink-0" />
          <dt className="sr-only">Адаптер</dt>
          <dd>
            {project.adapter ? (
              <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                {project.adapter}
              </span>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground">
          <Globe className="size-4 shrink-0" />
          <dt className="sr-only">URL</dt>
          <dd className="min-w-0 truncate" title={project.url ?? undefined}>
            {project.url ?? "URL не вказано"}
          </dd>
        </div>
      </dl>

      {project.error ? (
        <div
          className={cn(
            "mt-4 flex gap-2 rounded-lg border px-3 py-2.5 text-sm leading-snug",
            style.panel,
          )}
        >
          <Icon className="mt-0.5 size-4 shrink-0" />
          <p className="break-words">{project.error}</p>
        </div>
      ) : null}

      <div className="mt-auto flex items-center gap-1.5 pt-4 text-xs text-muted-foreground">
        <Clock className="size-3.5" />
        Перевірено о {formatTime(project.checkedAt)}
      </div>
    </article>
  );
}

function SummaryItem({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "slate" | "emerald" | "rose" | "amber";
}) {
  const tones = {
    slate: "text-foreground",
    emerald: "text-emerald-600",
    rose: "text-rose-600",
    amber: "text-amber-600",
  } as const;
  return (
    <div className="rounded-xl border bg-card px-4 py-3 shadow-sm">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className={cn("mt-1 text-2xl font-semibold tabular-nums", tones[tone])}>{value}</div>
    </div>
  );
}

const ENV_EXAMPLE = `PROJECTS=demo1,newproject

PROJECT_NEWPROJECT_NAME=New project
PROJECT_NEWPROJECT_ADAPTER=mock
PROJECT_NEWPROJECT_URL=https://api.example.com
PROJECT_NEWPROJECT_TOKEN=...`;

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-stone-300 transition-colors hover:bg-white/10 hover:text-white"
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? "Скопійовано" : "Копіювати"}
    </button>
  );
}

function HowToAdd() {
  const steps = [
    <>
      Допишіть id проєкту в <code className="font-mono text-foreground">PROJECTS</code> через кому.
    </>,
    <>
      Додайте змінні з префіксом{" "}
      <code className="font-mono text-foreground">PROJECT_&lt;ID&gt;_</code>: назву, адаптер, URL і
      доступи (токен або логін і пароль — залежить від адаптера).
    </>,
    <>Перезапустіть контейнер — проєкт зʼявиться в цьому списку.</>,
  ];

  return (
    <section className="grid gap-6 rounded-xl border bg-muted/40 p-5 md:grid-cols-[1fr_1.1fr] md:p-6">
      <div>
        <h2 className="font-semibold">Як підключити проєкт</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Проєкти задаються лише через <code className="font-mono">.env</code> — ключі зберігаються
          на сервері й не потрапляють у браузер.
        </p>
        <ol className="mt-4 space-y-3">
          {steps.map((step, i) => (
            <li key={i} className="flex gap-3 text-sm text-muted-foreground">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-background text-xs font-semibold text-foreground ring-1 ring-border">
                {i + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="min-w-0 overflow-hidden rounded-lg bg-stone-900 shadow-sm">
        <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
          <span className="font-mono text-xs text-stone-400">.env</span>
          <CopyButton text={ENV_EXAMPLE} />
        </div>
        <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-stone-100">
          {ENV_EXAMPLE}
        </pre>
      </div>
    </section>
  );
}

function ProjectsPage() {
  const { data, error, refetch, isFetching, dataUpdatedAt } = useQuery({
    ...projectsQuery,
    ...fromSnapshot(Route.useLoaderData(), projectsQuery.queryKey),
  });
  const projects = data ?? [];
  const count = (state: State) => projects.filter((p) => p.state === state).length;

  return (
    <AdminLayout title="Проєкти">
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Підключені проєкти</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Статус зʼєднання з API кожного проєкту
              {dataUpdatedAt
                ? ` · оновлено о ${formatTime(new Date(dataUpdatedAt).toISOString())}`
                : ""}
            </p>
          </div>
          <Button
            onClick={() => void refetch()}
            disabled={isFetching}
            className="w-full shadow-sm sm:w-auto"
          >
            <RefreshCw className={cn(isFetching && "animate-spin")} />
            {isFetching ? "Перевіряємо…" : "Перевірити ще раз"}
          </Button>
        </div>

        {error ? (
          <Alert variant="destructive">
            <AlertDescription>
              Не вдалося отримати статус проєктів: {error.message}
            </AlertDescription>
          </Alert>
        ) : null}

        {projects.length > 0 ? (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <SummaryItem label="Усього" value={projects.length} tone="slate" />
              <SummaryItem label="Онлайн" value={count("online")} tone="emerald" />
              <SummaryItem label="Помилки зʼєднання" value={count("error")} tone="rose" />
              <SummaryItem
                label="Помилки конфігурації"
                value={count("config_error")}
                tone="amber"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {projects.map((p) => (
                <ProjectCard key={p.id} project={p} dimmed={isFetching} />
              ))}
            </div>
          </>
        ) : data ? (
          <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted">
              <FolderKanban className="size-6 text-muted-foreground" />
            </div>
            <h3 className="mt-4 font-semibold">Жодного проєкту не підключено</h3>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Змінна <code className="font-mono">PROJECTS</code> порожня. Додайте проєкти за
              інструкцією нижче.
            </p>
          </div>
        ) : null}

        <HowToAdd />
      </div>
    </AdminLayout>
  );
}
