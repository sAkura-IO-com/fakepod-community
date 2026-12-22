import { NextResponse } from "next/server";

export function apiError(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function readJsonObject(
  request: Request,
): Promise<
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; response: NextResponse }
> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: apiError(400, "请求体必须是 JSON 对象"),
    };
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      response: apiError(400, "请求体必须是 JSON 对象"),
    };
  }
  return { ok: true, body: raw as Record<string, unknown> };
}
