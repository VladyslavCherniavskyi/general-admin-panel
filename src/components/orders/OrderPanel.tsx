// Панель деталей замовлення справа (shadcn Sheet). Відкрите замовлення живе в URL:
// ?order=<projectId>:<orderId>, тож посилання відкриває сторінку одразу з панеллю.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ChevronDown,
  ExternalLink,
  FileText,
  ImageOff,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { OrderAction, OrderDetailResult, OrderFile } from "@/core/types";
import { formatDateTime, formatMoney } from "@/lib/format";
import { parseOrderKey } from "@/lib/order-key";
import { orderDetailQuery } from "@/lib/queries";
import { STATUS_GROUP_STYLE } from "@/lib/status-groups";
import { cn } from "@/lib/utils";
import { resolveOrderDetails } from "@/order-details/registry";
import { RawDetails } from "@/order-details/RawDetails";
import { runOrderAction } from "@/server-fns/order-detail";

export function OrderPanel({
  value,
  onClose,
}: {
  /** Значення ?order= з URL. */
  value: string | undefined;
  onClose: () => void;
}) {
  const parsed = parseOrderKey(value);
  return (
    <Sheet open={Boolean(value)} onOpenChange={(open) => (open ? null : onClose())}>
      <SheetContent className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl">
        {parsed ? (
          <PanelBody key={value} projectId={parsed.projectId} orderId={parsed.orderId} />
        ) : (
          <>
            <SheetHeader>
              <SheetTitle>Замовлення</SheetTitle>
              <SheetDescription>Некоректне посилання на замовлення.</SheetDescription>
            </SheetHeader>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function PanelBody({ projectId, orderId }: { projectId: string; orderId: string }) {
  const query = useQuery(orderDetailQuery(projectId, orderId));

  if (query.error) {
    return (
      <>
        <SheetHeader className="border-b">
          <SheetTitle>Замовлення</SheetTitle>
          <SheetDescription className="sr-only">Помилка завантаження</SheetDescription>
        </SheetHeader>
        <div className="space-y-3 p-4">
          <Notice>Не вдалося відкрити замовлення: {query.error.message}</Notice>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            <RefreshCw className={cn(query.isFetching && "animate-spin")} />
            Спробувати ще раз
          </Button>
        </div>
      </>
    );
  }

  if (!query.data) {
    return (
      <>
        <SheetHeader className="border-b">
          <SheetTitle>
            <Skeleton className="h-6 w-48" />
          </SheetTitle>
          <SheetDescription className="sr-only">Завантаження</SheetDescription>
        </SheetHeader>
        <div className="space-y-3 p-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-24" />
          <Skeleton className="h-32" />
        </div>
      </>
    );
  }

  return (
    <Details
      data={query.data}
      refreshing={query.isFetching}
      onRefresh={() => void query.refetch()}
    />
  );
}

function Details({
  data,
  refreshing,
  onRefresh,
}: {
  data: OrderDetailResult;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { order, project } = data;
  const status = data.statuses.find((s) => s.id === order.status);
  const statusLabel = (id: string) => data.statuses.find((s) => s.id === id);
  const product = data.products.find((p) => p.id === order.product)?.label ?? order.product;
  const { Component, custom } = resolveOrderDetails(project.adapter, order.product);

  return (
    <>
      {/* 1. Шапка */}
      <SheetHeader className="gap-2 border-b pr-12">
        <div className="flex flex-wrap items-center gap-2">
          <SheetTitle className="text-lg">Замовлення #{order.number}</SheetTitle>
          <StatusBadge label={status?.label ?? order.status} group={status?.group} />
        </div>
        <SheetDescription>
          {project.name} · {product}
        </SheetDescription>
      </SheetHeader>

      <div className="space-y-6 p-4">
        <section className="grid grid-cols-2 gap-3 rounded-xl border bg-muted/30 p-3 text-sm">
          <Info label="Сума">
            <span className="text-base font-semibold tabular-nums">
              {formatMoney(order.amount, order.currency)}
            </span>
          </Info>
          <Info label="Клієнт">
            <div className="truncate font-medium">{order.customer.name ?? "—"}</div>
            {order.customer.contact ? (
              <div className="truncate text-xs text-sky-700">{order.customer.contact}</div>
            ) : null}
            <div className="font-mono text-xs text-muted-foreground">ID {order.customer.id}</div>
          </Info>
          <Info label="Створено">{formatDateTime(order.createdAt)}</Info>
          <Info label="Оплачено">{order.paidAt ? formatDateTime(order.paidAt) : "—"}</Info>
          <div className="col-span-2 flex flex-wrap gap-x-4 gap-y-1 border-t pt-2 text-xs">
            <Link
              to="/orders"
              search={{ projects: [project.id], q: order.customer.id }}
              className="text-sky-700 underline-offset-2 hover:underline"
            >
              Усі замовлення клієнта
            </Link>
            <button
              type="button"
              onClick={onRefresh}
              className="ml-auto inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
            >
              <RefreshCw className={cn("size-3", refreshing && "animate-spin")} />
              Оновити
            </button>
          </div>
        </section>

        {/* 2. Тіло — своє для проєкту й продукту */}
        <Section title={custom ? product : "Дані замовлення"}>
          <Component order={order} />
          {custom ? (
            <Collapsible className="mt-3">
              <CollapsibleTrigger className="group inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <ChevronDown className="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
                Усі поля з API проєкту
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-2 rounded-lg border bg-muted/20 p-3">
                <RawDetails order={order} />
              </CollapsibleContent>
            </Collapsible>
          ) : null}
        </Section>

        {/* 3. Файли */}
        {order.files.length ? (
          <Section title={`Файли (${order.files.length})`}>
            <Files files={order.files} />
          </Section>
        ) : null}

        {/* 4. Історія статусів */}
        {order.history?.length ? (
          <Section title="Історія статусів">
            <ol className="relative space-y-3 border-l pl-4">
              {[...order.history].reverse().map((h, i) => {
                const s = statusLabel(h.status);
                return (
                  <li key={`${h.status}-${h.at}-${i}`} className="relative">
                    <span
                      className="absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-2 ring-background"
                      style={{
                        background: s ? STATUS_GROUP_STYLE[s.group].color : "#a8a29e",
                      }}
                    />
                    <div className="text-sm font-medium">{s?.label ?? h.status}</div>
                    <div className="text-xs text-muted-foreground">{formatDateTime(h.at)}</div>
                  </li>
                );
              })}
            </ol>
          </Section>
        ) : null}

        {/* 5. Дії */}
        {data.actions.length ? (
          <Section title="Дії">
            <Actions data={data} />
          </Section>
        ) : null}
      </div>
    </>
  );
}

function Files({ files }: { files: OrderFile[] }) {
  const [preview, setPreview] = useState<OrderFile | null>(null);
  const images = files.filter((f) => f.type === "image");
  const media = files.filter((f) => f.type === "audio" || f.type === "video");
  const other = files.filter((f) => f.type === "file");

  return (
    <div className="space-y-3">
      {images.length ? (
        <div className="grid grid-cols-3 gap-2">
          {images.map((f) => (
            <button
              key={f.url}
              type="button"
              onClick={() => setPreview(f)}
              className="group relative aspect-square overflow-hidden rounded-lg border bg-muted"
              title={f.name}
            >
              <ImageWithFallback
                src={f.url}
                alt={f.name}
                className="size-full object-cover transition-transform group-hover:scale-105"
              />
            </button>
          ))}
        </div>
      ) : null}
      {media.map((f) => (
        <div key={f.url} className="space-y-1">
          <div className="truncate text-xs text-muted-foreground">{f.name}</div>
          {f.type === "audio" ? (
            <audio controls preload="none" src={f.url} className="w-full" />
          ) : (
            <video controls preload="metadata" src={f.url} className="w-full rounded-lg border" />
          )}
        </div>
      ))}
      {other.map((f) => (
        <a
          key={f.url}
          href={f.url}
          target="_blank"
          rel="noreferrer noopener"
          className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted/50"
        >
          <FileText className="size-4 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{f.name}</span>
          <ExternalLink className="size-3.5 text-muted-foreground" />
        </a>
      ))}

      <Dialog open={preview !== null} onOpenChange={(open) => (open ? null : setPreview(null))}>
        <DialogContent className="max-w-3xl p-2 sm:max-w-3xl">
          <DialogHeader className="sr-only">
            <DialogTitle>{preview?.name}</DialogTitle>
            <DialogDescription>Перегляд зображення</DialogDescription>
          </DialogHeader>
          {preview ? (
            <div className="space-y-2">
              <ImageWithFallback
                src={preview.url}
                alt={preview.name}
                className="max-h-[75vh] w-full rounded-md object-contain"
              />
              <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
                <span className="truncate">{preview.name}</span>
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 hover:text-foreground"
                >
                  Відкрити оригінал <ExternalLink className="size-3" />
                </a>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ImageWithFallback({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="flex size-full min-h-20 items-center justify-center text-muted-foreground">
        <ImageOff className="size-5" />
      </span>
    );
  }
  return (
    <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className={className} />
  );
}

function Actions({ data }: { data: OrderDetailResult }) {
  const queryClient = useQueryClient();
  const [active, setActive] = useState<OrderAction | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});

  const run = useMutation({
    mutationFn: (action: OrderAction) =>
      runOrderAction({
        data: {
          projectId: data.project.id,
          orderId: data.order.id,
          actionId: action.id,
          input: values,
        },
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(orderDetailQuery(data.project.id, data.order.id).queryKey, result);
      // Статус змінився — оновлюємо все, що від нього залежить.
      for (const key of [["orders", "list"], ["dashboard"], ["payments"], ["customers"]]) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
      setActive(null);
      setValues({});
    },
  });

  const start = (action: OrderAction) => {
    run.reset();
    setValues({});
    // Без підтвердження й полів — виконуємо одразу.
    if (!action.confirm && !action.fields?.length) run.mutate(action);
    else setActive(action);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {data.actions.map((action) => (
          <Button
            key={action.id}
            variant="outline"
            onClick={() => start(action)}
            disabled={run.isPending}
          >
            {run.isPending && run.variables?.id === action.id ? (
              <Loader2 className="animate-spin" />
            ) : null}
            {action.label}
          </Button>
        ))}
      </div>
      {run.error && !active ? <Notice>{run.error.message}</Notice> : null}

      <Dialog open={active !== null} onOpenChange={(open) => (open ? null : setActive(null))}>
        <DialogContent>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (active) run.mutate(active);
            }}
          >
            <DialogHeader>
              <DialogTitle>{active?.label}</DialogTitle>
              <DialogDescription>
                {active?.confirm ?? `Замовлення #${data.order.number}`}
              </DialogDescription>
            </DialogHeader>
            {active?.fields?.map((field) => (
              <div key={field.id} className="space-y-1.5">
                <Label htmlFor={`action-${field.id}`}>{field.label}</Label>
                {field.type === "textarea" ? (
                  <Textarea
                    id={`action-${field.id}`}
                    value={values[field.id] ?? ""}
                    maxLength={5000}
                    onChange={(e) => setValues((v) => ({ ...v, [field.id]: e.target.value }))}
                  />
                ) : (
                  <Input
                    id={`action-${field.id}`}
                    type={field.type === "number" ? "number" : "text"}
                    value={values[field.id] ?? ""}
                    maxLength={5000}
                    onChange={(e) => setValues((v) => ({ ...v, [field.id]: e.target.value }))}
                  />
                )}
              </div>
            ))}
            {run.error ? <Notice>{run.error.message}</Notice> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActive(null)}>
                Скасувати
              </Button>
              <Button type="submit" disabled={run.isPending}>
                {run.isPending ? <Loader2 className="animate-spin" /> : null}
                Виконати
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5">{children}</div>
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
