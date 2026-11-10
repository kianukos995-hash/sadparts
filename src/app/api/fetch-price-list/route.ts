import { NextRequest } from "next/server";
import { fetchFeed } from "@/lib/safe-fetch";
import { detectFeedKind, feedToTable } from "@/lib/parse-feed";
import { captureSupplierResponse, classifyFetchError } from "@/lib/supplier-debug-log";

export async function POST(request: NextRequest) {
  let body: {
    url?: string;
    apiKey?: string;
    apiKey2?: string;
    authMode?: "bearer" | "header" | "query";
    authHeaderName?: string;
    authQueryParam?: string;
    itemsPath?: string;
    jsonOnly?: boolean;
    supplierId?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Ожидался JSON" }, { status: 400 });
  }
  if (!body.url?.trim()) {
    return Response.json({ error: "Укажите URL прайса" }, { status: 400 });
  }
  if (/\/api\/mock-suppliers\b/i.test(body.url)) {
    return Response.json(
      { error: "Это mock-эндпоинт, не live API поставщика", code: "mock" },
      { status: 422 },
    );
  }
  try {
    const feed = await fetchFeed({
      url: body.url,
      apiKey: body.apiKey,
      apiKey2: body.apiKey2,
      authMode: body.authMode,
      authHeaderName: body.authHeaderName,
      authQueryParam: body.authQueryParam,
      origin: request.nextUrl,
    });
    await captureSupplierResponse({
      supplierId: body.supplierId,
      label: "fetch-price-list response",
      kind: detectFeedKind(feed.contentType, feed.body, feed.url) === "json" ? "json" : "text",
      body: feed.body,
      secrets: [body.apiKey, body.apiKey2],
      meta: { url: feed.url, contentType: feed.contentType },
    });
    const kind = detectFeedKind(feed.contentType, feed.body, feed.url);
    if (body.jsonOnly) {
      if (kind !== "json") {
        return Response.json(
          { error: "Ответ поставщика не является JSON", code: "parse" },
          { status: 502 },
        );
      }
      try {
        return Response.json({ payload: JSON.parse(feed.body) as unknown, url: feed.url });
      } catch {
        return Response.json(
          { error: "Ответ поставщика не является JSON", code: "parse" },
          { status: 502 },
        );
      }
    }
    const table = feedToTable(kind, feed.body, body.itemsPath);
    if (table.total === 0) {
      return Response.json({ error: "В источнике нет позиций", code: "parse" }, { status: 422 });
    }
    return Response.json({ kind, table, url: feed.url });
  } catch (error) {
    const classified = classifyFetchError(error);
    const status =
      classified.code === "auth"
        ? 401
        : classified.code === "timeout"
          ? 504
          : classified.code === "offline"
            ? 503
            : 502;
    return Response.json(
      { error: classified.message, code: classified.code, status: classified.status },
      { status },
    );
  }
}
