import { appendFile, mkdir, open } from "node:fs/promises";
import path from "node:path";
import { dataPath } from "@/lib/data-dir";
import type { ActivityEvent } from "@/lib/types";

const FILE = dataPath("activity.jsonl");

export async function logActivity(event: Omit<ActivityEvent, "id" | "at"> & { at?: string }) {
  const row: ActivityEvent = {
    id: crypto.randomUUID(),
    at: event.at ?? new Date().toISOString(),
    ...event,
  };
  await mkdir(path.dirname(FILE), { recursive: true });
  await appendFile(FILE, `${JSON.stringify(row)}\n`, "utf8");
  return row;
}

export async function readActivity(limit = 400) {
  try {
    const file = await open(FILE, "r");
    const stats = await file.stat();
    const size = stats.size;

    // Читаем последние 64KB, если файл большой, чтобы найти последние N строк
    const bufferSize = Math.min(size, 64 * 1024);
    const buffer = Buffer.alloc(bufferSize);
    await file.read(buffer, 0, bufferSize, size - bufferSize);
    await file.close();

    const raw = buffer.toString("utf8");
    const lines = raw
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const events: ActivityEvent[] = [];
    // Берем последние limit строк
    for (const line of lines.slice(-limit)) {
      try {
        events.push(JSON.parse(line) as ActivityEvent);
      } catch {
        // skip bad line
      }
    }
    return events.reverse();
  } catch (e) {
    console.error("Ошибка чтения логов:", e);
    return [];
  }
}
