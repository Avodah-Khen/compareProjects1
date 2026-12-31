import { useQuery } from "@tanstack/react-query";
import API from "../../api/api";

export const ALERTS_URL = "/api/customers/area-alerts";
export const ALERTS_KEY = ["area-alerts"];

/** The logged-in customer's "tell me about new homes in …" list. */
export const useAreaAlerts = (customerId) =>
  useQuery({
    queryKey: [...ALERTS_KEY, customerId],
    queryFn: async () => (await API.get(ALERTS_URL)).data.alerts,
    enabled: Boolean(customerId),
    staleTime: 5 * 60_000,
  });

const same = (a, b) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase();
export const findAlert = (alerts, { city, area, rent }) =>
  alerts?.find((alert) => same(alert.city, city) && same(alert.area, area) && alert.rent === rent);
