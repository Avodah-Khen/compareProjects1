// features/admin/hooks/usePasswordRequests.js
// Developers' open "Forgot password?" requests and support messages, each
// { data, total }, for the Developers tab and its badge. Polls like useAdminStatusCounts.
import { useQuery } from "@tanstack/react-query";
import API from "../../../api/api";

export const PASSWORD_REQUESTS_KEY = ["adminPasswordRequests"];
export const SUPPORT_MESSAGES_KEY = ["adminSupportMessages"];

const useOpenList = (queryKey, url) =>
  useQuery({
    queryKey,
    queryFn: async () => (await API.get(url)).data,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: false,
  });

export default function usePasswordRequests() {
  return useOpenList(PASSWORD_REQUESTS_KEY, "/api/admin/password-requests");
}

export const useSupportMessages = () => useOpenList(SUPPORT_MESSAGES_KEY, "/api/admin/support-messages");
