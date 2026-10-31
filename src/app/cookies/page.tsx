import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Политика cookie — SadParts",
  description:
    "Политика использования файлов cookie сервиса SadParts (Side a digital Parts) — черновик по 152-ФЗ.",
};

export default function CookiesPage() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-3xl px-4 py-10 sm:px-6">
      <p className="text-sm text-muted-foreground">
        <Link href="/login" className="underline-offset-2 hover:underline">
          ← Ко входу
        </Link>
      </p>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Политика использования cookie</h1>
      <p className="mt-2 text-sm text-amber-700">
        Черновик. Оператор: SadParts / Side a digital Parts. Финальная юрпроверка обязательна.
      </p>
      <p className="mt-1 text-sm text-muted-foreground">Редакция от 01.11.2026 · РФ, 152-ФЗ</p>

      <article className="prose-sm mt-8 space-y-6 text-[15px] leading-relaxed text-foreground">
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">1. Что такое cookie</h2>
          <p>
            Cookie — небольшие фрагменты данных, которые браузер сохраняет на устройстве
            пользователя при посещении сайта. Сходные технологии (localStorage, идентификаторы
            сессии) в настоящей Политике также именуются cookie, если иное не указано отдельно.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">2. Оператор</h2>
          <p>
            Оператор: SadParts / Side a digital Parts. Настоящая Политика дополняет{" "}
            <Link href="/privacy" className="font-medium text-amber-700 underline-offset-2 hover:underline">
              Политику конфиденциальности
            </Link>
            .
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">3. Какие cookie используем</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <span className="font-medium">Необходимые</span> — обеспечивают вход в аккаунт,
              поддержание сессии, защиту от злоупотреблений, запоминание выбора согласия на cookie
              (ключ <code className="rounded bg-muted px-1 py-0.5 text-xs">sadparts-cookie-consent</code>
              ). Без них Сервис не может корректно работать.
            </li>
            <li>
              <span className="font-medium">Функциональные</span> — запоминают предпочтения
              интерфейса (например, тему), если пользователь дал согласие «Принять все».
            </li>
            <li>
              <span className="font-medium">Аналитические</span> — помогают понимать, как
              используется Сервис (агрегированная статистика). Включаются только при согласии
              «Принять все». На момент публикации черновика отдельные сторонние аналитические
              счётчики могут отсутствовать; при подключении перечень будет обновлён.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">4. Согласие</h2>
          <p>
            При первом посещении показывается баннер с выбором: «Принять все» или «Только
            необходимые». Выбор сохраняется в localStorage браузера. До получения согласия
            используются только необходимые cookie. Отозвать или изменить выбор можно, очистив
            данные сайта в настройках браузера (после очистки баннер появится снова).
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">5. Сроки хранения</h2>
          <p>
            Сессионные cookie удаляются при закрытии браузера. Постоянные cookie и записи
            localStorage хранятся до истечения срока, удаления пользователем или отзыва согласия /
            очистки данных сайта. Конкретные сроки зависят от назначения (сессия входа, выбор
            согласия и т. д.).
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">6. Управление в браузере</h2>
          <p>
            Пользователь может ограничить или удалить cookie в настройках браузера. Отключение
            необходимых cookie может сделать вход и работу Сервиса невозможными.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">7. Персональные данные</h2>
          <p>
            Идентификаторы cookie могут относиться к персональным данным в смысле 152-ФЗ, если по
            ним можно определить пользователя. Обработка ведётся на условиях Политики
            конфиденциальности и применимого законодательства РФ.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">8. Изменения</h2>
          <p>
            Актуальная версия Политики публикуется на этой странице. Существенные изменения
            доводятся через Сервис.
          </p>
        </section>
      </article>
    </main>
  );
}
