import { useCallback, useEffect, useState } from "react";
import {
  Box,
  Button,
  Chip,
  Container,
  IconButton,
  Paper,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import AutorenewIcon from "@mui/icons-material/Autorenew";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import VpnKeyIcon from "@mui/icons-material/VpnKey";
import ConfirmDialog from "../components/common/ConfirmDialog";
import ClientSecretDialog from "../components/ui/ClientSecretDialog";
import OAuthClientDialog from "../components/ui/OAuthClientDialog";
import { useNotification } from "../context";
import { oauthClientsService, type OAuthClient, type OAuthClientSecret } from "../services";

type Status = "loading" | "ready" | "forbidden" | "error";

const OAuthClients = () => {
  const [clients, setClients] = useState<OAuthClient[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [form, setForm] = useState<{ open: boolean; client?: OAuthClient }>({ open: false });
  const [confirm, setConfirm] = useState<{ action: "regenerate" | "delete"; client: OAuthClient }>();
  const [secret, setSecret] = useState<OAuthClientSecret>();
  const { showNotification } = useNotification();

  const fetchClients = useCallback(async () => {
    try {
      setClients(await oauthClientsService.getAll());
      setStatus("ready");
    } catch (error) {
      console.error("Error fetching OAuth clients:", error);
      setStatus((error as { status?: number })?.status === 403 ? "forbidden" : "error");
    }
  }, []);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  const handleSaved = (newSecret?: OAuthClientSecret) => {
    setForm({ open: false });
    setSecret(newSecret);
    fetchClients();
  };

  const handleConfirm = async () => {
    if (!confirm) return;
    const { action, client } = confirm;
    setConfirm(undefined);
    try {
      if (action === "regenerate") {
        setSecret(await oauthClientsService.regenerateSecret(client.id));
      } else {
        await oauthClientsService.delete(client.id);
        showNotification("OAuth client deleted", "success");
        fetchClients();
      }
    } catch (error) {
      console.error(`Error in OAuth client ${action}:`, error);
      showNotification(error instanceof Error ? error.message : "Something went wrong", "error");
    }
  };

  if (status === "forbidden") {
    return (
      <Container maxWidth="md" sx={{ py: 8 }} data-testid="forbidden-state">
        <Paper sx={{ p: 6, textAlign: "center", borderRadius: 3 }}>
          <VpnKeyIcon sx={{ fontSize: 56, color: "warning.main", mb: 2 }} />
          <Typography variant="h5" fontWeight={600} gutterBottom>
            Not authorized
          </Typography>
          <Typography variant="body2" color="text.secondary">
            You don't have permission to manage OAuth clients. Contact your administrator if you believe this is a
            mistake.
          </Typography>
        </Paper>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Box sx={{ mb: 4, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Box>
          <Typography variant="h4" component="h1" gutterBottom>
            OAuth Clients
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage the credentials that micro app backends use to call the SuperApp API
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setForm({ open: true })}>
          Add Client
        </Button>
      </Box>

      {status === "loading" && <Skeleton variant="rounded" height={240} data-testid="oauth-clients-skeleton" />}

      {status === "error" && (
        <Paper sx={{ p: 6, textAlign: "center" }}>
          <Typography gutterBottom>Failed to load OAuth clients</Typography>
          <Button
            onClick={() => {
              setStatus("loading");
              fetchClients();
            }}
          >
            Try again
          </Button>
        </Paper>
      )}

      {status === "ready" && clients.length === 0 && (
        <Paper sx={{ p: 6, textAlign: "center" }}>
          <Typography color="text.secondary">
            No OAuth clients yet. Add one for each micro app that has its own backend.
          </Typography>
        </Paper>
      )}

      {status === "ready" && clients.length > 0 && (
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Client ID</TableCell>
                <TableCell>Scopes</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {clients.map((client) => (
                <TableRow key={client.id} hover>
                  <TableCell sx={{ wordBreak: "break-word" }}>{client.name}</TableCell>
                  <TableCell sx={{ fontFamily: "monospace", wordBreak: "break-all" }}>{client.client_id}</TableCell>
                  <TableCell>
                    <Stack direction="row" flexWrap="wrap" gap={0.5}>
                      {client.scopes
                        .split(/[\s,]+/)
                        .filter(Boolean)
                        .map((scope, index) => (
                          <Chip key={index} label={scope} size="small" variant="outlined" />
                        ))}
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={client.is_active ? "Active" : "Inactive"}
                      color={client.is_active ? "success" : "default"}
                      size="small"
                    />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title="Edit">
                      <IconButton aria-label={`Edit ${client.name}`} onClick={() => setForm({ open: true, client })}>
                        <EditIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Regenerate secret">
                      <IconButton
                        aria-label={`Regenerate secret of ${client.name}`}
                        onClick={() => setConfirm({ action: "regenerate", client })}
                      >
                        <AutorenewIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete">
                      <IconButton
                        aria-label={`Delete ${client.name}`}
                        color="error"
                        onClick={() => setConfirm({ action: "delete", client })}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <OAuthClientDialog
        open={form.open}
        client={form.client}
        onClose={() => setForm((prev) => ({ ...prev, open: false }))}
        onSaved={handleSaved}
      />
      {secret && <ClientSecretDialog secret={secret} onClose={() => setSecret(undefined)} />}
      {confirm && (
        <ConfirmDialog
          open
          title={confirm.action === "delete" ? "Delete OAuth client" : "Regenerate client secret"}
          message={
            confirm.action === "delete"
              ? `Delete "${confirm.client.name}"? Its backend will no longer be able to get tokens. This cannot be undone.`
              : `Create a new secret for "${confirm.client.name}"? The current secret stops working immediately, so its backend cannot get tokens until it uses the new one.`
          }
          confirmText={confirm.action === "delete" ? "Delete" : "Regenerate"}
          confirmColor="error"
          onConfirm={handleConfirm}
          onCancel={() => setConfirm(undefined)}
        />
      )}
    </Container>
  );
};

export default OAuthClients;
