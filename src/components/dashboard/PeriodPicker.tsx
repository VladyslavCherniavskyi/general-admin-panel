import { CalendarRange } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDay } from "@/lib/format";
import {
  PERIOD_LABELS,
  PERIODS,
  todayUtc,
  type PeriodSearch,
  type ResolvedPeriod,
} from "@/lib/period";
import { cn } from "@/lib/utils";

const segment =
  "h-8 rounded-md px-2.5 sm:px-3 text-sm font-medium whitespace-nowrap transition-colors text-muted-foreground hover:text-foreground";
const segmentActive = "bg-background text-foreground shadow-sm hover:text-foreground";

export function PeriodPicker({
  value,
  onChange,
}: {
  value: ResolvedPeriod;
  onChange: (search: PeriodSearch) => void;
}) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(value.from);
  const [to, setTo] = useState(value.to);
  const today = todayUtc();
  const invalid = !from || !to || from > to;

  return (
    <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-muted p-1">
      {PERIODS.filter((p) => p !== "custom").map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onChange({ period: p })}
          className={cn(segment, value.period === p && segmentActive)}
        >
          {PERIOD_LABELS[p]}
        </button>
      ))}

      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) {
            setFrom(value.from);
            setTo(value.to);
          }
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              segment,
              "inline-flex items-center gap-1.5",
              value.period === "custom" && segmentActive,
            )}
          >
            <CalendarRange className="size-3.5" />
            {value.period === "custom" ? (
              `${formatDay(value.from)} – ${formatDay(value.to)}`
            ) : (
              <>
                {/* На вузькому екрані коротко, щоб усі кнопки влізли без прокрутки. */}
                <span className="sm:hidden">Свій</span>
                <span className="hidden sm:inline">{PERIOD_LABELS.custom}</span>
              </>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72">
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (invalid) return;
              onChange({ period: "custom", from, to });
              setOpen(false);
            }}
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="period-from">Від</Label>
                <Input
                  id="period-from"
                  type="date"
                  value={from}
                  max={to || today}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="period-to">До</Label>
                <Input
                  id="period-to"
                  type="date"
                  value={to}
                  min={from}
                  max={today}
                  onChange={(e) => setTo(e.target.value)}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Не довше за рік. Дні — за UTC.</p>
            <Button type="submit" size="sm" className="w-full" disabled={invalid}>
              Застосувати
            </Button>
          </form>
        </PopoverContent>
      </Popover>
    </div>
  );
}
