import { Box, Typography, Container } from "@mui/material";
import ConstructionIcon from "@mui/icons-material/Construction";
import { useTranslation } from "react-i18next";

const ComingSoon = () => {
  const { t } = useTranslation();
  return (
    <Container maxWidth="md">
      <Box
        display="flex"
        flexDirection="column"
        alignItems="center"
        justifyContent="center"
        minHeight="60vh"
        textAlign="center"
      >
        <ConstructionIcon
          sx={{ fontSize: 80, color: "text.secondary", mb: 3 }}
        />
        <Typography variant="h4" gutterBottom fontWeight={600}>
          {t("comingSoon.title")}
        </Typography>
        <Typography variant="body1" color="text.secondary">
          {t("comingSoon.message")}
        </Typography>
      </Box>
    </Container>
  );
};

export default ComingSoon;
