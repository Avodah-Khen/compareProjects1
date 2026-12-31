import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import API from "../../api/api";

const STALE_MS = 60_000;

/**
 * The areas around the place the list is about, and which filter to change when it
 * has few homes. `query`: the list's own query string.
 */
export const useNearby = (query, enabled) =>
  useQuery({
    queryKey: ["nearby", query],
    queryFn: async ({ signal }) => (await API.get(`/api/properties/nearby?${query}`, { signal })).data,
    enabled,
    staleTime: STALE_MS,
  });

/** The homes in those areas, nearest first, a page at a time. */
export const useNearbyHomes = (query, sortBy, enabled) =>
  useInfiniteQuery({
    queryKey: ["nearby-homes", query, sortBy],
    queryFn: async ({ pageParam, signal }) =>
      (await API.get(`/api/properties/nearby?${query}&list=1&sortBy=${sortBy}&page=${pageParam}`, { signal })).data,
    initialPageParam: 1,
    getNextPageParam: ({ page, totalPages }) => (page < totalPages ? page + 1 : undefined),
    enabled,
    staleTime: STALE_MS,
  });
