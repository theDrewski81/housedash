"use client";

import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  LIVE_UPDATE_TOPICS,
  isLiveUpdateTopic,
  type LiveUpdateTopic,
} from "@/lib/live-updates";

/** Wait before reopening a stream the browser gave up on (e.g. 401 or server down). */
const MIN_RECONNECT_MS = 10_000;
const MAX_RECONNECT_MS = 5 * 60_000;

/**
 * Invalidates every query whose first key segment starts with the topic, so
 * "dinners" covers ["dinners", date], ["dinners-rotation"] and ["dinners-recent", date].
 */
export function invalidateTopic(queryClient: QueryClient, topic: LiveUpdateTopic) {
  return queryClient.invalidateQueries({
    predicate: (query) => {
      const head = query.queryKey[0];
      return typeof head === "string" && head.startsWith(topic);
    },
  });
}

/**
 * Subscribes to /api/sse and refetches widget data when another device changes it.
 * After a reconnect, refetches everything, since events sent while offline are lost.
 */
export function useLiveUpdates() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") return;

    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let reconnectDelay = MIN_RECONNECT_MS;
    let hasConnected = false;
    let disposed = false;

    const refetchAll = () => {
      for (const topic of LIVE_UPDATE_TOPICS) void invalidateTopic(queryClient, topic);
    };

    const connect = () => {
      if (disposed) return;
      source = new EventSource("/api/sse");

      source.addEventListener("ready", () => {
        reconnectDelay = MIN_RECONNECT_MS;
        if (hasConnected) refetchAll();
        hasConnected = true;
      });

      source.addEventListener("change", (event) => {
        try {
          const { topic } = JSON.parse((event as MessageEvent<string>).data) as { topic?: unknown };
          if (isLiveUpdateTopic(topic)) void invalidateTopic(queryClient, topic);
        } catch {
          // ignore malformed event
        }
      });

      source.onerror = () => {
        // EventSource retries on its own while CONNECTING; once CLOSED it has given up.
        if (source?.readyState !== EventSource.CLOSED || disposed) return;
        source.close();
        source = null;
        reconnectTimer = setTimeout(connect, reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 2, MAX_RECONNECT_MS);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [queryClient]);
}
