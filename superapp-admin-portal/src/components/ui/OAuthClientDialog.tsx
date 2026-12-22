import { useEffect, useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
} from "@mui/material";
import { useNotification } from "../../context";
import { oauthClientsService, type OAuthClient, type OAuthClientSecret } from "../../services";

interface OAuthClientDialogProps {
  open: boolean;
  /** The client to edit. Without it, the dialog creates a new client. */
  client?: OAuthClient;
  onClose: () => void;
  /** Called with the new secret after creating a client */
  onSaved: (secret?: OAuthClientSecret) => void;
}

const emptyClient: OAuthClient = { id: 0, client_id: "", name: "", scopes: "", is_active: true };

const OAuthClientDialog = ({ open, client, onClose, onSaved }: OAuthClientDialogProps) => {
  const [values, setValues] = useState(emptyClient);
  const [saving, setSaving] = useState(false);
  const { showNotification } = useNotification();

  useEffect(() => {
    if (open) setValues(client ?? emptyClient);
  }, [open, client]);

  const isEdit = values.id !== 0;
  const change = (changes: Partial<OAuthClient>) => setValues((prev) => ({ ...prev, ...changes }));
  const handleClose = () => {
    if (!saving) onClose();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = {
      ...values,
      client_id: values.client_id.trim(),
      name: values.name.trim(),
      scopes: values.scopes.trim(),
    };
    if (!trimmed.client_id || !trimmed.name) {
      showNotification("Please fill in all required fields", "error");
      return;
    }
    // The ID is sent as a Basic Auth user name, which cannot contain a colon
    if (!isEdit && /[\s:]/.test(trimmed.client_id)) {
      showNotification("The client ID cannot contain spaces or colons", "error");
      return;
    }

    setSaving(true);
    try {
      if (isEdit) {
        await oauthClientsService.update(trimmed);
        showNotification("OAuth client updated", "success");
        onSaved();
      } else {
        const { client_id, name, scopes } = trimmed;
        onSaved(await oauthClientsService.create({ client_id, name, scopes }));
      }
    } catch (error) {
      console.error("Error saving OAuth client:", error);
      showNotification(error instanceof Error ? error.message : "Failed to save OAuth client", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth aria-labelledby="oauth-client-dialog-title">
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle id="oauth-client-dialog-title">{isEdit ? "Edit OAuth Client" : "Add OAuth Client"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="Client ID"
              value={values.client_id}
              onChange={(e) => change({ client_id: e.target.value })}
              helperText={isEdit ? "The client ID cannot be changed" : "Use the ID of the micro app, e.g. microapp-news"}
              disabled={isEdit}
              slotProps={{ htmlInput: { maxLength: 255 } }}
              required
              fullWidth
            />
            <TextField
              label="Name"
              value={values.name}
              onChange={(e) => change({ name: e.target.value })}
              slotProps={{ htmlInput: { maxLength: 255 } }}
              required
              fullWidth
            />
            <TextField
              label="Scopes"
              value={values.scopes}
              onChange={(e) => change({ scopes: e.target.value })}
              helperText="Separate scopes with spaces, e.g. notifications:send"
              slotProps={{ htmlInput: { maxLength: 1024 } }}
              fullWidth
            />
            {isEdit && (
              <FormControlLabel
                control={<Switch checked={values.is_active} onChange={(e) => change({ is_active: e.target.checked })} />}
                label="Active (an inactive client cannot get new tokens)"
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save" : "Create"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

export default OAuthClientDialog;
