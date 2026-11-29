import { CredentialsChangeRequiredError, requireAdmin, UnauthorizedError } from "@/server/auth";
import { type LiveTopic, subscribeLive } from "@/server/live";

export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 25_000;

/**
 * Flux SSE d'actualisation en direct (plan 16). Ne transporte aucune donnée : seulement le nom de la
 * table modifiée (`transactions` / `cards`) ; le client relit la page via `router.refresh()`.
 */
export async function GET(request: Request) {
  try {
    await requireAdmin();
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof CredentialsChangeRequiredError)
      return new Response("Non autorisé", { status: 401 });
    throw err;
  }

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const unsubscribe = await subscribeLive((topic: LiveTopic) => send(`event: change\ndata: ${topic}\n\n`));
      const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);
      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        cleanup = () => {};
        try {
          controller.close();
        } catch {
          /* déjà fermé */
        }
      };
      request.signal.addEventListener("abort", () => cleanup());
      // Reconnexion automatique du navigateur au bout de 3 s en cas de coupure.
      send("retry: 3000\nevent: ready\ndata: ok\n\n");
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
