import { NextRequest } from "next/server";

/**
 * Legacy demo stubs. Never treat as live success — always empty + explicit flag.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  return Response.json(
    {
      live: false,
      mock: true,
      slug,
      error: "mock-suppliers отключён: пустой ответ, не live API",
      items: [],
      data: { products: [] },
    },
    { status: 410 },
  );
}
