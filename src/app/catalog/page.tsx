"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Раздел «Каталог» скрыт — проценка через /quote. */
export default function CatalogPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/quote");
  }, [router]);
  return (
    <p className="p-6 text-sm text-muted-foreground">Переход в проценку…</p>
  );
}
