/**
 * Помилка, текст якої адаптер свідомо формулює для людини
 * («Невірний токен доступу», «API повернуло неочікувану відповідь»).
 */
export class AdapterError extends Error {
  readonly status: number | undefined;

  constructor(message: string, options?: { status?: number; cause?: unknown }) {
    super(message, options?.cause === undefined ? undefined : { cause: options.cause });
    this.name = "AdapterError";
    this.status = options?.status;
  }
}

function rawMessage(error: unknown): string {
  if (error instanceof AdapterError) return error.message;
  if (error instanceof Error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      return "Проєкт не відповів вчасно (таймаут)";
    }
    if (error.name === "ZodError") return "API проєкту повернуло дані в неочікуваному форматі";
    return error.message || error.name;
  }
  return typeof error === "string" ? error : "Невідома помилка";
}

/**
 * Текст помилки, безпечний для браузера й логів: якщо в ньому випадково опинились
 * значення секретів (токен, пароль), вони замінюються на ***.
 */
export function toSafeMessage(error: unknown, secrets: readonly string[] = []): string {
  let message = rawMessage(error);
  for (const secret of secrets) {
    if (secret.length >= 4) message = message.split(secret).join("***");
  }
  return message.slice(0, 500);
}
