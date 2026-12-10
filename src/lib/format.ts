// Форматування чисел, грошей і дат для UI (українська локаль).
// Час показується за Києвом явно: сервер (SSR, у Docker — UTC) і браузер мають
// відрендерити однаковий текст, інакше гідратація не збігається.

export const TIME_ZONE = "Europe/Kyiv";

const numberFormat = new Intl.NumberFormat("uk-UA");

export function formatNumber(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : numberFormat.format(value);
}

const moneyFormats = new Map<string, Intl.NumberFormat>();

function moneyFormat(currency: string) {
  let format = moneyFormats.get(currency);
  if (!format) {
    try {
      format = new Intl.NumberFormat("uk-UA", {
        style: "currency",
        currency,
        minimumFractionDigits: 0,
      });
    } catch {
      format = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 });
    }
    moneyFormats.set(currency, format);
  }
  return format;
}

/** Скільки знаків після коми має валюта (UAH, USD — 2, JPY — 0). */
function minorDigits(currency: string): number {
  try {
    return (
      new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
        .maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

/** Сума в мінімальних одиницях (копійках) → «1 299 ₴». */
export function formatMoney(minor: number | null | undefined, currency: string | null): string {
  if (minor === null || minor === undefined) return "—";
  if (!currency) return numberFormat.format(minor / 100);
  return moneyFormat(currency).format(minor / 10 ** minorDigits(currency));
}

const dayFormat = new Intl.DateTimeFormat("uk-UA", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** "2026-12-03" → «3 груд.» */
export function formatDay(day: string): string {
  return dayFormat.format(new Date(`${day}T00:00:00.000Z`));
}

const dateTimeFormat = new Intl.DateTimeFormat("uk-UA", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TIME_ZONE,
});

export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}

export function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString("uk-UA", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  });
}

/** «1 генерація», «3 генерації», «15 генерацій». */
export function formatGenerations(value: number): string {
  const n = Math.abs(value) % 100;
  const last = n % 10;
  const word =
    n >= 11 && n <= 14
      ? "генерацій"
      : last === 1
        ? "генерація"
        : last >= 2 && last <= 4
          ? "генерації"
          : "генерацій";
  return `${formatNumber(value)} ${word}`;
}
