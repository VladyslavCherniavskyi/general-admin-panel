// Які сторінки відкриті після входу за токеном проєкту. Спільне для сервера й браузера.
// Решта (головна, проєкти, розсилка) — лише для адміністратора.

/** Сторінка, куди веде вхід за токеном проєкту. */
export const PROJECT_HOME = "/orders";

const PROJECT_PAGES = ["/orders", "/users", "/payments", "/settings"];

export function isProjectPage(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return PROJECT_PAGES.includes(path);
}
