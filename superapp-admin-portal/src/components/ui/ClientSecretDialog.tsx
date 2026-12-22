import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { useNotification } from "../../context";
import type { OAuthClientSecret } from "../../services";

interface ClientSecretDialogProps {
  secret: OAuthClientSecret;
  onClose: () => void;
}

/** Shows a new client secret. Only the button closes it, because the secret cannot be shown again. */
const ClientSecretDialog = ({ secret, onClose }: ClientSecretDialogProps) => {
  const { showNotification } = useNotification();

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showNotification(`${label} copied`, "success");
    } catch {
      // The clipboard is not available on pages without HTTPS
      showNotification("Could not copy. Select the text and copy it yourself.", "error");
    }
  };

  const fields = [
    { label: "Client ID", value: secret.client_id },
    { label: "Client secret", value: secret.client_secret },
  ];

  return (
    <Dialog open maxWidth="sm" fullWidth aria-labelledby="client-secret-dialog-title">
      <DialogTitle id="client-secret-dialog-title">Save the client secret</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Alert severity="warning">
            Copy the secret now and store it safely. You will not be able to see it again.
          </Alert>
          {fields.map(({ label, value }) => (
            <TextField
              key={label}
              label={label}
              value={value}
              fullWidth
              slotProps={{
                input: {
                  readOnly: true,
                  sx: { fontFamily: "monospace" },
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title={`Copy ${label.toLowerCase()}`}>
                        <IconButton onClick={() => copy(label, value)} edge="end">
                          <ContentCopyIcon />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                },
              }}
            />
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} variant="contained">
          I have saved it
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ClientSecretDialog;
