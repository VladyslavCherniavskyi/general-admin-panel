// Фолбек: показує order.raw як дерево «поле — значення», щоб будь-яке замовлення
// можна було переглянути ще до того, як для нього написано окремий компонент.
import type { JsonValue, OrderDetailView } from "@/core/types";
import { formatDateTime } from "@/lib/format";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function Value({ value }: { value: JsonValue }) {
  if (value === null) return <span className="text-muted-foreground">—</span>;
  if (typeof value === "boolean") return <span>{value ? "так" : "ні"}</span>;
  if (typeof value === "number") return <span className="tabular-nums">{value}</span>;
  if (typeof value === "string") {
    if (/^https?:\/\//i.test(value)) {
      return (
        <a
          href={value}
          target="_blank"
          rel="noreferrer noopener"
          className="break-all text-sky-700 underline-offset-2 hover:underline"
        >
          {value}
        </a>
      );
    }
    if (ISO_DATE.test(value) && !Number.isNaN(Date.parse(value))) {
      return <span title={value}>{formatDateTime(value)}</span>;
    }
    return value === "" ? (
      <span className="text-muted-foreground">порожньо</span>
    ) : (
      <span className="break-words whitespace-pre-wrap">{value}</span>
    );
  }
  return <Tree value={value} />;
}

function Tree({ value }: { value: JsonValue[] | { [key: string]: JsonValue } }) {
  const entries: [string, JsonValue][] = Array.isArray(value)
    ? value.map((v, i) => [String(i + 1), v])
    : Object.entries(value);
  if (entries.length === 0) {
    return <span className="text-muted-foreground">{Array.isArray(value) ? "[]" : "{}"}</span>;
  }
  return (
    <dl className="space-y-1.5">
      {entries.map(([key, v]) => {
        const nested = v !== null && typeof v === "object";
        return (
          <div key={key} className={nested ? "space-y-1.5" : "flex gap-3"}>
            <dt
              className={
                nested
                  ? "font-mono text-xs font-medium text-muted-foreground"
                  : "w-2/5 shrink-0 font-mono text-xs leading-5 break-all text-muted-foreground"
              }
            >
              {Array.isArray(value) ? `#${key}` : key}
            </dt>
            <dd className={nested ? "border-l-2 border-border pl-3" : "min-w-0 flex-1 text-sm"}>
              <Value value={v} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function RawDetails({ order }: { order: OrderDetailView }) {
  if (order.raw === null || typeof order.raw !== "object") {
    return (
      <div className="text-sm">
        <Value value={order.raw} />
      </div>
    );
  }
  return <Tree value={order.raw} />;
}
