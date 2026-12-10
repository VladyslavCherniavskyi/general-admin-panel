import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { GenerationCost } from "@/core/generation-cost.server";
import { getGenerationCosts, updateGenerationCost } from "@/server-fns/generation-cost";

const costsQuery = { queryKey: ["generation-costs"], queryFn: () => getGenerationCosts() };

/** Вартість однієї генерації в кредитах — окремо для кожного проєкту. */
export function GenerationCostSection() {
  const costs = useQuery(costsQuery);

  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm md:p-5">
      <h3 className="text-sm font-semibold">Вартість генерації</h3>
      <p className="text-xs text-muted-foreground">Скільки кредитів списується за одну генерацію</p>
      <div className="mt-4 space-y-3">
        {costs.isPending ? (
          <Skeleton className="h-9" />
        ) : costs.error ? (
          <p className="text-sm text-rose-600">Не вдалося завантажити: {costs.error.message}</p>
        ) : (
          costs.data.map((c) => <CostRow key={c.projectId} cost={c} />)
        )}
      </div>
    </section>
  );
}

function CostRow({ cost }: { cost: GenerationCost }) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(cost.credits === null ? "" : String(cost.credits));
  const [saved, setSaved] = useState(false);

  const credits = Number(value);
  const valid = /^\d+$/.test(value) && credits <= 100_000;
  const dirty = cost.credits !== null && valid && credits !== cost.credits;

  const save = useMutation({
    mutationFn: () => updateGenerationCost({ data: { projectId: cost.projectId, credits } }),
    onSuccess: (result) => {
      queryClient.setQueryData<GenerationCost[]>(costsQuery.queryKey, (prev) =>
        prev?.map((c) => (c.projectId === cost.projectId ? { ...c, credits: result } : c)),
      );
      setValue(String(result));
      setSaved(true);
    },
  });

  return (
    <form
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty && !save.isPending) save.mutate();
      }}
    >
      <span className="min-w-0 flex-1 text-sm break-words" title={cost.name}>
        {cost.name}
      </span>
      {cost.credits === null ? (
        <span className="text-sm text-muted-foreground">{cost.error ?? "Недоступно"}</span>
      ) : (
        <div className="flex items-center gap-2">
          <Input
            aria-label={`Вартість генерації для ${cost.name}, кредитів`}
            inputMode="numeric"
            value={value}
            onChange={(e) => {
              setValue(e.target.value.replace(/\D/g, "").slice(0, 6));
              setSaved(false);
              save.reset();
            }}
            className="h-9 w-24 text-right tabular-nums"
          />
          <span className="text-sm text-muted-foreground">кредитів</span>
          {dirty ? (
            <Button type="submit" size="sm" disabled={save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" /> : null}
              Зберегти
            </Button>
          ) : saved ? (
            <span className="flex items-center gap-1 text-sm text-emerald-700">
              <Check className="size-4" />
              Збережено
            </span>
          ) : null}
        </div>
      )}
      {save.error ? <p className="w-full text-sm text-rose-600">{save.error.message}</p> : null}
      {value !== "" && !valid ? (
        <p className="w-full text-sm text-rose-600">Не більше 100 000 кредитів</p>
      ) : null}
    </form>
  );
}
