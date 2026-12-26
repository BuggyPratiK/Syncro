import {
  REQUEST_LIMITS,
  type DeliveryDto,
  type DestinationDto,
  type InstallationDto,
  type MeDto,
  type Page,
  type RepoDto,
} from "@contracts";
import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback } from "react";
import { useApi } from "./api-context";
import type { DashboardApi, PageParams } from "./types";

export const queryKeys = {
  me: ["me"] as const,
  workspace: (ws: string) => ["ws", ws] as const,
  installations: (ws: string) => ["ws", ws, "installations"] as const,
  repos: (ws: string) => ["ws", ws, "repos"] as const,
  destinations: (ws: string) => ["ws", ws, "destinations"] as const,
  deliveries: (ws: string) => ["ws", ws, "deliveries"] as const,
};

/**
 * Reads every page of a small, bounded list (repositories, destinations and
 * installations are capped per workspace). The page guard stops a server
 * that keeps returning cursors from looping forever.
 */
export async function fetchAllPages<T>(
  load: (page: PageParams) => Promise<Page<T>>,
  maxPages = 20,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const page = await load({ limit: REQUEST_LIMITS.pageSizeMax, ...(cursor ? { cursor } : {}) });
    items.push(...page.items);
    if (!page.nextCursor) return items;
    cursor = page.nextCursor;
  }
  return items;
}

export function useMe() {
  const api = useApi();
  return useQuery<MeDto>({ queryKey: queryKeys.me, queryFn: () => api.getMe() });
}

// Query definitions shared by the page hooks and by prefetching, so a
// prefetched entry is exactly what the page would have loaded.
/**
 * The server also lists installations that were removed on GitHub. They no
 * longer count toward the workspace's limit and cannot be used again, so no
 * screen gets to see them.
 */
function installationsQuery(api: DashboardApi, ws: string) {
  return queryOptions<InstallationDto[]>({
    queryKey: queryKeys.installations(ws),
    queryFn: async () => {
      const all = await fetchAllPages((p) => api.listInstallations(ws, p));
      return all.filter((i) => i.status !== "deleted");
    },
  });
}

function reposQuery(api: DashboardApi, ws: string) {
  return queryOptions<RepoDto[]>({
    queryKey: queryKeys.repos(ws),
    queryFn: () => fetchAllPages((p) => api.listRepos(ws, p)),
  });
}

function destinationsQuery(api: DashboardApi, ws: string) {
  return queryOptions<DestinationDto[]>({
    queryKey: queryKeys.destinations(ws),
    queryFn: () => fetchAllPages((p) => api.listDestinations(ws, p)),
  });
}

function deliveriesQuery(api: DashboardApi, ws: string) {
  return infiniteQueryOptions<
    Page<DeliveryDto>,
    Error,
    { pages: Page<DeliveryDto>[] },
    readonly unknown[],
    string | undefined
  >({
    queryKey: queryKeys.deliveries(ws),
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      api.listDeliveries(ws, {
        limit: REQUEST_LIMITS.pageSizeDefault,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useInstallations(ws: string) {
  return useQuery(installationsQuery(useApi(), ws));
}

export function useRepos(ws: string) {
  return useQuery(reposQuery(useApi(), ws));
}

export function useDestinations(ws: string) {
  return useQuery(destinationsQuery(useApi(), ws));
}

export function useDeliveries(ws: string) {
  return useInfiniteQuery(deliveriesQuery(useApi(), ws));
}

/**
 * Warms the cache for a screen the user is about to open (pointer over or
 * focus on its navigation link). It only issues the list reads that screen
 * makes anyway, and only when the cached copy is older than the client's
 * staleTime, so hovering back and forth does not repeat requests.
 */
export function usePrefetchScreen(ws: string | undefined) {
  const api = useApi();
  const client = useQueryClient();
  return useCallback(
    (screen: "repositories" | "activity" | "destinations" | "account") => {
      if (!ws) return;
      switch (screen) {
        case "repositories":
        case "destinations":
          void client.prefetchQuery(reposQuery(api, ws));
          void client.prefetchQuery(destinationsQuery(api, ws));
          return;
        case "activity":
          void client.prefetchInfiniteQuery(deliveriesQuery(api, ws));
          return;
        case "account":
          return;
      }
    },
    [api, client, ws],
  );
}

/** Refreshes everything cached for a workspace after a write. */
export function useInvalidateWorkspace(ws: string) {
  const client = useQueryClient();
  return useCallback(
    () => client.invalidateQueries({ queryKey: queryKeys.workspace(ws) }),
    [client, ws],
  );
}
