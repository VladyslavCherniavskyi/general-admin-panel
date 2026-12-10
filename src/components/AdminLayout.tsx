import { Link, useRouterState } from "@tanstack/react-router";
import {
  ChevronDown,
  CreditCard,
  House,
  LogOut,
  Megaphone,
  Settings,
  ShoppingCart,
  Users,
} from "lucide-react";
import { useEffect, type ReactNode } from "react";

import { LogoMark } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { PRODUCT_TYPES } from "@/lib/nav";
import { isProjectPage } from "@/lib/access";
import { applyTheme, getStoredTheme } from "@/lib/theme";
import { useViewer } from "@/lib/viewer";

const NAV = [
  { to: "/", label: "Головна", icon: House },
  { to: "/orders", label: "Замовлення", icon: ShoppingCart },
  { to: "/users", label: "Користувачі", icon: Users },
  { to: "/payments", label: "Оплати", icon: CreditCard },
  { to: "/broadcasts", label: "Розсилка", icon: Megaphone },
  { to: "/settings", label: "Налаштування", icon: Settings },
] as const;

/** Сторінка проєкту (/projects/:id) теж належить до «Головної», а не до списку проєктів. */
function isActive(to: string, pathname: string) {
  if (to === "/") return pathname === "/" || /^\/projects\/[^/]+/.test(pathname);
  return pathname === to || pathname === `${to}/`;
}

export function AdminLayout({ title, children }: { title: string; children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => applyTheme(getStoredTheme()), []);
  const viewer = useViewer();
  // Після входу за токеном проєкту — лише сторінки проєкту.
  const nav = viewer?.role === "project" ? NAV.filter((item) => isProjectPage(item.to)) : NAV;
  // Активний підпункт «Пісня» / «Відео» — коли у фільтрі вибрано рівно цей продукт.
  const productFilter = useRouterState({
    select: (s) => {
      const products = (s.location.search as { products?: unknown }).products;
      return Array.isArray(products) && products.length === 1 ? String(products[0]) : null;
    },
  });

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="flex-row items-center gap-2.5 px-4 py-3">
          <LogoMark size="sm" />
          {/* Після входу за токеном — назва проєкту, щоб було видно, чий це кабінет. */}
          {viewer?.role === "project" ? (
            <span
              className="line-clamp-2 text-sm font-semibold break-words"
              title={viewer.projectName}
            >
              {viewer.projectName}
            </span>
          ) : null}
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {nav.map((item) => (
                  <SidebarMenuItem key={item.label} className="group/nav">
                    {item.to === "/orders" ? (
                      <>
                        <SidebarMenuButton asChild isActive={isActive(item.to, pathname)}>
                          <Link to="/orders">
                            <item.icon />
                            <span>{item.label}</span>
                            {/* Стрілка-підказка, що є підпункти; повертається при розгортанні. */}
                            <ChevronDown className="ml-auto opacity-60 transition-transform duration-200 group-focus-within/nav:rotate-180 group-hover/nav:rotate-180 [@media(hover:none)]:rotate-180" />
                          </Link>
                        </SidebarMenuButton>
                        {/* Підпункти виїжджають лише при наведенні на «Замовлення»
                            (або фокусі з клавіатури); на тач-екранах видно завжди. */}
                        <div className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-200 ease-out group-focus-within/nav:grid-rows-[1fr] group-hover/nav:grid-rows-[1fr] [@media(hover:none)]:grid-rows-[1fr]">
                          <div className="min-h-0 overflow-hidden">
                            <SidebarMenuSub>
                              {PRODUCT_TYPES.map((type) => (
                                <SidebarMenuSubItem key={type.id}>
                                  <SidebarMenuSubButton
                                    asChild
                                    isActive={pathname === "/orders" && productFilter === type.id}
                                  >
                                    <Link to="/orders" search={{ products: [type.id] }}>
                                      {type.label}
                                    </Link>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              ))}
                            </SidebarMenuSub>
                          </div>
                        </div>
                      </>
                    ) : (
                      <SidebarMenuButton asChild isActive={isActive(item.to, pathname)}>
                        <Link to={item.to}>
                          <item.icon />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          {/* Звичайна POST-форма: сервер видаляє httpOnly cookie і редіректить на /login. */}
          <form method="post" action="/logout">
            <Button type="submit" variant="ghost" className="w-full justify-start">
              <LogOut />
              Вийти
            </Button>
          </form>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="flex h-14 items-center gap-2 border-b px-4">
          <SidebarTrigger />
          <h1 className="min-w-0 truncate text-base font-semibold" title={title}>
            {title}
          </h1>
        </header>
        <main className="p-4 md:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
