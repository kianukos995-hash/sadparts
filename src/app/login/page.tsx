"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/use-auth";
import { homeHref } from "@/lib/scope";
import type { UserRole } from "@/lib/types";

export default function LoginPage() {
  const { login, loginByKey, guest, user } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accessKey, setAccessKey] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) router.replace(homeHref(user.role));
  }, [router, user]);

  function goHome(role: UserRole) {
    router.replace(homeHref(role));
  }

  return (
    <div className="relative isolate min-h-dvh overflow-hidden text-zinc-100">
      {/* Full-bleed atmospheric plane: steel slate + amber, not purple/cream */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-20 bg-[radial-gradient(120%_80%_at_12%_8%,#f59e0b33_0%,transparent_42%),radial-gradient(90%_70%_at_88%_12%,#38bdf833_0%,transparent_48%),linear-gradient(165deg,#0c1220_0%,#152033_42%,#1a2740_72%,#0f172a_100%)]"
      />
      <div
        aria-hidden
        className="login-grid pointer-events-none absolute inset-0 -z-10 opacity-[0.35]"
      />
      <div
        aria-hidden
        className="login-drift pointer-events-none absolute -left-24 top-1/4 -z-10 size-[28rem] rounded-full bg-sky-400/10 blur-3xl"
      />
      <div
        aria-hidden
        className="login-drift-slow pointer-events-none absolute -right-16 bottom-0 -z-10 size-[22rem] rounded-full bg-amber-400/15 blur-3xl"
      />

      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-8 px-4 py-10 sm:px-6">
        <header className="animate-in fade-in-0 slide-in-from-top-3 duration-700 fill-mode-both text-center">
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-amber-500 text-xl font-bold tracking-tight text-zinc-950 shadow-lg shadow-amber-500/25">
            SP
          </div>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-white sm:text-5xl">
            SadParts
          </h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-slate-300/90">
            Рабочее место для поиска и заказа автозапчастей: артикул, OEM, аналоги и заказы.
          </p>
        </header>

        <Card className="animate-in fade-in-0 slide-in-from-bottom-4 duration-700 delay-150 fill-mode-both border-white/10 bg-white/95 text-zinc-900 shadow-2xl shadow-black/30 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Вход</CardTitle>
            <CardDescription>
              Почта и пароль, именной ключ или анонимный гость по устройству.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="email">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="email">Почта</TabsTrigger>
                <TabsTrigger value="key">Ключ</TabsTrigger>
                <TabsTrigger value="guest">Гость</TabsTrigger>
              </TabsList>
              <TabsContent value="email" className="mt-4 grid gap-3">
                <label className="grid gap-1.5">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
                <label className="grid gap-1.5">
                  <Label>Пароль</Label>
                  <Input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </label>
                <Button
                  className="bg-amber-500 text-zinc-950 hover:bg-amber-400"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    login(email, password)
                      .then((next) => {
                        toast.success("Вход выполнен");
                        goHome(next.role);
                      })
                      .catch((error: unknown) =>
                        toast.error(error instanceof Error ? error.message : "Ошибка"),
                      )
                      .finally(() => setBusy(false));
                  }}
                >
                  Войти
                </Button>
              </TabsContent>
              <TabsContent value="key" className="mt-4 grid gap-3">
                <p className="text-sm text-muted-foreground">
                  Тот же код, который выдал администратор, организация или менеджер. Сессия будет
                  ранга ключа: клиент, именной гость, менеджер или организация.
                </p>
                <label className="grid gap-1.5">
                  <Label>Ключ доступа</Label>
                  <Input
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="ключ доступа"
                    value={accessKey}
                    onChange={(event) => setAccessKey(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" || busy) return;
                      event.currentTarget.blur();
                      document.getElementById("login-by-key")?.click();
                    }}
                  />
                </label>
                <Button
                  id="login-by-key"
                  className="bg-amber-500 text-zinc-950 hover:bg-amber-400"
                  disabled={busy || accessKey.trim().length < 6}
                  onClick={() => {
                    setBusy(true);
                    loginByKey(accessKey)
                      .then((next) => {
                        toast.success("Вход по ключу выполнен");
                        goHome(next.role);
                      })
                      .catch((error: unknown) =>
                        toast.error(error instanceof Error ? error.message : "Ключ не подходит"),
                      )
                      .finally(() => setBusy(false));
                  }}
                >
                  Войти по ключу
                </Button>
                <p className="text-xs text-muted-foreground">
                  Неверный, отозванный или ещё не выданный ключ — одна и та же ошибка. Список ключей
                  не показываем.
                </p>
              </TabsContent>
              <TabsContent value="guest" className="mt-4 grid gap-3">
                <p className="text-sm text-muted-foreground">
                  Аноним по этому устройству и сети: корзина своя, скидки нет, наценка рыночная.
                  Это не именной гость по ключу — ключ и кнопка гостя не смешиваются.
                </p>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    guest()
                      .then(() => {
                        toast.success("Гостевой вход");
                        router.replace(homeHref("guest"));
                      })
                      .catch((error: unknown) =>
                        toast.error(error instanceof Error ? error.message : "Ошибка"),
                      )
                      .finally(() => setBusy(false));
                  }}
                >
                  Войти как гость
                </Button>
              </TabsContent>
            </Tabs>
            <p className="mt-4 text-sm text-muted-foreground">
              Нет ключа?{" "}
              <Link href="/register" className="font-medium text-amber-700 underline-offset-2 hover:underline">
                Регистрация клиента
              </Link>
            </p>
            <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <Link href="/privacy" className="underline-offset-2 hover:underline">
                Политика конфиденциальности
              </Link>
              <span aria-hidden className="text-zinc-300">
                ·
              </span>
              <Link href="/cookies" className="underline-offset-2 hover:underline">
                Политика cookie
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>

    </div>
  );
}
