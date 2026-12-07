// Значення ?order= для панелі деталей: `<projectId>:<orderId>` (id проєкту без «:»).

export function orderKey(projectId: string, orderId: string) {
  return `${projectId}:${orderId}`;
}

export function parseOrderKey(key: string | undefined) {
  if (!key) return null;
  const i = key.indexOf(":");
  if (i <= 0 || i === key.length - 1) return null;
  return { projectId: key.slice(0, i), orderId: key.slice(i + 1) };
}
