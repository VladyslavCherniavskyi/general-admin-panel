// Метрики для дашбордів. Лише сервер: адаптери викликаються з ключами з env,
// а в браузер повертаються тільки готові цифри й безпечні тексти помилок.
import type { ProjectConfigResult } from "./env.server";
import { toSafeMessage } from "./errors";
import { createAdapterContext, withTimeout } from "./http.server";
import type { DateRange, ProjectDashboard, ProjectMetricsResult } from "./types";
import { getVisibleProjectsConfig } from "./scope.server";

const RECENT_ORDERS_LIMIT = 10;

function projectInfo(project: ProjectConfigResult): ProjectMetricsResult["project"] {
  return project.ok
    ? {
        id: project.config.id,
        name: project.config.name,
        description: project.config.description,
        adapter: project.config.adapterId,
      }
    : {
        id: project.id,
        name: project.name,
        description: project.description,
        adapter: project.adapterId,
      };
}

async function loadMetrics(
  project: ProjectConfigResult,
  range: DateRange,
): Promise<ProjectMetricsResult> {
  const info = projectInfo(project);
  if (!project.ok) {
    return { project: info, state: "config_error", error: project.error, metrics: null };
  }

  const { config } = project;
  try {
    const metrics = await withTimeout(
      config.adapter.getMetrics(createAdapterContext(config), range),
    );
    return { project: info, state: "ok", error: null, metrics };
  } catch (error) {
    const message = toSafeMessage(error, config.secrets);
    console.warn(`[dashboard] метрики "${config.id}" не отримано: ${message}`);
    return { project: info, state: "error", error: message, metrics: null };
  }
}

/** Метрики всіх проєктів паралельно; недоступний проєкт повертається з текстом помилки. */
export async function getDashboard(range: DateRange): Promise<ProjectMetricsResult[]> {
  const projects = getVisibleProjectsConfig();
  const results = await Promise.allSettled(projects.map((p) => loadMetrics(p, range)));
  return results.map((result, i) =>
    result.status === "fulfilled"
      ? result.value
      : {
          project: projectInfo(projects[i] as ProjectConfigResult),
          state: "error",
          error: "Внутрішня помилка під час отримання метрик",
          metrics: null,
        },
  );
}

/** Метрики, довідники й останні замовлення одного проєкту; `null` — проєкту немає в env. */
export async function getProjectDashboard(
  projectId: string,
  range: DateRange,
): Promise<ProjectDashboard | null> {
  const project = getVisibleProjectsConfig().find((p) => (p.ok ? p.config.id : p.id) === projectId);
  if (!project) return null;

  if (!project.ok) {
    return {
      ...(await loadMetrics(project, range)),
      products: [],
      statuses: [],
      recentOrders: null,
      recentOrdersError: null,
    };
  }

  const { config } = project;
  const [metrics, recent] = await Promise.all([
    loadMetrics(project, range),
    withTimeout(
      config.adapter.listOrders(createAdapterContext(config), {
        cursor: null,
        limit: RECENT_ORDERS_LIMIT,
      }),
    ).then(
      (page) => ({ items: page.items.slice(0, RECENT_ORDERS_LIMIT), error: null }),
      (error: unknown) => {
        const message = toSafeMessage(error, config.secrets);
        console.warn(`[dashboard] останні замовлення "${config.id}" не отримано: ${message}`);
        return { items: null, error: message };
      },
    ),
  ]);

  return {
    ...metrics,
    products: config.adapter.products,
    statuses: config.adapter.statuses,
    recentOrders: recent.items,
    recentOrdersError: recent.error,
  };
}
