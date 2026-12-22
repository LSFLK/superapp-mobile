/**
 * Language Switcher
 *
 * Lets the admin choose the portal language.
 */

import { MenuItem, Select } from "@mui/material";
import { useTranslation } from "react-i18next";
import { LANGUAGES, setLanguage, toLanguageCode } from "../../lib/i18n";

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation();

  return (
    <Select
      size="small"
      value={toLanguageCode(i18n.resolvedLanguage)}
      onChange={(event) => void setLanguage(toLanguageCode(event.target.value))}
      SelectDisplayProps={{ "aria-label": t("common.language") }}
      data-testid="language-switcher"
    >
      {LANGUAGES.map(({ code, label }) => (
        <MenuItem key={code} value={code} lang={code}>
          {label}
        </MenuItem>
      ))}
    </Select>
  );
}
