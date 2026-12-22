import { getObjectStream } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ userId: string }> },
) {
  const { userId } = await context.params;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(userId)) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const { body } = await getObjectStream(`avatars/${userId}.webp`);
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
