import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../../lib/api";
import { boardFixture } from "../../test-fixtures";
import { ParentPage } from "./ParentPage";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/parent" element={<ParentPage />} />
          <Route path="/parent/:busNumber" element={<ParentPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("parent status page", () => {
  it("shows the bus status in Hindi and English, and plays the Hindi message", async () => {
    const board = boardFixture();
    vi.spyOn(api, "board").mockResolvedValue(board);
    vi.spyOn(api, "parentStatus").mockResolvedValue({
      clock: board.clock,
      schoolName: { en: "Winter Demo School", hi: "विंटर डेमो स्कूल" },
      busNumber: 2,
      routeName: { en: "Route 2 (West colony)", hi: "रूट 2 (पश्चिमी कॉलोनी)" },
      status: {
        routeId: "route-2",
        status: "DELAYED",
        delayMinutes: 30,
        reasonCode: "FOG",
        note: null,
        updatedAt: "2026-12-18T00:40:00.000Z",
        mode: "REPLAY",
      },
      message: {
        hi: "विंटर डेमो स्कूल: बस 2 कोहरे के कारण 30 मिनट देर से चलेगी।",
        en: "Winter Demo School: Bus 2 will run 30 minutes late because of fog.",
      },
      isDemo: true,
    });
    const clip = "https://clips.example/parent-2-hi.mp3";
    const audio = vi.spyOn(api, "parentAudio").mockResolvedValue({ url: clip, expiresAt: "2026-12-19T10:10:00.000Z", language: "hi", cached: false });
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLMediaElement) {
      queueMicrotask(() => this.dispatchEvent(new Event("ended")));
      return Promise.resolve();
    });
    renderAt("/parent/2");

    expect(await screen.findByText("विंटर डेमो स्कूल: बस 2 कोहरे के कारण 30 मिनट देर से चलेगी।")).toBeTruthy();
    expect(screen.getByText("Updated at 06:10 IST. Demo replay of 18 December 2026.")).toBeTruthy();
    expect(screen.getByText(/this is not live bus tracking/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Listen in Hindi/ }));

    await vi.waitFor(() => expect(play.mock.contexts.map((element) => (element as HTMLAudioElement).src)).toContain(clip));
    expect(audio).toHaveBeenCalledWith(2, "hi");
  });

  it("says plainly when the school has no such bus", async () => {
    const { ApiError } = await import("../../lib/api");
    vi.spyOn(api, "board").mockResolvedValue(boardFixture());
    vi.spyOn(api, "parentStatus").mockRejectedValue(new ApiError(404, "NOT_FOUND", "No bus 7"));
    renderAt("/parent/7");
    expect((await screen.findByRole("alert")).textContent).toBe("There is no bus 7 at this school.");
  });
});
