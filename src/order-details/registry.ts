// Реєстр компонентів тіла панелі деталей.
// Ключ — `${adapter}:${product}` (конкретний продукт адаптера) або `${adapter}:*` (усі продукти).
// Порядок пошуку: `${adapter}:${product}` → `${adapter}:*` → RawDetails.
// Новий компонент: файл у src/order-details/<adapter>/<product>.tsx + один рядок тут.
import { SongDetails } from "./mock/song";
import { VideoDetails } from "./mock/video";
import { RawDetails } from "./RawDetails";
import type { OrderDetailsComponent } from "./types";

const renderers: Record<string, OrderDetailsComponent> = {
  "mock:song": SongDetails,
  "mock:video": VideoDetails,
  "mock-song:song": SongDetails,
  "mock-video:video": VideoDetails,
};

/** Компонент для замовлення та чи це власний компонент (а не фолбек RawDetails). */
export function resolveOrderDetails(
  adapter: string,
  product: string,
): { Component: OrderDetailsComponent; custom: boolean } {
  const Component = renderers[`${adapter}:${product}`] ?? renderers[`${adapter}:*`];
  return Component ? { Component, custom: true } : { Component: RawDetails, custom: false };
}
