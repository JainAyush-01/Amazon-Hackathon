import type {
  ApiErrorBody,
  AppNotification,
  BoardResponse,
  ClockView,
  CreateReportInput,
  EvaluateResponse,
  ReportResponse,
  SetModeInput,
  StatusResponse,
  UpdateStatusInput,
} from "@raahrakshak/shared";

export const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3001").replace(/\/+$/, "");

const DEMO_KEY_STORAGE = "raahrakshak.demoKey";

export function getDemoKey(): string {
  try {
    return localStorage.getItem(DEMO_KEY_STORAGE) ?? "";
  } catch {
    return "";
  }
}

export function setDemoKey(key: string): void {
  try {
    if (key) localStorage.setItem(DEMO_KEY_STORAGE, key);
    else localStorage.removeItem(DEMO_KEY_STORAGE);
  } catch {
    // Private browsing can block storage; the key then lasts only for this page.
  }
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  /** Sends the demo key, for the demo controls. */
  demo?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (options.body !== undefined) headers["content-type"] = "application/json";
  if (options.demo) {
    const key = getDemoKey();
    if (key) headers["x-demo-key"] = key;
  }
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Could not reach the RaahRakshak API. Check the connection and try again.");
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const error = (data as ApiErrorBody | null)?.error;
    throw new ApiError(response.status, error?.code ?? "HTTP_ERROR", error?.message ?? `The API answered ${response.status}.`);
  }
  return data as T;
}

export const api = {
  board: () => request<BoardResponse>("/board"),
  notifications: (limit = 30) =>
    request<{ clock: ClockView; notifications: AppNotification[] }>(`/notifications?limit=${limit}`),
  evaluate: () => request<EvaluateResponse>("/evaluate", { method: "POST", body: {} }),
  report: (routeId: string, body: CreateReportInput) =>
    request<ReportResponse>(`/routes/${routeId}/reports`, { method: "POST", body }),
  setStatus: (routeId: string, body: UpdateStatusInput) =>
    request<StatusResponse>(`/routes/${routeId}/status`, { method: "POST", body }),
  setMode: (body: SetModeInput) =>
    request<{ clock: ClockView; evaluated: number }>("/mode", { method: "POST", body, demo: true }),
  resetReplay: () => request<{ clock: ClockView; cleared: number }>("/demo/reset", { method: "POST", demo: true }),
  simulateReport: () => request<ReportResponse>("/demo/simulate-report", { method: "POST", body: {} }),
};
