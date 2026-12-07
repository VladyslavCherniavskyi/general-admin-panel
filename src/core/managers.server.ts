// Менеджери адмінки — поки мок: список живе в памʼяті процесу й зникає після перезапуску.
// Увійти менеджером поки не можна: вхід і далі лише через ADMIN_LOGIN з env.
import { randomUUID } from "node:crypto";

import type { Manager, ManagerSection } from "./managers";

// globalThis — щоб список не губився при гарячому перезавантаженні модулів у dev.
const store = globalThis as unknown as { __managers?: Manager[] };
const managers = (store.__managers ??= [
  {
    id: randomUUID(),
    name: "Олена Коваль",
    login: "olena",
    sections: ["dashboard", "orders", "users"],
    createdAt: new Date(Date.now() - 12 * 86_400_000).toISOString(),
  },
  {
    id: randomUUID(),
    name: "Максим Бондар",
    login: "maksym",
    sections: ["orders", "payments"],
    createdAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
  },
]);

export function listManagers(): Manager[] {
  return managers.map((m) => structuredClone(m));
}

export type AddManagerResult = { ok: true; manager: Manager } | { ok: false; error: string };

export function addManager(input: {
  name: string;
  login: string;
  sections: ManagerSection[];
}): AddManagerResult {
  const login = input.login.toLowerCase();
  if (managers.some((m) => m.login === login)) {
    return { ok: false, error: "Менеджер з таким логіном уже є" };
  }
  const manager: Manager = {
    id: randomUUID(),
    name: input.name,
    login,
    sections: [...new Set(input.sections)],
    createdAt: new Date().toISOString(),
  };
  managers.push(manager);
  return { ok: true, manager: structuredClone(manager) };
}

export function removeManager(id: string): void {
  const index = managers.findIndex((m) => m.id === id);
  if (index !== -1) managers.splice(index, 1);
}
