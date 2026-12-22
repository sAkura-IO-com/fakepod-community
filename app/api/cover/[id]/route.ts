import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { project } from "@/db/schema";
import { getObjectStream } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    return new Response("Not found", { status: 404 });
  }
  const [row] = await db
    .select({ coverUrl: project.coverUrl })
    .from(project)
    .where(eq(project.id, id))
    .limit(1);
  if (!row?.coverUrl) return new Response("Not found", { status: 404 });

  try {
    const { body } = await getObjectStream(`covers/${id}.webp`);
    if (!body) return new Response("Not found", { status: 404 });
    const stream =
      (
        body as unknown as {
          transformToWebStream?: () => ReadableStream;
        }
      ).transformToWebStream?.() ?? (body as unknown as ReadableStream);

    return new Response(stream, {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
