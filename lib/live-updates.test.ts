import { afterEach, describe, expect, it, vi } from "vitest";
import {
  formatLiveUpdateEvent,
  isLiveUpdateTopic,
  liveUpdateSubscriberCount,
  publishLiveUpdate,
  subscribeLiveUpdates,
  withLiveUpdate,
} from "./live-updates";

const unsubscribers: Array<() => void> = [];
afterEach(() => {
  while (unsubscribers.length) unsubscribers.pop()!();
});

function subscribe(listener: Parameters<typeof subscribeLiveUpdates>[0]) {
  unsubscribers.push(subscribeLiveUpdates(listener));
}

describe("live updates bus", () => {
  it("delivers published topics to every subscriber", () => {
    const a = vi.fn();
    const b = vi.fn();
    subscribe(a);
    subscribe(b);
    publishLiveUpdate("groceries");
    expect(a).toHaveBeenCalledWith("groceries");
    expect(b).toHaveBeenCalledWith("groceries");
  });

  it("stops delivering after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLiveUpdates(listener);
    const before = liveUpdateSubscriberCount();
    unsubscribe();
    expect(liveUpdateSubscriberCount()).toBe(before - 1);
    publishLiveUpdate("dinners");
    expect(listener).not.toHaveBeenCalled();
  });

  it("keeps notifying others when one listener throws", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const good = vi.fn();
    subscribe(() => {
      throw new Error("boom");
    });
    subscribe(good);
    publishLiveUpdate("projects");
    expect(good).toHaveBeenCalledWith("projects");
    errorSpy.mockRestore();
  });
});

describe("withLiveUpdate", () => {
  it("publishes after a successful response and passes args through", async () => {
    const listener = vi.fn();
    subscribe(listener);
    const handler = vi.fn(async (_req: string, _ctx: { id: number }) => new Response("ok", { status: 201 }));
    const wrapped = withLiveUpdate("groceries", handler);
    const res = await wrapped("req", { id: 1 });
    expect(res.status).toBe(201);
    expect(handler).toHaveBeenCalledWith("req", { id: 1 });
    expect(listener).toHaveBeenCalledWith("groceries");
  });

  it("does not publish for error responses", async () => {
    const listener = vi.fn();
    subscribe(listener);
    const wrapped = withLiveUpdate("budget", async () => new Response("bad", { status: 400 }));
    await wrapped();
    expect(listener).not.toHaveBeenCalled();
  });

  it("does not publish when the handler throws", async () => {
    const listener = vi.fn();
    subscribe(listener);
    const wrapped = withLiveUpdate("budget", async () => {
      throw new Error("db down");
    });
    await expect(wrapped()).rejects.toThrow("db down");
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("helpers", () => {
  it("formats an SSE change event", () => {
    expect(formatLiveUpdateEvent("dinners")).toBe('event: change\ndata: {"topic":"dinners"}\n\n');
  });

  it("validates topics", () => {
    expect(isLiveUpdateTopic("groceries")).toBe(true);
    expect(isLiveUpdateTopic("users")).toBe(false);
    expect(isLiveUpdateTopic(42)).toBe(false);
  });
});
