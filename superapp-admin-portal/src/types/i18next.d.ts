import "i18next";
import type en from "../locales/en.json";

// Makes unknown translation keys a compile error
declare module "i18next" {
  interface CustomTypeOptions {
    resources: { translation: typeof en };
  }
}
