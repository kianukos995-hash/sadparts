import { mkdir, appendFile } from "node:fs/promises";
import path from "node:path";
import { dataPath } from "@/lib/data-dir";
import { maskKey } from "@/lib/format";

const CAPTURE_DIR = dataPath("supplier-captures");
const MAX_LOG_CHARS = 200_000;

/** Mask known secrets and common KEY1/KEY2 / Bearer patterns for safe debug logs. */
export function maskSecrets(text: string, secrets: Array<string | undefined | null> = []) {
  let out = text;
  for (const secret of secrets) {
    const value = secret?.trim();
    if (!value || value.length < 4) continue;
    out = out.split(value).join(maskKey(value));
  }
  out = out.replace(
    /(<(?:[\w.-]+:)?KEY\s*[12]\s*>)([^<]*)(<\/(?:[\w.-]+:)?KEY\s*[12]\s*>)/gi,
    (_m, open: string, value: string, close: string) => `${open}${maskKey(value)}${close}`,
  );
  out = out.replace(/(Bearer\s+)(\S+)/gi, (_m, prefix: string, token: string) => `${prefix}${maskKey(token)}`);
  out = out.replace(
    /(["']?(?:api[_-]?key|apikey|token|password|pass|login|userlogin|userpsw|KEY1|KEY2|AuthCode)["']?\s*[:=]\s*["']?)([^"',\s}<>]+)/gi,
    (_m, prefix: string, value: string) => `${prefix}${maskKey(value)}`,
  );
  out = out.replace(/([?&](?:login|pass|userlogin|userpsw|key|apikey)=)([^&]+)/gi, (_m, prefix: string, value: string) => {
    try {
      return `${prefix}${maskKey(decodeURIComponent(value))}`;
    } catch {
      return `${prefix}${maskKey(value)}`;
    }
  });
  return out;
}

export type CaptureKind = "json" | "soap-xml" | "text";

export async function captureSupplierResponse(input: {
  supplierId?: string;
  label: string;
  kind: CaptureKind;
  body: string;
  secrets?: Array<string | undefined | null>;
  meta?: Record<string, unknown>;
}) {
  const masked = maskSecrets(input.body, input.secrets ?? []);
  const clipped = masked.length > MAX_LOG_CHARS ? `${masked.slice(0, MAX_LOG_CHARS)}\n…[truncated]` : masked;
  const stamp = new Date().toISOString();
  const header = `[${stamp}] ${input.label}${input.supplierId ? ` · ${input.supplierId}` : ""}`;
  console.info(header);
  if (input.meta) console.info(JSON.stringify(input.meta));
  console.info(clipped);

  try {
    await mkdir(CAPTURE_DIR, { recursive: true });
    const safeId = (input.supplierId || "anon").replace(/[^\w.-]+/g, "_").slice(0, 64);
    const file = path.join(CAPTURE_DIR, `${safeId}.log`);
    const block = [
      header,
      input.meta ? JSON.stringify(input.meta) : "",
      `kind=${input.kind}`,
      clipped,
      "----",
      "",
    ]
      .filter((line, index, arr) => line !== "" || (index > 0 && arr[index - 1] !== ""))
      .join("\n");
    await appendFile(file, block, "utf8");
  } catch {
    // logging must never break live fetch
  }

  return clipped;
}

export function classifyFetchError(error: unknown): {
  code: "offline" | "timeout" | "auth" | "http" | "parse" | "demo" | "mock" | "other";
  message: string;
  status?: number;
} {
  const message = error instanceof Error ? error.message : String(error);
  const name = error instanceof Error ? error.name : "";
  if (name === "AbortError" || /время ожидания|timeout|aborted/i.test(message)) {
    return { code: "timeout", message: "Timeout: сервер не ответил вовремя" };
  }
  if (/демо-ключ|demo-ключ|демо-коннектор|отключены/i.test(message)) {
    return { code: "demo", message };
  }
  if (/mock-suppliers|mock-эндпоинт|не live/i.test(message)) {
    return { code: "mock", message };
  }
  const http = message.match(/ответил\s+(\d{3})/i) || message.match(/\bHTTP\s+([45]\d{2})\b/i) || message.match(/\b([45]\d{2})\b/);
  if (http) {
    const status = Number(http[1]);
    if (status === 401 || status === 403) {
      // Не затирать уже понятное сообщение адаптера (ABCP/IP и т.п.)
      if (
        /ABCP|IP address|IP не|бел(ый|ом)|whitelist|permission|менеджер|аутентификац|логин|errorCode/i.test(
          message,
        )
      ) {
        return { code: "auth", status, message };
      }
      return {
        code: "auth",
        status,
        message: `Auth HTTP ${status}: ключ/права отклонены. Если ABCP — чаще нужен белый список IP у менеджера.`,
      };
    }
    if (/^HTTP\s+\d{3}/i.test(message) || /^ABCP HTTP\s+\d{3}/i.test(message)) {
      return { code: "http", status, message };
    }
    return { code: "http", status, message: `HTTP ${status}: ${message}` };
  }
  if (
    /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ENETUNREACH|fetch failed|getaddrinfo|network|сети|частным сетям|недоступен/i.test(
      message,
    )
  ) {
    return { code: "offline", message: `Offline / сеть: ${message}` };
  }
  if (/JSON|не является|нет массива|парс/i.test(message)) {
    return { code: "parse", message };
  }
  return { code: "other", message };
}
