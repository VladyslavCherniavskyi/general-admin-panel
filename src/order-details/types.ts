import type { ComponentType } from "react";

import type { OrderDetailView } from "@/core/types";

/** Компонент тіла панелі деталей для конкретного продукту / адаптера. */
export type OrderDetailsComponent = ComponentType<{ order: OrderDetailView }>;
