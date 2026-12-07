import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CircleCheck,
  EllipsisVertical,
  Link2,
  Megaphone,
  Mic,
  Paperclip,
  Send,
  Smile,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { AdminLayout } from "@/components/AdminLayout";
import { MultiSelect } from "@/components/orders/MultiSelect";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { matchesAudience, matchesCategory, SPECIAL_CATEGORIES } from "@/core/audience";
import type { Broadcast, BroadcastAudience } from "@/core/types";
import { formatDateTime, formatNumber, formatTime } from "@/lib/format";
import { broadcastsQuery, customersQuery, ordersMetaQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { sendBroadcast } from "@/server-fns/broadcasts";

export const Route = createFileRoute("/broadcasts")({
  head: () => ({ meta: [{ title: "Розсилка — shessemu hub" }] }),
  component: BroadcastsPage,
});

/** Ліміт Telegram на текст повідомлення. */
const MAX_TEXT = 4096;
const MAX_BUTTON_TEXT = 64;

const isUrl = (value: string) => /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(value.trim());

function BroadcastsPage() {
  const queryClient = useQueryClient();
  const customers = useQuery(customersQuery);
  const meta = useQuery(ordersMetaQuery);
  const history = useQuery(broadcastsQuery);

  const [projects, setProjects] = useState<string[]>([]);
  const [mode, setMode] = useState<"all" | "categories">("all");
  const [categories, setCategories] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [withButton, setWithButton] = useState(false);
  const [buttonText, setButtonText] = useState("");
  const [buttonUrl, setButtonUrl] = useState("");
  const [confirming, setConfirming] = useState(false);

  const byCategories = mode === "categories";
  const audience: BroadcastAudience = {
    ...(projects.length ? { projects } : {}),
    ...(byCategories && categories.length ? { categories } : {}),
  };

  // Категорії: «замовляли <продукт>» для кожного продукту + спеціальні.
  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of meta.data ?? []) for (const pr of p.products) map.set(pr.id, pr.label);
    return [
      ...[...map].map(([id, label]) => ({
        id,
        label: `Замовляли: ${label.toLowerCase()}`,
        hint: "хоча б одне замовлення",
      })),
      ...SPECIAL_CATEGORIES.map((c) => ({ id: c.id, label: c.label, hint: c.hint })),
    ];
  }, [meta.data]);
  const projectName = useMemo(
    () => new Map((meta.data ?? []).map((p) => [p.id, p.name])),
    [meta.data],
  );
  const categoryName = useMemo(
    () => new Map(categoryOptions.map((o) => [o.id, o.label])),
    [categoryOptions],
  );

  // Клієнти вибраних проєктів — від них рахуються категорії й отримувачі.
  const inProjects = useMemo(
    () =>
      (customers.data?.items ?? []).filter(
        (c) => !projects.length || projects.includes(c.projectId),
      ),
    [customers.data, projects],
  );
  const categoryCounts = useMemo(() => {
    const now = Date.now();
    return new Map(
      categoryOptions.map((o) => [
        o.id,
        inProjects.filter((c) => matchesCategory(c, o.id, now)).length,
      ]),
    );
  }, [categoryOptions, inProjects]);
  const recipients = useMemo(() => {
    if (!byCategories) return inProjects.length;
    if (!categories.length) return 0;
    const now = Date.now();
    return inProjects.filter((c) => matchesAudience(c, { categories }, now)).length;
  }, [inProjects, byCategories, categories]);

  const send = useMutation({
    mutationFn: () =>
      sendBroadcast({
        data: {
          message: {
            text,
            ...(withButton ? { button: { text: buttonText, url: buttonUrl } } : {}),
          },
          audience,
        },
      }),
    onSuccess: (broadcast) => {
      queryClient.setQueryData<Broadcast[]>(broadcastsQuery.queryKey, (prev) => [
        broadcast,
        ...(prev ?? []),
      ]);
      setText("");
      setWithButton(false);
      setButtonText("");
      setButtonUrl("");
    },
  });

  const buttonInvalid = withButton && (!buttonText.trim() || !isUrl(buttonUrl));
  const canSend =
    text.trim().length > 0 &&
    text.length <= MAX_TEXT &&
    !buttonInvalid &&
    recipients > 0 &&
    !send.isPending;

  const describeAudience = (a: BroadcastAudience) =>
    [
      a.projects?.length
        ? a.projects.map((id) => projectName.get(id) ?? id).join(", ")
        : "Усі проєкти",
      a.categories?.length
        ? a.categories.map((id) => categoryName.get(id) ?? id).join(", ")
        : "усі користувачі",
    ].join(" · ");

  return (
    <AdminLayout title="Розсилка">
      <div className="mx-auto max-w-7xl space-y-5">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Розсилка</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Повідомлення від бота проєкту користувачам у Telegram
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="space-y-5 rounded-xl border bg-card p-4 shadow-sm md:p-5">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Кому</h3>
              <div className="flex flex-wrap items-center gap-2">
                <MultiSelect
                  label="Проєкт"
                  options={(meta.data ?? []).map((p) => ({ value: p.id, label: p.name }))}
                  value={projects}
                  onChange={setProjects}
                />
                <div className="flex items-center gap-1 rounded-lg bg-muted p-1">
                  {(
                    [
                      ["all", "Усім користувачам", "Усім"],
                      ["categories", "Окремим категоріям", "Категоріям"],
                    ] as const
                  ).map(([value, label, short]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setMode(value)}
                      className={cn(
                        "h-7 rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                        mode === value && "bg-background text-foreground shadow-sm",
                      )}
                    >
                      {/* На вузькому екрані коротка назва, щоб картка не вилазила за екран. */}
                      <span className="sm:hidden">{short}</span>
                      <span className="hidden sm:inline">{label}</span>
                    </button>
                  ))}
                </div>
              </div>
              {byCategories ? (
                <div className="grid gap-2 pt-1 sm:grid-cols-2 xl:grid-cols-3">
                  {categoryOptions.map((o) => {
                    const checked = categories.includes(o.id);
                    return (
                      <label
                        key={o.id}
                        className={cn(
                          "flex cursor-pointer items-start gap-2.5 rounded-lg border bg-background px-3 py-2.5 transition-colors hover:bg-accent/40",
                          checked && "border-primary bg-accent/50 hover:bg-accent/50",
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) =>
                            setCategories((prev) =>
                              v === true ? [...prev, o.id] : prev.filter((id) => id !== o.id),
                            )
                          }
                          className="mt-0.5"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-medium">{o.label}</span>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {customers.data ? formatNumber(categoryCounts.get(o.id) ?? 0) : "…"}
                            </span>
                          </span>
                          <span className="block text-xs text-muted-foreground">{o.hint}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : null}
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Users className="size-4" />
                {customers.data ? (
                  <>
                    Отримувачів:{" "}
                    <span className="font-semibold text-foreground tabular-nums">
                      {formatNumber(recipients)}
                    </span>
                    {byCategories && !categories.length
                      ? " — виберіть хоча б одну категорію"
                      : null}
                  </>
                ) : customers.error ? (
                  "Не вдалося порахувати отримувачів"
                ) : (
                  <Skeleton className="h-4 w-28" />
                )}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <Label htmlFor="broadcast-text" className="text-sm font-semibold">
                  Текст повідомлення
                </Label>
                <span
                  className={cn(
                    "text-xs tabular-nums text-muted-foreground",
                    text.length > MAX_TEXT && "text-rose-600",
                  )}
                >
                  {formatNumber(text.length)} / {formatNumber(MAX_TEXT)}
                </span>
              </div>
              <Textarea
                id="broadcast-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Наприклад: Знижка 20% на відео до неділі 🎬"
                className="min-h-40 bg-background"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Switch
                  id="broadcast-button"
                  checked={withButton}
                  onCheckedChange={setWithButton}
                />
                <Label htmlFor="broadcast-button" className="text-sm font-semibold">
                  Кнопка з посиланням
                </Label>
              </div>
              {withButton ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    value={buttonText}
                    maxLength={MAX_BUTTON_TEXT}
                    onChange={(e) => setButtonText(e.target.value)}
                    placeholder="Текст кнопки, напр. «Замовити»"
                    className="bg-background"
                  />
                  <div>
                    <Input
                      value={buttonUrl}
                      onChange={(e) => setButtonUrl(e.target.value)}
                      placeholder="https://…"
                      aria-invalid={buttonUrl !== "" && !isUrl(buttonUrl)}
                      className="bg-background"
                    />
                    {buttonUrl !== "" && !isUrl(buttonUrl) ? (
                      <p className="mt-1 text-xs text-rose-600">
                        Посилання має починатися з http:// або https://
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            {send.error ? <Notice>Не вдалося надіслати: {send.error.message}</Notice> : null}
            {send.data ? <SendResult broadcast={send.data} /> : null}

            <div className="flex justify-end border-t pt-4">
              <Button disabled={!canSend} onClick={() => setConfirming(true)}>
                <Send />
                {send.isPending ? "Надсилаємо…" : "Надіслати"}
              </Button>
            </div>
          </section>

          <aside className="lg:sticky lg:top-4 lg:self-start">
            <Preview
              botName="shessemu hub bot"
              text={text}
              button={withButton && buttonText.trim() ? buttonText.trim() : null}
            />
          </aside>
        </div>

        <section className="space-y-2">
          <h3 className="text-base font-semibold">Історія розсилок</h3>
          <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
            {!history.data ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 3 }, (_, i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            ) : history.data.length === 0 ? (
              <p className="flex flex-col items-center gap-2 px-6 py-12 text-center text-sm text-muted-foreground">
                <Megaphone className="size-6 opacity-50" />
                Розсилок ще не було
              </p>
            ) : (
              <>
                {/* Телефон: картки замість таблиці, щоб нічого не гортати вбік. */}
                <ul className="divide-y md:hidden">
                  {history.data.map((b) => (
                    <li key={b.id} className="space-y-1.5 px-4 py-3">
                      <div className="text-xs text-muted-foreground">
                        {formatDateTime(b.createdAt)} · {describeAudience(b.audience)}
                      </div>
                      <div className="line-clamp-3 text-sm whitespace-pre-line">
                        {b.message.text}
                      </div>
                      {b.message.button ? (
                        <div className="flex items-center gap-1 text-xs text-sky-700">
                          <Link2 className="size-3" />
                          {b.message.button.text}
                        </div>
                      ) : null}
                      <div className="flex flex-wrap gap-x-3 text-xs tabular-nums">
                        <span>Отримувачів: {formatNumber(b.recipients)}</span>
                        <span className="text-emerald-700">Доставлено: {formatNumber(b.sent)}</span>
                        <span className={b.failed ? "text-rose-700" : "text-muted-foreground"}>
                          Не доставлено: {formatNumber(b.failed)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                  <Table className="min-w-[760px]">
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead className="pl-4">Дата</TableHead>
                        <TableHead>Повідомлення</TableHead>
                        <TableHead>Кому</TableHead>
                        <TableHead className="text-right">Отримувачів</TableHead>
                        <TableHead className="text-right">Доставлено</TableHead>
                        <TableHead className="pr-4 text-right">Не доставлено</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {history.data.map((b) => (
                        <TableRow key={b.id}>
                          <TableCell className="pl-4 whitespace-nowrap text-muted-foreground">
                            {formatDateTime(b.createdAt)}
                          </TableCell>
                          <TableCell>
                            <div className="line-clamp-2 max-w-md whitespace-pre-line">
                              {b.message.text}
                            </div>
                            {b.message.button ? (
                              <div className="mt-0.5 flex items-center gap-1 text-xs text-sky-700">
                                <Link2 className="size-3" />
                                {b.message.button.text}
                              </div>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {describeAudience(b.audience)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatNumber(b.recipients)}
                          </TableCell>
                          <TableCell className="text-right text-emerald-700 tabular-nums">
                            {formatNumber(b.sent)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "pr-4 text-right tabular-nums",
                              b.failed ? "text-rose-700" : "text-muted-foreground",
                            )}
                          >
                            {formatNumber(b.failed)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Надіслати розсилку?</AlertDialogTitle>
            <AlertDialogDescription>
              Повідомлення отримають {formatNumber(recipients)} користувачів (
              {describeAudience(audience)}). Скасувати відправку буде неможливо.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Скасувати</AlertDialogCancel>
            <AlertDialogAction onClick={() => send.mutate()}>Надіслати</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

/** Повідомлення так, як його побачить користувач у чаті з ботом у Telegram. */
function Preview({
  botName,
  text,
  button,
}: {
  botName: string;
  text: string;
  button: string | null;
}) {
  // Час — лише в браузері, щоб SSR і клієнт не розійшлися.
  const [time, setTime] = useState("");
  useEffect(() => setTime(formatTime(Date.now())), []);
  const initials =
    botName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join("") || "Б";

  return (
    <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-[2rem] border-[7px] border-stone-800 bg-stone-800 shadow-xl">
      {/* Шапка чату */}
      <div className="flex items-center gap-3 bg-white px-3 py-2">
        <ArrowLeft className="size-5 text-sky-500" />
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-300 to-rose-400 text-sm font-semibold text-white">
          {initials}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-sm font-semibold text-stone-900">{botName}</div>
          <div className="text-xs text-stone-500">бот</div>
        </div>
        <EllipsisVertical className="size-5 text-stone-500" />
      </div>

      {/* Чат */}
      <div
        className="flex min-h-[380px] flex-col justify-end gap-2 px-3 py-3"
        style={{
          backgroundColor: "#c9dcb4",
          backgroundImage:
            "radial-gradient(circle at 20% 20%, rgb(255 255 255 / 0.25) 0 2px, transparent 3px), radial-gradient(circle at 70% 60%, rgb(255 255 255 / 0.2) 0 3px, transparent 4px), linear-gradient(160deg, #d5e6b9 0%, #b8d1a6 50%, #9fc3a0 100%)",
          backgroundSize: "46px 46px, 64px 64px, 100% 100%",
        }}
      >
        <span className="mx-auto mb-auto rounded-full bg-black/20 px-2.5 py-0.5 text-xs font-medium text-white">
          Сьогодні
        </span>

        <div className="max-w-[85%] space-y-1">
          <div className="relative rounded-2xl rounded-bl-md bg-white px-3 pt-1.5 pb-1 text-sm text-stone-900 shadow-sm">
            <span className="break-words whitespace-pre-wrap">
              {text.trim() ? text : <span className="text-stone-400">Текст повідомлення…</span>}
            </span>
            {/* Невидимий відступ під час, як у Telegram */}
            <span className="inline-block w-10" />
            <span className="absolute right-2.5 bottom-1 text-[11px] text-stone-400">{time}</span>
          </div>
          {button ? (
            <div className="relative rounded-lg bg-black/25 px-3 py-2 text-center text-sm font-medium text-white backdrop-blur-sm">
              <span className="break-words">{button}</span>
              <ArrowUpRight className="absolute top-1 right-1 size-3" />
            </div>
          ) : null}
        </div>
      </div>

      {/* Поле вводу */}
      <div className="flex items-center gap-3 bg-white px-3 py-2.5 text-stone-400">
        <Smile className="size-5" />
        <span className="flex-1 text-sm">Повідомлення</span>
        <Paperclip className="size-5" />
        <Mic className="size-5" />
      </div>
    </div>
  );
}

function SendResult({ broadcast: b }: { broadcast: Broadcast }) {
  const errors = b.projects.filter((p) => p.error);
  return (
    <div className="space-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5 text-sm text-emerald-900">
      <p className="flex items-center gap-2 font-medium">
        <CircleCheck className="size-4" />
        Надіслано: доставлено {formatNumber(b.sent)} з {formatNumber(b.recipients)}
        {b.failed ? `, не доставлено ${formatNumber(b.failed)}` : ""}
      </p>
      {errors.map((p) => (
        <p key={p.projectId} className="text-rose-700">
          «{p.name}»: {p.error}
        </p>
      ))}
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-2.5 text-sm leading-snug text-rose-800">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <p className="break-words">{children}</p>
    </div>
  );
}
