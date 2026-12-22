import { Box, Button, Container, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { useTranslation } from "react-i18next";

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <Container maxWidth="md" sx={{ py: 10 }}>
      <Box textAlign="center">
        <Typography variant="h3" component="h1" gutterBottom>
          {t("notFound.title")}
        </Typography>
        <Typography variant="body1" color="text.secondary" gutterBottom>
          {t("notFound.message")}
        </Typography>
        <Button variant="contained" component={RouterLink} to="/">
          {t("notFound.goHome")}
        </Button>
      </Box>
    </Container>
  );
}
