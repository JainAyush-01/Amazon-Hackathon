import type { CreateReportInput, SetModeInput, UpdateStatusInput } from "@raahrakshak/shared";
import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 10_000, refetchOnWindowFocus: true } },
});

export const queryKeys = {
  board: ["board"] as const,
  notifications: ["notifications"] as const,
};

/** Board data refreshes every 30 seconds so a running replay clock and new reports show up on their own. */
export function useBoard() {
  return useQuery({ queryKey: queryKeys.board, queryFn: api.board, refetchInterval: 30_000 });
}

export function useNotifications() {
  return useQuery({ queryKey: queryKeys.notifications, queryFn: () => api.notifications(), refetchInterval: 30_000 });
}

function useRefetchAll() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.board }),
      client.invalidateQueries({ queryKey: queryKeys.notifications }),
    ]);
}

export function useRefreshRisk() {
  const refetch = useRefetchAll();
  return useMutation({ mutationFn: api.evaluate, onSuccess: refetch });
}

export function useSubmitReport() {
  const refetch = useRefetchAll();
  return useMutation({
    mutationFn: ({ routeId, body }: { routeId: string; body: CreateReportInput }) => api.report(routeId, body),
    onSuccess: refetch,
  });
}

export function useSetStatus() {
  const refetch = useRefetchAll();
  return useMutation({
    mutationFn: ({ routeId, body }: { routeId: string; body: UpdateStatusInput }) => api.setStatus(routeId, body),
    onSuccess: refetch,
  });
}

export function useSetMode() {
  const refetch = useRefetchAll();
  return useMutation({ mutationFn: (body: SetModeInput) => api.setMode(body), onSuccess: refetch });
}

export function useResetReplay() {
  const refetch = useRefetchAll();
  return useMutation({ mutationFn: api.resetReplay, onSuccess: refetch });
}

export function useSimulateReport() {
  const refetch = useRefetchAll();
  return useMutation({ mutationFn: api.simulateReport, onSuccess: refetch });
}
