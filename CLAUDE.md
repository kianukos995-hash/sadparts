# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Рабочая директория и перенос
Проект перенесён на диск **`E:\Projektmoney`**. Все команды запуска, сборки и разработки выполняются там.

## Команды разработки
```bash
# Установка зависимостей
npm install

# Запуск dev-сервера с прокси (порты 888 и 43218)
npm run dev

# Запуск десктопного приложения (Edge/Chrome в режиме --app)
npm run desktop

# Сборка и запуск продакшена
npm run build
npm start

# Проверка линтером
npm run lint

# Тесты импорта и бизнес-логики
npm run test:import
```

## Архитектура и стек
- **Frontend / Fullstack**: Next.js 16.3.5 (App Router, React 19, TypeScript strict mode).
- **Стилизация**: Tailwind CSS 4, компоненты shadcn/ui.
- **Хранилище**:
  - Гибридное файловое хранилище в `data/` (`store.json`, `settings.json`, каталоги поставщиков `.jsonl`).
  - База данных: схема подготовлена в `prisma/schema.prisma` (SQLite `file:./dev.db`), переход на Prisma ORM в процессе.
- **Синхронизация**: `BroadcastChannel` между вкладками браузера + polling по сети (`use-avtoprice.tsx`).
- **Логирование**: `src/lib/activity.ts` — запись в `data/activity.jsonl`, оптимизированное чтение последних 64 КБ с конца файла.
- **Контроль задач**: `src/lib/task-control.ts` — управление фоновыми процессами и отмена задач.

## Статус задач
- [x] Перенос проекта на диск `E:\Projektmoney`.
- [x] Удалены артефакты сторонних агентов (`.cursor`, `.devin`, `.agents`).
- [x] Настроен `.gitignore` (защита `.env`, данных и кэшей).
- [x] Добавлено логирование действий администратора в `settings`.
- [x] Добавлена логика разрешения позиций в ленте перепроценки при добавлении в корзину.
- [ ] Стабилизировать команду создания таблиц Prisma (зафиксировать стабильную версию или выполнить `npx prisma db push`).
- [ ] Оптимизировать опрос (polling) версий между телефоном и ПК для real-time обновлений.
