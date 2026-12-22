import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { firmware } from "@/db/schema";
import { isFirmwareArchiveFileName } from "@/lib/firmware-archive";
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
    .select()
    .from(firmware)
    .where(eq(firmware.id, id))
    .limit(1);
  if (!row) return new Response("Not found", { status: 404 });

  const { body, contentLength } = await getObjectStream(row.storageKey);
  if (!body) return new Response("Not found", { status: 404 });

  const stream =
    (body as unknown as { transformToWebStream?: () => ReadableStream }).transformToWebStream?.() ??
    (body as unknown as ReadableStream);

  const isArchive = isFirmwareArchiveFileName(row.fileName);

  return new Response(stream, {
    headers: {
      "Content-Type": isArchive ? "application/gzip" : "application/octet-stream",
      "Content-Length": String(contentLength ?? row.fileSize),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(row.fileName)}`,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
