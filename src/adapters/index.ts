// Реєстр адаптерів: значення PROJECT_<ID>_ADAPTER → адаптер.
// Щоб підключити новий тип проєкту, додайте папку src/adapters/<adapter>/ і рядок сюди.
import type { AnyProjectAdapter } from "@/core/adapter";

import { mockAdapter, mockSongAdapter, mockVideoAdapter } from "./mock";

export const adapters: Record<string, AnyProjectAdapter> = {
  mock: mockAdapter,
  "mock-video": mockVideoAdapter,
  "mock-song": mockSongAdapter,
};
