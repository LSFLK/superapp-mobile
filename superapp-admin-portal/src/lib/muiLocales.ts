/**
 * Material UI Locales
 *
 * Text built into Material UI components, for each portal language.
 */

import { enUS, siLK, type Localization } from "@mui/material/locale";
import type { LanguageCode } from "./i18n";

// Material UI has no Tamil locale. This covers the components the portal uses,
// plus table pagination.
const ta: Localization = {
  components: {
    MuiAlert: { defaultProps: { closeText: "மூடு" } },
    MuiBreadcrumbs: { defaultProps: { expandText: "பாதையைக் காட்டு" } },
    MuiTablePagination: {
      defaultProps: {
        getItemAriaLabel: (type) =>
          ({
            first: "முதல் பக்கத்திற்குச் செல்",
            last: "கடைசி பக்கத்திற்குச் செல்",
            next: "அடுத்த பக்கத்திற்குச் செல்",
            previous: "முந்தைய பக்கத்திற்குச் செல்",
          })[type],
        labelRowsPerPage: "ஒரு பக்கத்திற்கான வரிசைகள்:",
        labelDisplayedRows: ({ from, to, count }) =>
          count === -1 ? `${from}–${to}` : `${count} இல் ${from}–${to}`,
      },
    },
  },
};

export const muiLocales: Record<LanguageCode, Localization> = {
  en: enUS,
  si: siLK,
  ta,
};
