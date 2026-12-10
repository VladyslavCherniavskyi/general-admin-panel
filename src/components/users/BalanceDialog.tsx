import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Minus, Plus } from "lucide-react";
import { useState } from "react";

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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import type { CustomerBalance, CustomersResult, ProjectCustomer } from "@/core/types";
import { formatDateTime, formatGenerations, formatNumber } from "@/lib/format";
import { customersQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { adjustCustomerBalance, getCustomerBalance } from "@/server-fns/balance";

const balanceKey = (c: ProjectCustomer) => ["balance", c.projectId, c.id] as const;

/** Баланс клієнта в генераціях: поточний стан, нарахування / списання та історія. */
export function BalanceDialog({
  customer,
  projectName,
  onClose,
}: {
  /** null — вікно закрите. */
  customer: ProjectCustomer | null;
  projectName: string | undefined;
  onClose: () => void;
}) {
  return (
    <Dialog open={customer !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        {customer ? (
          <BalanceContent
            key={`${customer.projectId}:${customer.id}`}
            customer={customer}
            projectName={projectName}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function BalanceContent({
  customer,
  projectName,
}: {
  customer: ProjectCustomer;
  projectName: string | undefined;
}) {
  const queryClient = useQueryClient();
  const balance = useQuery({
    queryKey: balanceKey(customer),
    queryFn: () =>
      getCustomerBalance({ data: { projectId: customer.projectId, customerId: customer.id } }),
  });

  const [mode, setMode] = useState<"add" | "remove">("add");
  const [amount, setAmount] = useState("");
  const [comment, setComment] = useState("");
  // Підтвердження перед зміною балансу — від випадкового натискання.
  const [confirming, setConfirming] = useState(false);

  const value = Number(amount);
  const validAmount = /^\d+$/.test(amount) && value > 0 && value <= 1_000_000;
  const current = balance.data?.balance ?? customer.balance ?? 0;
  const tooMuch = mode === "remove" && validAmount && value > current;

  const adjust = useMutation({
    mutationFn: () =>
      adjustCustomerBalance({
        data: {
          projectId: customer.projectId,
          customerId: customer.id,
          amount: mode === "add" ? value : -value,
          comment: comment.trim(),
        },
      }),
    onSuccess: (result: CustomerBalance) => {
      queryClient.setQueryData(balanceKey(customer), result);
      // Новий баланс одразу видно і в списку клієнтів.
      queryClient.setQueryData<CustomersResult>(customersQuery.queryKey, (prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((c) =>
                c.projectId === customer.projectId && c.id === customer.id
                  ? { ...c, balance: result.balance }
                  : c,
              ),
            }
          : prev,
      );
      setAmount("");
      setComment("");
      setConfirming(false);
    },
    onError: () => setConfirming(false),
  });

  const name = customer.name ?? (customer.username ? `@${customer.username}` : customer.id);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Баланс</DialogTitle>
        <DialogDescription>
          {name}
          {projectName ? ` · ${projectName}` : ""}
        </DialogDescription>
      </DialogHeader>

      <div className="rounded-lg bg-muted/60 px-4 py-3">
        <div className="text-xs text-muted-foreground">На балансі</div>
        <div className="text-2xl font-semibold tabular-nums">
          {balance.isPending && customer.balance === undefined ? (
            <Skeleton className="mt-1 h-7 w-28" />
          ) : (
            formatGenerations(current)
          )}
        </div>
      </div>

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (validAmount && !tooMuch && !adjust.isPending) setConfirming(true);
        }}
      >
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {(
            [
              ["add", "Нарахувати", Plus],
              ["remove", "Списати", Minus],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={cn(
                "flex h-8 items-center justify-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                mode === value && "bg-background text-foreground shadow-sm",
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bonus-amount">Генерацій</Label>
          <Input
            id="bonus-amount"
            inputMode="numeric"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value.replace(/\D/g, ""));
              adjust.reset();
            }}
            placeholder="3"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bonus-comment">Коментар</Label>
          <Input
            id="bonus-comment"
            value={comment}
            maxLength={200}
            onChange={(e) => setComment(e.target.value)}
            placeholder={
              mode === "add" ? "Напр. компенсація за затримку" : "Напр. оплата замовлення"
            }
          />
        </div>
        {tooMuch ? (
          <p className="text-sm text-rose-600">На балансі лише {formatGenerations(current)}.</p>
        ) : null}
        {adjust.error ? <p className="text-sm text-rose-600">{adjust.error.message}</p> : null}
        <Button
          type="submit"
          className="w-full"
          disabled={!validAmount || tooMuch || adjust.isPending}
        >
          {adjust.isPending ? <Loader2 className="animate-spin" /> : null}
          {mode === "add" ? "Нарахувати" : "Списати"}
          {validAmount ? ` ${formatGenerations(value)}` : ""}
        </Button>
      </form>

      <div className="space-y-2">
        <h4 className="text-sm font-semibold">Історія</h4>
        {balance.isPending ? (
          <div className="space-y-2">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : balance.error ? (
          <p className="text-sm text-rose-600">Не вдалося завантажити: {balance.error.message}</p>
        ) : balance.data.history.length === 0 ? (
          <p className="text-sm text-muted-foreground">Операцій ще не було</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {balance.data.history.map((op) => (
              <li key={op.id} className="flex items-start justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <div className="text-sm break-words">{op.comment || "Без коментаря"}</div>
                  <div className="text-xs text-muted-foreground">
                    {formatDateTime(op.at)} · {op.author}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div
                    className={cn(
                      "text-sm font-semibold tabular-nums",
                      op.amount > 0 ? "text-emerald-700" : "text-rose-700",
                    )}
                  >
                    {op.amount > 0 ? "+" : "−"}
                    {Math.abs(op.amount)}
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    = {op.balanceAfter}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <AlertDialog
        open={confirming}
        onOpenChange={(open) => !adjust.isPending && setConfirming(open)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {mode === "add" ? "Нарахувати" : "Списати"} {formatGenerations(value)}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {name}
              {projectName ? ` · ${projectName}` : ""}. Баланс зміниться з {formatNumber(current)}{" "}
              на {formatNumber(mode === "add" ? current + value : current - value)}.
              {comment.trim() ? ` Коментар: «${comment.trim()}».` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={adjust.isPending}>Скасувати</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                adjust.mutate();
              }}
              disabled={adjust.isPending}
            >
              {adjust.isPending ? <Loader2 className="animate-spin" /> : null}
              {mode === "add" ? "Так, нарахувати" : "Так, списати"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
