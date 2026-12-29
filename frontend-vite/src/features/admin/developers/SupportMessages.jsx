// features/admin/developers/SupportMessages.jsx
// Messages from the support form in the developer dashboard. Like
// PasswordRequests: above the accounts, and only while one is open.
import { Alert, Box, Button, Link, Typography } from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import API from "../../../api/api";
import toastError from "../../../utils/toastError";
import { fmtDate } from "../../../utils/formatters";
import { SUPPORT_MESSAGES_KEY, useSupportMessages } from "../hooks/usePasswordRequests";
import { SUPPORT_TOPICS } from "../../developer-dashboard/supportTopics";

const TOPIC_LABELS = Object.fromEntries(SUPPORT_TOPICS);

export default function SupportMessages() {
  const queryClient = useQueryClient();
  const { data, isError, refetch } = useSupportMessages();
  const done = useMutation({
    mutationFn: (message) => API.put(`/api/admin/support-messages/${message._id}/resolve`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SUPPORT_MESSAGES_KEY }),
    onError: (err) => toastError(err, "Couldn't update the message"),
  });

  if (isError && !data) {
    return (
      <Alert severity="error" sx={{ mb: 3 }} action={<Button size="small" onClick={() => refetch()}>Retry</Button>}>
        Failed to load support messages.
      </Alert>
    );
  }
  const messages = data?.data ?? [];
  if (!messages.length) return null;

  return (
    <Box component="section" aria-labelledby="support-messages" sx={{ mb: 3, border: 1, borderColor: "divider", borderRadius: "var(--radius-lg)", bgcolor: "background.paper" }}>
      <Typography id="support-messages" component="h2" sx={{ px: 2, py: 1.5, fontWeight: 600 }}>
        Support messages ({data.total})
      </Typography>
      <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
        {messages.map((m) => (
          <Box component="li" key={m._id} sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, px: 2, py: 1.5, borderTop: 1, borderColor: "divider" }}>
            <Box sx={{ flex: 1, minWidth: 220, overflowWrap: "anywhere" }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{[m.developer?.displayName ?? "Deleted account", TOPIC_LABELS[m.topic]].filter(Boolean).join(", ")}</Typography>
              <Typography variant="body2">
                {m.name}, <Link href={`mailto:${m.email}`}>{m.email}</Link>{m.developer?.phone ? `, ${m.developer.phone}` : ""}, {fmtDate(m.createdAt)}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-line" }}>{m.message}</Typography>
            </Box>
            <Button size="small" variant="contained" disabled={done.isPending} aria-label={`Done with the message from ${m.name}`} onClick={() => done.mutate(m)}>
              Done
            </Button>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
