import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, UserPlus } from "lucide-react";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import type { Manager } from "@/core/managers";
import { ordersMetaQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { addManager, getManagers, removeManager } from "@/server-fns/managers";

const managersQuery = { queryKey: ["managers"], queryFn: () => getManagers() };

type ProjectOption = { id: string; name: string };

export function ManagersSection() {
  const queryClient = useQueryClient();
  const managers = useQuery(managersQuery);
  const meta = useQuery(ordersMetaQuery);
  const projects: ProjectOption[] = (meta.data ?? []).map((p) => ({ id: p.id, name: p.name }));

  // null — вікно закрите; інакше — проєкт, вибраний у вікні за замовчуванням.
  const [adding, setAdding] = useState<string | null>(null);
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

  const loading = managers.isPending || meta.isPending;

  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="text-sm font-semibold">Менеджери</h3>
        <Button
          size="sm"
          onClick={() => setAdding(projects[0]?.id ?? "")}
          disabled={!projects.length}
        >
          <UserPlus />
          Додати менеджера
        </Button>
      </div>

      <div className="mt-4 space-y-4">
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : managers.error || meta.error ? (
          <p className="text-sm text-rose-600">Не вдалося завантажити менеджерів</p>
        ) : (
          projects.map((project) => {
            const list = managers.data.filter((m) => m.projectId === project.id);
            return (
              <div key={project.id}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">
                    {project.name}
                    <span className="ml-1.5 text-muted-foreground tabular-nums">{list.length}</span>
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-muted-foreground"
                    onClick={() => setAdding(project.id)}
                    aria-label={`Додати менеджера в ${project.name}`}
                  >
                    <Plus />
                    Додати
                  </Button>
                </div>
                <div className="divide-y rounded-lg border">
                  {list.length === 0 ? (
                    <p className="p-3 text-sm text-muted-foreground">Менеджерів ще немає</p>
                  ) : (
                    list.map((m) => (
                      <div key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                          {m.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
                          <span className="truncate text-sm font-medium">{m.name}</span>
                          <span className="text-xs text-muted-foreground">@{m.login}</span>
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
              </div>
            );
          })
        )}
      </div>

      <AddManagerDialog
        key={adding ?? "closed"}
        projectId={adding}
        projects={projects}
        onClose={() => setAdding(null)}
        onAdded={(manager) => {
          queryClient.setQueryData<Manager[]>(managersQuery.queryKey, (prev) => [
            ...(prev ?? []),
            manager,
          ]);
          setAdding(null);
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
  projectId: initialProject,
  projects,
  onClose,
  onAdded,
}: {
  /** null — вікно закрите. */
  projectId: string | null;
  projects: ProjectOption[];
  onClose: () => void;
  onAdded: (manager: Manager) => void;
}) {
  const [name, setName] = useState("");
  const [login, setLogin] = useState("");
  const [projectId, setProjectId] = useState(initialProject ?? "");
  const [error, setError] = useState<string | null>(null);

  const add = useMutation({
    mutationFn: () => addManager({ data: { name, login, projectId } }),
    onSuccess: (result) => {
      if (!result.ok) return setError(result.error);
      onAdded(result.manager);
    },
    onError: () => setError("Перевірте імʼя та логін (3–32 символи: латиниця, цифри, . _ -)"),
  });

  const canSubmit =
    name.trim().length > 0 && /^[a-zA-Z0-9._-]{3,32}$/.test(login.trim()) && projectId !== "";

  return (
    <Dialog open={initialProject !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Новий менеджер</DialogTitle>
          <DialogDescription>Виберіть проєкт, з яким він працюватиме</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) add.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label>Проєкт</Label>
            <div className="flex flex-wrap gap-2">
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setProjectId(p.id)}
                  className={cn(
                    "rounded-lg border bg-background px-3 py-1.5 text-sm transition-colors hover:bg-accent/40",
                    projectId === p.id &&
                      "border-primary bg-accent/50 font-medium hover:bg-accent/50",
                  )}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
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
