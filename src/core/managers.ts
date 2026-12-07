// Менеджери адмінки: спільні для сервера й браузера типи та список розділів для прав.

/** Розділи, до яких можна дати менеджеру доступ. */
export const MANAGER_SECTIONS = [
  { id: "dashboard", label: "Головна" },
  { id: "orders", label: "Замовлення" },
  { id: "users", label: "Користувачі" },
  { id: "payments", label: "Оплати" },
  { id: "broadcasts", label: "Розсилка" },
] as const;

export type ManagerSection = (typeof MANAGER_SECTIONS)[number]["id"];

export type Manager = {
  id: string;
  name: string;
  login: string;
  sections: ManagerSection[];
  createdAt: string;
};
