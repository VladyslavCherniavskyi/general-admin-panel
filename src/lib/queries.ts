import {
  hashKey,
  infiniteQueryOptions,
  queryOptions,
  type EnsureQueryDataOptions,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";

import type { DateRange } from "@/core/types";
import { getBroadcasts } from "@/server-fns/broadcasts";
import { getCustomers } from "@/server-fns/customers";
import { getDashboard, getProjectDashboard } from "@/server-fns/dashboard";
import { getOrderDetail } from "@/server-fns/order-detail";
import { getOrdersMeta, listOrders } from "@/server-fns/orders";
import { getPayments } from "@/server-fns/payments";
import { getViewer } from "@/server-fns/viewer";

import { searchRange, type OrdersSearch } from "./orders-search";

/** Хто увійшов (адміністратор чи проєкт). Не змінюється до виходу — кешуємо назавжди. */
export const viewerQuery = queryOptions({
  queryKey: ["viewer"],
  queryFn: () => getViewer(),
  staleTime: Infinity,
});

/** Метрики кешуються на 60 с (див. TASK.md, розділ 4). */
const METRICS_STALE_TIME = 60_000;

export const dashboardQuery = (range: DateRange) =>
  queryOptions({
    queryKey: ["dashboard", range.from, range.to],
    queryFn: () => getDashboard({ data: range }),
    staleTime: METRICS_STALE_TIME,
  });

export const projectDashboardQuery = (projectId: string, range: DateRange) =>
  queryOptions({
    queryKey: ["dashboard", "project", projectId, range.from, range.to],
    queryFn: () => getProjectDashboard({ data: { projectId, range } }),
    staleTime: METRICS_STALE_TIME,
  });

/**
 * Дані, які loader віддає роутеру. Роутер передає їх із SSR у браузер, а кеш
 * TanStack Query — ні, тому браузер стартує з цього знімка (інакше гідратація
 * не збігається: сервер рендерить дані, а клієнт — порожню сторінку).
 */
export type QuerySnapshot<TData> = { key: string; data: TData; updatedAt: number };

export async function loadSnapshot<TData, TKey extends QueryKey>(
  queryClient: QueryClient,
  options: EnsureQueryDataOptions<TData, Error, TData, TKey>,
): Promise<QuerySnapshot<TData>> {
  const data = await queryClient.ensureQueryData(options);
  return {
    key: hashKey(options.queryKey),
    data,
    updatedAt: queryClient.getQueryState(options.queryKey)?.dataUpdatedAt ?? Date.now(),
  };
}

/** initialData для useQuery — лише якщо знімок зроблено для того самого ключа. */
export function fromSnapshot<TData>(snapshot: QuerySnapshot<TData>, queryKey: QueryKey) {
  return snapshot.key === hashKey(queryKey)
    ? { initialData: snapshot.data, initialDataUpdatedAt: snapshot.updatedAt }
    : {};
}

/** Рядків на сторінці таблиці замовлень. */
export const ORDERS_PAGE_SIZE = 10;

export const ordersMetaQuery = queryOptions({
  queryKey: ["orders", "meta"],
  queryFn: () => getOrdersMeta(),
  staleTime: Infinity,
});

/** Список замовлень кешується на 30 с (див. TASK.md, розділ 4). */
export const ordersQuery = (search: OrdersSearch) =>
  infiniteQueryOptions({
    queryKey: ["orders", "list", search],
    queryFn: ({ pageParam }) => {
      const range = searchRange(search);
      return listOrders({
        data: {
          cursor: pageParam,
          limit: ORDERS_PAGE_SIZE,
          ...(search.projects ? { projects: search.projects } : {}),
          ...(search.groups ? { statusGroups: search.groups } : {}),
          ...(search.statuses ? { statuses: search.statuses } : {}),
          ...(search.products ? { products: search.products } : {}),
          ...(search.q?.trim() ? { search: search.q.trim() } : {}),
          ...(range ? { range } : {}),
        },
      });
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: 30_000,
  });

/** Клієнти всіх проєктів; фільтрація й сортування — у браузері. */
export const customersQuery = queryOptions({
  queryKey: ["customers"],
  queryFn: () => getCustomers({ data: {} }),
  staleTime: 60_000,
});

/** Оплати всіх проєктів; фільтрація за періодом і рештою — у браузері. */
export const paymentsQuery = queryOptions({
  queryKey: ["payments"],
  queryFn: () => getPayments(),
  staleTime: 60_000,
});

export const broadcastsQuery = queryOptions({
  queryKey: ["broadcasts"],
  queryFn: () => getBroadcasts(),
});

export const orderDetailQuery = (projectId: string, orderId: string) =>
  queryOptions({
    queryKey: ["order", projectId, orderId],
    queryFn: () => getOrderDetail({ data: { projectId, orderId } }),
    staleTime: 30_000,
    retry: false,
  });
