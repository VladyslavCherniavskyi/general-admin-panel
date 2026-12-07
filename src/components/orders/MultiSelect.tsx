import { Check, ChevronDown, X } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type Option = { value: string; label: string; hint?: ReactNode };

/** Кнопка-фільтр з вибором кількох значень. Порожній вибір — «усі». */
export function MultiSelect({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string;
  options: Option[];
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
}) {
  const selected = new Set(value);
  const first = options.find((o) => selected.has(o.value));
  const summary =
    value.length === 0 ? null : value.length === 1 && first ? first.label : `${value.length}`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          className={cn("h-9 bg-card font-normal", value.length > 0 && "border-primary/60")}
        >
          {label}
          {summary ? (
            <span className="max-w-32 truncate rounded bg-accent px-1.5 text-xs font-medium text-accent-foreground">
              {summary}
            </span>
          ) : null}
          <ChevronDown className="size-3.5 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-1">
        <ul className="max-h-72 overflow-y-auto">
          {options.map((o) => {
            const checked = selected.has(o.value);
            return (
              <li key={o.value}>
                <button
                  type="button"
                  onClick={() =>
                    onChange(checked ? value.filter((v) => v !== o.value) : [...value, o.value])
                  }
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
                >
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded border",
                      checked && "border-primary bg-primary text-primary-foreground",
                    )}
                  >
                    {checked ? <Check className="size-3" /> : null}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.hint}
                </button>
              </li>
            );
          })}
        </ul>
        {value.length > 0 ? (
          <button
            type="button"
            onClick={() => onChange([])}
            className="mt-1 flex w-full items-center justify-center gap-1 border-t px-2 pt-2 pb-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <X className="size-3" />
            Скинути
          </button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
