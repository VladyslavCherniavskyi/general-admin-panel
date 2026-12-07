import { CalendarRange, ChevronDown } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDay } from "@/lib/format";
import { todayUtc } from "@/lib/period";
import { cn } from "@/lib/utils";

export function DateRangeFilter({
  from,
  to,
  onChange,
}: {
  from: string | undefined;
  to: string | undefined;
  onChange: (range: { from?: string; to?: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(from ?? "");
  const [draftTo, setDraftTo] = useState(to ?? "");
  const today = todayUtc();
  const invalid = Boolean(draftFrom && draftTo && draftFrom > draftTo);
  const active = Boolean(from || to);
  const summary = active ? `${from ? formatDay(from) : "…"} – ${to ? formatDay(to) : "…"}` : null;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDraftFrom(from ?? "");
          setDraftTo(to ?? "");
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn("h-9 bg-card font-normal", active && "border-primary/60")}
        >
          <CalendarRange className="size-3.5" />
          Дати
          {summary ? (
            <span className="rounded bg-accent px-1.5 text-xs font-medium text-accent-foreground">
              {summary}
            </span>
          ) : null}
          <ChevronDown className="size-3.5 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (invalid) return;
            onChange({
              ...(draftFrom ? { from: draftFrom } : {}),
              ...(draftTo ? { to: draftTo } : {}),
            });
            setOpen(false);
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="orders-from">Від</Label>
              <Input
                id="orders-from"
                type="date"
                value={draftFrom}
                max={draftTo || today}
                onChange={(e) => setDraftFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="orders-to">До</Label>
              <Input
                id="orders-to"
                type="date"
                value={draftTo}
                min={draftFrom || undefined}
                max={today}
                onChange={(e) => setDraftTo(e.target.value)}
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => {
                onChange({});
                setOpen(false);
              }}
            >
              Скинути
            </Button>
            <Button type="submit" size="sm" className="flex-1" disabled={invalid}>
              Застосувати
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
