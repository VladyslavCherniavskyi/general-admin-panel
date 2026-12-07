import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, UserPlus } from "lucide-react";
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
import { Checkbox } from "@/components/ui/checkbox";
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
import { Skeleton } from "@/components/ui/skeleton";
import { MANAGER_SECTIONS, type Manager, type ManagerSection } from "@/core/managers";
import { cn } from "@/lib/utils";
import { addManager, getManagers, removeManager } from "@/server-fns/managers";

const managersQuery = { queryKey: ["managers"], queryFn: () => getManagers() };

const sectionLabel = new Map<string, string>(MANAGER_SECTIONS.map((s) => [s.id, s.label]));

export function ManagersSection() {
  const queryClient = useQueryClient();
  const managers = useQuery(managersQuery);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Manager | null>(null);

  const remove = useMutation({
    mutationFn: (id: string) => removeManager({ data: { id } }),
    onSuccess: (_, id) => {
      queryClient.setQueryData<Manager[]>(managersQuery.queryKey, (prev) =>
        (prev ?? []).filter((m) => m.id !== id),
      );
      setRemoving(null);
    },
  });

  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Менеджери</h3>
          <p className="text-xs text-muted-foreground">
            Хто ще має доступ до адмінки і до яких розділів
          </p>
        </div>
        <Button size="sm" onClick={() => setAdding(true)}>
          <UserPlus />
          Додати менеджера
        </Button>
      </div>

      <div className="mt-4 divide-y rounded-lg border">
        {managers.isPending ? (
          <div className="space-y-2 p-3">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-5 w-40" />
          </div>
        ) : managers.error ? (
          <p className="p-3 text-sm text-rose-600">Не вдалося завантажити менеджерів</p>
        ) : managers.data.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">Менеджерів ще немає</p>
        ) : (
          managers.data.map((m) => (
            <div key={m.id} className="flex items-center gap-3 px-3 py-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                {m.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-medium">{m.name}</span>
                  <span className="text-xs text-muted-foreground">@{m.login}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {m.sections.map((s) => (
                    <span
                      key={s}
                      className="rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
                    >
                      {sectionLabel.get(s) ?? s}
                    </span>
                  ))}
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Видалити ${m.name}`}
                onClick={() => setRemoving(m)}
              >
                <Trash2 />
              </Button>
            </div>
          ))
        )}
      </div>

      <AddManagerDialog
        open={adding}
        onOpenChange={setAdding}
        onAdded={(manager) => {
          queryClient.setQueryData<Manager[]>(managersQuery.queryKey, (prev) => [
            ...(prev ?? []),
            manager,
          ]);
          setAdding(false);
        }}
      />

      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Видалити менеджера?</AlertDialogTitle>
            <AlertDialogDescription>
              {removing?.name} більше не матиме доступу до адмінки.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Скасувати</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (removing) remove.mutate(removing.id);
              }}
              disabled={remove.isPending}
            >
              Видалити
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function AddManagerDialog({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: (manager: Manager) => void;
}) {
  const [name, setName] = useState("");
  const [login, setLogin] = useState("");
  const [sections, setSections] = useState<ManagerSection[]>(["dashboard", "orders"]);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName("");
    setLogin("");
    setSections(["dashboard", "orders"]);
    setError(null);
  };

  const add = useMutation({
    mutationFn: () => addManager({ data: { name, login, sections } }),
    onSuccess: (result) => {
      if (!result.ok) return setError(result.error);
      onAdded(result.manager);
      reset();
    },
    onError: () => setError("Перевірте імʼя та логін (3–32 символи: латиниця, цифри, . _ -)"),
  });

  const canSubmit =
    name.trim().length > 0 && /^[a-zA-Z0-9._-]{3,32}$/.test(login.trim()) && sections.length > 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) reset();
        onOpenChange(value);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Новий менеджер</DialogTitle>
          <DialogDescription>Виберіть розділи, до яких він матиме доступ</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) add.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="manager-name">Імʼя</Label>
            <Input
              id="manager-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Олена Коваль"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="manager-login">Логін</Label>
            <Input
              id="manager-login"
              value={login}
              onChange={(e) => {
                setLogin(e.target.value);
                setError(null);
              }}
              placeholder="olena"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Доступ до розділів</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {MANAGER_SECTIONS.map((s) => {
                const checked = sections.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-lg border bg-background px-3 py-2 text-sm transition-colors hover:bg-accent/40",
                      checked && "border-primary bg-accent/50 hover:bg-accent/50",
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(v) =>
                        setSections((prev) =>
                          v === true ? [...prev, s.id] : prev.filter((id) => id !== s.id),
                        )
                      }
                    />
                    {s.label}
                  </label>
                );
              })}
            </div>
          </div>
          {error ? <p className="text-sm text-rose-600">{error}</p> : null}
          <DialogFooter>
            <Button type="submit" disabled={!canSubmit || add.isPending}>
              Додати
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
