import type { ProjectConfigResult } from "./env.server";
import { toSafeMessage } from "./errors";
import { createAdapterContext, withTimeout } from "./http.server";
import type { ProjectStatus } from "./types";
import { getVisibleProjectsConfig } from "./scope.server";

/** URL для показу в браузері: без логіна/пароля в userinfo, query і hash. */
function displayUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    u.username = "";
    u.password = "";
    u.search = "";
    u.hash = "";
    return u.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

async function checkProject(project: ProjectConfigResult): Promise<ProjectStatus> {
  const checkedAt = () => new Date().toISOString();

  if (!project.ok) {
    return {
      id: project.id,
      name: project.name,
      adapter: project.adapterId,
      url: displayUrl(project.url),
      state: "config_error",
      error: project.error,
      checkedAt: checkedAt(),
    };
  }

  const { config } = project;
  const base = {
    id: config.id,
    name: config.name,
    adapter: config.adapterId,
    url: displayUrl(config.url),
  };
  try {
    await withTimeout(config.adapter.ping(createAdapterContext(config)));
    return { ...base, state: "online", error: null, checkedAt: checkedAt() };
  } catch (error) {
    const message = toSafeMessage(error, config.secrets);
    console.warn(`[projects] ping "${config.id}" не вдався: ${message}`);
    return { ...base, state: "error", error: message, checkedAt: checkedAt() };
  }
}

/** Пінгує всі проєкти паралельно; помилка одного не впливає на інші. */
export async function getProjectStatuses(): Promise<ProjectStatus[]> {
  const projects = getVisibleProjectsConfig();
  const results = await Promise.allSettled(projects.map(checkProject));
  return results.map((result, i) => {
    if (result.status === "fulfilled") return result.value;
    const project = projects[i] as ProjectConfigResult;
    const id = project.ok ? project.config.id : project.id;
    return {
      id,
      name: project.ok ? project.config.name : project.name,
      adapter: project.ok ? project.config.adapterId : project.adapterId,
      url: null,
      state: "error",
      error: "Внутрішня помилка перевірки",
      checkedAt: new Date().toISOString(),
    };
  });
}
