// Деталі відео в мок-проєктах: привід і тривалість з raw.video.
import { z } from "zod";

import type { OrderDetailView } from "@/core/types";

import { Fields } from "../Fields";
import { RawDetails } from "../RawDetails";

const schema = z.object({
  video: z.object({ occasion: z.string(), duration_sec: z.number().optional() }),
});

function duration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m ? `${m} хв${s ? ` ${s} с` : ""}` : `${s} с`;
}

export function VideoDetails({ order }: { order: OrderDetailView }) {
  const parsed = schema.safeParse(order.raw);
  if (!parsed.success) return <RawDetails order={order} />;
  const { video } = parsed.data;
  return (
    <Fields
      items={[
        ["Привід", video.occasion.charAt(0).toUpperCase() + video.occasion.slice(1)],
        ["Тривалість", video.duration_sec === undefined ? null : duration(video.duration_sec)],
      ]}
    />
  );
}
