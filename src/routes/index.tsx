import { createFileRoute } from "@tanstack/react-router";

import { AdminLayout } from "@/components/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/")({
  component: Dashboard,
});

const STATS = [
  { label: "Замовлення сьогодні", value: "—" },
  { label: "Виручка", value: "—" },
  { label: "Нові користувачі", value: "—" },
];

function Dashboard() {
  return (
    <AdminLayout title="Дашборд">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {STATS.map((s) => (
          <Card key={s.label}>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {s.label}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-semibold">{s.value}</CardContent>
          </Card>
        ))}
      </div>
    </AdminLayout>
  );
}
