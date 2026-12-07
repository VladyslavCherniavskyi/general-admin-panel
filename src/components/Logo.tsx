import { cn } from "@/lib/utils";

/**
 * Значок shessemu hub: трикутник «play» (відео) + смужки еквалайзера (музика).
 * Малюється поточним кольором тексту (currentColor).
 */
export function LogoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
      <path
        d="M4 6.2v11.6a1 1 0 0 0 1.52.85l9.1-5.8a1 1 0 0 0 0-1.7l-9.1-5.8A1 1 0 0 0 4 6.2Z"
        fill="currentColor"
      />
      <path d="M18 9.5v5M21 7v10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Значок на чорній плитці — використовується на сторінці входу і в боковому меню. */
export function LogoMark({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center bg-gradient-to-br from-orange-300 to-rose-400 text-white",
        size === "sm"
          ? "size-8 rounded-lg shadow-sm"
          : size === "lg"
            ? "size-20 rounded-2xl shadow-xl shadow-orange-400/40"
            : "size-12 rounded-xl shadow-lg shadow-orange-400/30",
      )}
    >
      <LogoIcon className={size === "sm" ? "size-4" : size === "lg" ? "size-10" : "size-6"} />
    </div>
  );
}
