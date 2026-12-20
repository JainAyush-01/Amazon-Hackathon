import { afterEach, describe, expect, it, vi } from "vitest";
import { API_URL, ApiError, api, setDemoKey } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
  setDemoKey("");
});

describe("api client", () => {
  it("turns the API's error body into an ApiError with its code and message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: { code: "FORBIDDEN", message: "A valid demo key is required" } }), { status: 403 })),
    );
    const error = await api.setMode({ mode: "LIVE" }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 403, code: "FORBIDDEN", message: "A valid demo key is required" });
  });

  it("sends the demo key only with demo controls", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    setDemoKey("team-demo-key-123456");

    await api.resetReplay();
    await api.board();

    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    const resetCall = calls[0]!;
    const boardCall = calls[1]!;
    expect(resetCall[0]).toBe(`${API_URL}/demo/reset`);
    expect(resetCall[1].headers).toMatchObject({ "x-demo-key": "team-demo-key-123456" });
    expect(boardCall[1].headers).not.toHaveProperty("x-demo-key");
  });

  it("explains a network failure in plain words", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(api.board()).rejects.toMatchObject({ code: "NETWORK_ERROR" });
  });
});
