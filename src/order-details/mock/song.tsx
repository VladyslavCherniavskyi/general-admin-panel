// Деталі пісні в мок-проєктах: жанр і настрій з raw.song.
import { z } from "zod";

import type { OrderDetailView } from "@/core/types";

import { Fields } from "../Fields";
import { RawDetails } from "../RawDetails";

const GENRES: Record<string, string> = { pop: "Поп", rock: "Рок", jazz: "Джаз" };

const schema = z.object({
  song: z.object({ genre: z.string(), mood: z.string().optional() }),
});

export function SongDetails({ order }: { order: OrderDetailView }) {
  const parsed = schema.safeParse(order.raw);
  // Формат несподіваний — показуємо все як є.
  if (!parsed.success) return <RawDetails order={order} />;
  const { song } = parsed.data;
  return (
    <Fields
      items={[
        ["Жанр", GENRES[song.genre] ?? song.genre],
        ["Настрій", song.mood],
      ]}
    />
  );
}
