import { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  TextField,
  Typography,
  IconButton,
  Paper,
  Chip,
  LinearProgress,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import type { MicroApp } from "../../types/microapp.types";
import { microAppsService, apiService } from "../../services";
import { useNotification } from "../../context";
import { validateZipFile } from "../../utils";
import { isDev } from "../../utils/env";
import { useTranslation } from "react-i18next";

interface AddVersionDialogProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  microApp: MicroApp;
}

const AddVersionDialog = ({
  open,
  onClose,
  onSuccess,
  microApp,
}: AddVersionDialogProps) => {
  const { t } = useTranslation();
  // Only bypass uploads in E2E if both e2e-auth=1 and e2e-bypass-uploads=1 are set
  const bypass =
    typeof window !== "undefined" &&
    isDev() &&
    window.localStorage?.getItem("e2e-auth") === "1" &&
    window.localStorage?.getItem("e2e-bypass-uploads") === "1";
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | undefined>();
  const [pendingFile, setPendingFile] = useState<File | undefined>();
  const { showNotification } = useNotification();

  // Calculate next available build number
  const getNextBuildNumber = () => {
    if (!microApp.versions || microApp.versions.length === 0) return 1;
    const maxBuild = Math.max(...microApp.versions.map((v) => v.build));
    return maxBuild + 1;
  };

  const [formData, setFormData] = useState({
    version: "",
    build: getNextBuildNumber(),
    releaseNotes: "",
    downloadUrl: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleClose = () => {
    setFormData({
      version: "",
      build: getNextBuildNumber(),
      releaseNotes: "",
      downloadUrl: "",
    });
    setPendingFile(undefined);
    setUploadProgress(undefined);
    setErrors({});
    onClose();
  };

  const handleFileSelect = async (file: File | null) => {
    if (file) {
      // Validate the ZIP file unless running in bypass mode
      if (!bypass) {
        const validation = await validateZipFile(file);
        if (!validation.valid) {
          showNotification(validation.error || t("addVersion.invalidFile"), "error");
          setPendingFile(undefined);
          return;
        }
      }

      setPendingFile(file);
      showNotification(t("addVersion.packageSelected", { name: file.name }), "info");
    } else {
      setPendingFile(undefined);
      setFormData((prev) => ({ ...prev, downloadUrl: "" }));
    }
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.version.trim()) newErrors.version = t("microAppForm.versionRequired");
    if (!formData.releaseNotes.trim())
      newErrors.releaseNotes = t("microAppForm.releaseNotesRequired");
    if (!formData.downloadUrl && !pendingFile)
      newErrors.downloadUrl = t("microAppForm.packageRequired");

    // Check if build number already exists (build is the unique identifier)
    const buildExists = microApp.versions?.some(
      (v) => v.build === formData.build,
    );
    if (buildExists) {
      newErrors.build = t("addVersion.buildExists", {
        build: formData.build,
      });
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    try {
      setLoading(true);

      let finalDownloadUrl = formData.downloadUrl;

      // Upload file if pending
      if (pendingFile) {
        showNotification(t("microAppForm.uploadingPackage"), "info");
        // Show progress while uploading and yield a tick so UI can render it
        setUploadProgress(10);
        await new Promise((res) => setTimeout(res, 0));
        const result = await apiService.uploadFile(pendingFile);
        finalDownloadUrl = result.url;
        setPendingFile(undefined);
        showNotification(t("addVersion.packageUploaded"), "success");
  setUploadProgress(100);
  // Clear progress shortly after completion
  setTimeout(() => setUploadProgress(undefined), 800);
      }

      // Add new version using the dedicated endpoint
      const newVersion = {
        version: formData.version,
        build: formData.build,
        releaseNotes: formData.releaseNotes,
        iconUrl: microApp.iconUrl,
        downloadUrl: finalDownloadUrl,
      };

      await microAppsService.addVersion(microApp.appId, newVersion);
      showNotification(t("addVersion.added"), "success");
      handleClose();
      onSuccess();
    } catch (error) {
      console.error("Error adding version:", error);
      showNotification(
        error instanceof Error ? error.message : t("addVersion.addFailed"),
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Box display="flex" alignItems="center" justifyContent="space-between">
          <Typography variant="h6">{t("addVersion.title")}</Typography>
          <IconButton onClick={handleClose} size="small" disabled={loading}>
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent>
        <Box sx={{ mb: 2, mt: 2 }}>
          <Typography variant="body2" color="text.secondary">
            {t("addVersion.addingTo")}: <strong>{microApp.name}</strong>
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block">
            {t("microAppForm.appId")}: {microApp.appId}
          </Typography>
        </Box>

        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <TextField
            label={t("microAppForm.version")}
            placeholder="1.0.0"
            value={formData.version}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, version: e.target.value }))
            }
            error={!!errors.version}
            helperText={errors.version || t("addVersion.versionHelp")}
            fullWidth
            required
            disabled={loading}
            inputProps={{ 'data-testid': 'add-version-version' }}
          />

          <TextField
            label={t("microAppForm.buildNumber")}
            type="number"
            value={formData.build}
            onChange={(e) =>
              setFormData((prev) => ({
                ...prev,
                build: parseInt(e.target.value) || 1,
              }))
            }
            fullWidth
            disabled={loading}
            inputProps={{ 'data-testid': 'add-version-build' }}
          />

          <TextField
            label={t("microAppForm.releaseNotes")}
            placeholder={t("addVersion.notesPlaceholder")}
            value={formData.releaseNotes}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, releaseNotes: e.target.value }))
            }
            error={!!errors.releaseNotes}
            helperText={errors.releaseNotes}
            multiline
            rows={3}
            fullWidth
            required
            disabled={loading}
            inputProps={{ 'data-testid': 'add-version-release-notes' }}
          />

          <Paper variant="outlined" sx={{ p: 3 }}>
            <Typography variant="subtitle2" gutterBottom>
              {t("addVersion.packageTitle")}
            </Typography>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block", mb: 1 }}
            >
              {t("addVersion.packageHelp")}
            </Typography>
            <Box sx={{ display: "flex", alignItems: "center", gap: 2, mt: 1 }}>
              <Button
                variant="outlined"
                component="label"
                startIcon={<CloudUploadIcon />}
                disabled={!!uploadProgress || loading}
              >
                {t("microAppForm.uploadZip")}
                <input
                  type="file"
                  hidden
                  accept=".zip"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    handleFileSelect(file || null);
                  }}
                  data-testid="add-version-upload-zip-input"
                />
              </Button>
              {pendingFile && !formData.downloadUrl && (
                <Chip
                  label={t("common.selectedFile", { name: pendingFile.name })}
                  color="info"
                  size="small"
                  onDelete={() => handleFileSelect(null)}
                />
              )}
              {formData.downloadUrl && (
                <Chip
                  label={t("common.uploaded")}
                  color="success"
                  size="small"
                  onDelete={() => {
                    setFormData((prev) => ({ ...prev, downloadUrl: "" }));
                    setPendingFile(undefined);
                  }}
                />
              )}
            </Box>
            {(uploadProgress !== undefined || (loading && pendingFile)) && (
              <>
                <LinearProgress
                  data-testid="add-version-progress"
                  variant={uploadProgress !== undefined ? "determinate" : "indeterminate"}
                  value={uploadProgress ?? 0}
                  sx={{ mt: 1 }}
                />
                <Typography
                  variant="caption"
                  sx={{ mt: 0.5, display: "block" }}
                  data-testid="add-version-uploading"
                >
                  {t("addVersion.uploading")}
                </Typography>
              </>
            )}
            {errors.downloadUrl && (
              <Typography
                variant="caption"
                color="error"
                sx={{ mt: 1, display: "block" }}
              >
                {errors.downloadUrl}
              </Typography>
            )}
          </Paper>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={handleClose} disabled={loading}>
          {t("common.cancel")}
        </Button>
  <Button variant="contained" onClick={handleSubmit} disabled={loading} data-testid="add-version-submit">
          {loading ? t("addVersion.adding") : t("addVersion.submit")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AddVersionDialog;
