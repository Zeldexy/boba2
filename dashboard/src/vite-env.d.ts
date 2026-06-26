/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_EXTRACTION_URL?: string;
  readonly VITE_ASSESSMENT_URL?: string;
  readonly VITE_ALERTING_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
