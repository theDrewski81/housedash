import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  formatLiveUpdateEvent,
  subscribeLiveUpdates,
} from "@/lib/live-updates";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Heartbeat comment interval. Keeps idle connections open through proxies such as
 * Cloudflare Tunnel, which drops connections that send nothing for ~100 seconds.
 */
const HEARTBEAT_MS = 25_000;

/** Client reconnect delay after a dropped connection (EventSource `retry:`). */
const RETRY_MS = 5_000;

/**
 * Server-Sent Events stream of "something changed" notices for household data.
 * See lib/live-updates.ts and lib/hooks/useLiveUpdates.ts.
 */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // Stream already closed by the runtime; tear down.
          cleanup?.();
        }
      };

      const unsubscribe = subscribeLiveUpdates((topic) => {
        send(formatLiveUpdateEvent(topic));
      });
      const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        request.signal.removeEventListener("abort", onAbort);
        try {
          controller.close();
        } catch {
          // already closed
        }
      };
      const onAbort = () => cleanup?.();
      request.signal.addEventListener("abort", onAbort);

      send(`retry: ${RETRY_MS}\nevent: ready\ndata: {}\n\n`);
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      Connection: "keep-alive",
      // Stop Next's gzip and reverse proxies from buffering the stream.
      "Content-Encoding": "none",
      "X-Accel-Buffering": "no",
    },
  });
}
