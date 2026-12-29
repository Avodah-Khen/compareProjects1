// features/admin/developers/PasswordRequests.jsx
// Developers who used "Forgot password?" and are waiting for our call. Shown
// above the accounts, and only while someone is waiting.
import { Alert, Box, Button, Typography } from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import API from "../../../api/api";
import toastError from "../../../utils/toastError";
import { fmtDate } from "../../../utils/formatters";
import usePasswordRequests, { PASSWORD_REQUESTS_KEY } from "../hooks/usePasswordRequests";

// Anyone can fill in that form, so say when the details don't match an account.
const warningFor = ({ developer, phoneMatches }) => {
  if (!developer) return "No developer has this username.";
  if (!developer.isActive) return "This account is deactivated.";
  if (phoneMatches) return null;
  return developer.phone ? `Not the number we have. Call ${developer.phone} instead.` : "We have no number for this account, so check who is asking.";
};

export default function PasswordRequests({ onNewPassword, disabled }) {
  const queryClient = useQueryClient();
  const { data, isError, refetch } = usePasswordRequests();
  const done = useMutation({
    mutationFn: (request) => API.put(`/api/admin/password-requests/${request._id}/resolve`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: PASSWORD_REQUESTS_KEY }),
    onError: (err) => toastError(err, "Couldn't update the request"),
  });

  if (isError && !data) {
    return (
      <Alert severity="error" sx={{ mb: 3 }} action={<Button size="small" onClick={() => refetch()}>Retry</Button>}>
        Failed to load password requests.
      </Alert>
    );
  }
  const requests = data?.data ?? [];
  if (!requests.length) return null;

  return (
    <Box component="section" aria-labelledby="password-requests" sx={{ mb: 3, border: 1, borderColor: "divider", borderRadius: "var(--radius-lg)", bgcolor: "background.paper" }}>
      <Typography id="password-requests" component="h2" sx={{ px: 2, py: 1.5, fontWeight: 600 }}>
        Password requests ({data.total})
      </Typography>
      <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
        {requests.map((request) => {
          const warning = warningFor(request);
          return (
            <Box component="li" key={request._id} sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, px: 2, py: 1.5, borderTop: 1, borderColor: "divider" }}>
              <Box sx={{ flex: 1, minWidth: 220, overflowWrap: "anywhere" }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{request.developer?.displayName ?? request.username}</Typography>
                <Typography variant="body2">{request.username}, {request.phone}, {fmtDate(request.createdAt)}</Typography>
                {request.note && <Typography variant="body2" color="text.secondary">{request.note}</Typography>}
                {warning && <Typography variant="body2" color="error">{warning}</Typography>}
              </Box>
              {request.developer?.isActive && (
                <Button size="small" variant="outlined" disabled={disabled} aria-label={`New password for ${request.username}, asked from ${request.phone}`} onClick={() => onNewPassword(request.developer)}>
                  New password
                </Button>
              )}
              <Button size="small" variant="contained" disabled={done.isPending} aria-label={`Done with ${request.username}, asked from ${request.phone}`} onClick={() => done.mutate(request)}>
                Done
              </Button>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
