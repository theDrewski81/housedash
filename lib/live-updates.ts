/**
 * In-process pub/sub for live dashboard updates.
 *
 * Mutating API routes publish a topic (e.g. "groceries") after a successful write;
 * GET /api/sse streams those topics to every connected dashboard, which then
 * invalidates the matching TanStack Query caches and refetches.
 *
 * Events carry only the topic name, never data, so clients always re-read through
 * the normal authenticated widget APIs.
 *
 * Limitation: subscribers live in this Node process. That matches the single
 * `app` container in docker-compose.yml. Running several app replicas would need
 * a shared broker (e.g. Postgres LISTEN/NOTIFY) instead.
 */

export const LIVE_UPDATE_TOPICS = ["groceries", "dinners", "projects", "budget"] as const;
export type LiveUpdateTopic = (typeof LIVE_UPDATE_TOPICS)[number];

type Listener = (topic: LiveUpdateTopic) => void;

// Stored on globalThis so every route bundle (and dev hot reloads) share one set.
const globalForLiveUpdates = globalThis as unknown as {
  liveUpdateListeners?: Set<Listener>;
};

function listeners(): Set<Listener> {
  if (!globalForLiveUpdates.liveUpdateListeners) {
    globalForLiveUpdates.liveUpdateListeners = new Set();
  }
  return globalForLiveUpdates.liveUpdateListeners;
}

export function subscribeLiveUpdates(listener: Listener): () => void {
  const set = listeners();
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

export function publishLiveUpdate(topic: LiveUpdateTopic): void {
  for (const listener of Array.from(listeners())) {
    try {
      listener(topic);
    } catch (error) {
      console.error("Live update listener failed:", error);
    }
  }
}

export function liveUpdateSubscriberCount(): number {
  return listeners().size;
}

/**
 * Wraps a route handler so a successful (2xx) response publishes `topic`.
 * Failed or thrown requests publish nothing.
 */
export function withLiveUpdate<Args extends unknown[]>(
  topic: LiveUpdateTopic,
  handler: (...args: Args) => Promise<Response>
): (...args: Args) => Promise<Response> {
  return async (...args: Args) => {
    const response = await handler(...args);
    if (response.ok) publishLiveUpdate(topic);
    return response;
  };
}

/** Formats one SSE message announcing that `topic` changed. */
export function formatLiveUpdateEvent(topic: LiveUpdateTopic): string {
  return `event: change\ndata: ${JSON.stringify({ topic })}\n\n`;
}

export function isLiveUpdateTopic(value: unknown): value is LiveUpdateTopic {
  return typeof value === "string" && (LIVE_UPDATE_TOPICS as readonly string[]).includes(value);
}
