/**
 * Access Denied Page
 * 
 * Displayed when authenticated users don't have the required permissions
 */

import { Box, Container, Paper, Typography, Button } from "@mui/material";
import { Block as BlockIcon } from "@mui/icons-material";
import { useAuth } from "../lib/auth-context";
import { useTranslation } from "react-i18next";

export default function AccessDenied() {
  const { t } = useTranslation();
  const { signOut } = useAuth();

  const handleSignOut = async () => {
    await signOut();
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        bgcolor: "#f5f5f5",
      }}
    >
      <Container maxWidth="sm">
        <Paper
          elevation={0}
          sx={{
            p: 4,
            textAlign: "center",
            border: 1,
            borderColor: "divider",
            borderRadius: 2,
            boxShadow: "0px 40px 50px rgba(9, 95, 180, 0.1)",
          }}
        >
          <BlockIcon
            sx={{
              fontSize: 80,
              color: "error.main",
              mb: 2,
            }}
          />
          
          <Typography variant="h4" component="h1" gutterBottom>
            {t("accessDenied.title")}
          </Typography>
          
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            {t("accessDenied.message")}
          </Typography>

          <Button
            variant="contained"
            color="primary"
            onClick={handleSignOut}
            sx={{ mt: 2 }}
          >
            {t("common.signOut")}
          </Button>
        </Paper>
      </Container>
    </Box>
  );
}
