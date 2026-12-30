// frontend-vite/src/hooks/useProperty.js
import { useQuery } from "@tanstack/react-query";

const fetchProperty = async (id) => {
  const response = await fetch(
    `${import.meta.env.VITE_API_BASE_URL}/api/properties/${id}`
  );
  if (!response.ok) {
    throw Object.assign(new Error("Failed to load property"), { status: response.status });
  }
  return response.json();
};

export const propertyQuery = (id) => ({
  queryKey: ["property", id],
  queryFn: () => fetchProperty(id),
  staleTime: 5 * 60 * 1000, // property details don't change every second
});

export const useProperty = (id) => {
  const { data, isPending, error, refetch } = useQuery({
    ...propertyQuery(id),
    enabled: Boolean(id),
  });

  return {
    property: data ?? null,
    loading: isPending && Boolean(id),
    error: id ? error?.message : "Invalid property ID",
    // 404: removed or not live; 400: not a valid id. Anything else may work on a retry.
    notFound: !id || [400, 404].includes(error?.status),
    refetch,
  };
};