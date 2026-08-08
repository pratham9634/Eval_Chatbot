/**
 * @file vite-env.d.ts
 * @description Typescript environment declaration configurations.
 * Instructs the compiler on environment variable schemas loaded via Vite.
 */

/// <reference types="vite/client" />

interface ImportMetaEnv {
  // The backend server base URL endpoint (e.g. http://localhost:8000)
  readonly VITE_API_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

