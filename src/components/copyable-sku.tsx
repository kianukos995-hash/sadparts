"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** Клик копирует артикул в буфер; текст можно выделить. */
export function CopyableSku({
  sku,
  className,
  stopRowClick = true,
}: {
  sku: string;
  className?: string;
  stopRowClick?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      data-copyable-sku=""
      title={copied ? "Скопировано" : "Копировать артикул"}
      className={cn(
        "inline max-w-full cursor-copy select-text rounded px-0.5 text-left font-mono text-xs hover:bg-muted/80",
        className,
      )}
      onClick={(event) => {
        if (stopRowClick) event.stopPropagation();
        const text = sku.trim();
        if (!text) return;
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1200);
        });
      }}
    >
      <span className={cn(copied && "text-emerald-700")}>{copied ? "Скопировано" : sku}</span>
    </button>
  );
}
