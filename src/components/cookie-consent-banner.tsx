"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const COOKIE_CONSENT_KEY = "sadparts-cookie-consent";

export type CookieConsentValue = "all" | "necessary";

function readConsent(): CookieConsentValue | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    if (raw === "all" || raw === "necessary") return raw;
  } catch {
    /* private mode / blocked storage */
  }
  return null;
}

function writeConsent(value: CookieConsentValue) {
  try {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, value);
  } catch {
    /* ignore */
  }
}

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(readConsent() === null);
  }, []);

  function accept(value: CookieConsentValue) {
    writeConsent(value);
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Согласие на использование файлов cookie"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-center p-4 sm:p-6"
    >
      <div className="pointer-events-auto w-full max-w-xl animate-in fade-in-0 slide-in-from-bottom-4 duration-500 fill-mode-both rounded-2xl border border-zinc-200/80 bg-white/95 p-4 shadow-lg shadow-zinc-900/10 backdrop-blur-md sm:p-5">
        <p className="text-sm font-semibold text-zinc-900">Файлы cookie</p>
        <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
          Мы используем необходимые cookie для входа и работы сервиса. Аналитические и
          функциональные — только с вашего согласия. Подробнее в{" "}
          <Link href="/cookies" className="font-medium text-amber-700 underline-offset-2 hover:underline">
            политике cookie
          </Link>{" "}
          и{" "}
          <Link href="/privacy" className="font-medium text-amber-700 underline-offset-2 hover:underline">
            политике конфиденциальности
          </Link>
          .
        </p>
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="sm:min-w-40" onClick={() => accept("necessary")}>
            Только необходимые
          </Button>
          <Button
            type="button"
            className="bg-amber-500 text-zinc-950 hover:bg-amber-400 sm:min-w-40"
            onClick={() => accept("all")}
          >
            Принять все
          </Button>
        </div>
      </div>
    </div>
  );
}
