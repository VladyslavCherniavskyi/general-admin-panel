// Менеджери адмінки — поки мок: список живе в памʼяті процесу й зникає після перезапуску.
// Увійти менеджером поки не можна: вхід і далі лише через ADMIN_LOGIN з env.
import { randomUUID } from "node:crypto";

import { getProjectsConfig } from "./env.server";
import { getVisibleProjectsConfig } from "./scope.server";
import type { Manager } from "./managers";

/** Усі проєкти з env — для прикладових менеджерів. */
const allProjectIds = () => getProjectsConfig().map((p) => (p.ok ? p.config.id : p.id));
/** Проєкти, доступні поточному запиту (вхід за токеном — лише свій). */
const visibleProjectIds = () => getVisibleProjectsConfig().map((p) => (p.ok ? p.config.id : p.id));

function seed(): Manager[] {
  const [first, second] = allProjectIds();
  if (!first) return [];
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  return [
    {
      id: randomUUID(),
      name: "Олена Коваль",
      login: "olena",
      projectId: first,
      createdAt: daysAgo(12),
    },
    {
      id: randomUUID(),
      name: "Максим Бондар",
      login: "maksym",
      projectId: second ?? first,
      createdAt: daysAgo(3),
    },
  ];
}

// globalThis — щоб список не губився при гарячому перезавантаженні модулів у dev.
const store = globalThis as unknown as { __managersByProject?: Manager[] };
const managers = (store.__managersByProject ??= seed());

export function listManagers(): Manager[] {
  const visible = visibleProjectIds();
  return managers.filter((m) => visible.includes(m.projectId)).map((m) => structuredClone(m));
}

export type AddManagerResult = { ok: true; manager: Manager } | { ok: false; error: string };

export function addManager(input: {
  name: string;
  login: string;
  projectId: string;
}): AddManagerResult {
  if (!visibleProjectIds().includes(input.projectId)) {
    return { ok: false, error: "Такого проєкту немає" };
  }
  const login = input.login.toLowerCase();
  if (managers.some((m) => m.login === login)) {
    return { ok: false, error: "Менеджер з таким логіном уже є" };
  }
  const manager: Manager = {
    id: randomUUID(),
    name: input.name,
    login,
    projectId: input.projectId,
    createdAt: new Date().toISOString(),
  };
  managers.push(manager);
  return { ok: true, manager: structuredClone(manager) };
}

export function removeManager(id: string): void {
  const visible = visibleProjectIds();
  const index = managers.findIndex((m) => m.id === id && visible.includes(m.projectId));
  if (index !== -1) managers.splice(index, 1);
}
