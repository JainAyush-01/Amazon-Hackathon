import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../../lib/api";
import { SIX_OH_FIVE, boardFixture, riskRecord } from "../../test-fixtures";
import { AttendantPage } from "./AttendantPage";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AttendantPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("attendant one-tap report", () => {
  it("lists the bus's stretches in driving order and sends the tapped report", async () => {
    vi.spyOn(api, "board").mockResolvedValue(boardFixture());
    const report = vi.spyOn(api, "report").mockResolvedValue({
      report: {
        reportId: "r-1",
        segmentId: "seg-canal-bridge",
        routeId: "route-2",
        reportType: "DENSE_FOG",
        reporterRole: "ATTENDANT",
        reportedAt: SIX_OH_FIVE,
        mode: "REPLAY",
        isSimulated: true,
      },
      risk: riskRecord("seg-canal-bridge", "HIGH", 100),
      duplicate: false,
      becameHigh: true,
    });
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: /Bus 2/ }));
    const stretches = within(screen.getByRole("list")).getAllByRole("button");
    expect(stretches.map((button) => button.textContent?.split(" ")[1])).toEqual(["West", "Link", "Canal", "School"]);

    fireEvent.click(screen.getByRole("button", { name: /Canal bridge/ }));
    fireEvent.click(screen.getByRole("button", { name: /Dense fog/ }));

    expect(await screen.findByText(/The in-charge has been alerted/)).toBeTruthy();
    expect(report).toHaveBeenCalledWith("route-2", {
      segmentId: "seg-canal-bridge",
      reportType: "DENSE_FOG",
      reporterRole: "ATTENDANT",
    });
    expect(screen.getByRole("status").textContent).toContain("Canal bridge is now");
  });
});
