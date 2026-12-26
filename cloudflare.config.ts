import { bindings, defineConfig } from "cf/config";

/**
 * D1 databases.
 *
 * The same IDs are used by the `d1:*` scripts in package.json, so update both
 * places if a database is ever replaced.
 */
const databases = {
  production: {
    name: "bithellstudios-telemetry-analytics-prod",
    id: "67e79b07-81ca-4e5c-ab60-323e45555e11",
  },
  // Shared by local development (`cf dev`, which only ever uses a local
  // simulation of it) and by every Worker Preview (ie PR previews).
  preview: {
    name: "bithellstudios-telemetry-analytics-preview",
    id: "572b82f0-c3c2-4f55-aa10-39d902a3959f",
  },
};

export default defineConfig(({ isPreview, mode }) => {
  const database =
    isPreview || mode === "development"
      ? databases.preview
      : databases.production;

  return {
    worker: {
      name: "bithellstudios-telemetry-and-analytics",
      compatibilityDate: "2026-12-01",
      entrypoint: "./workers/app.ts",
      domains: ["telemetry.bithell.studio"],
      workersDev: false,
      previewUrls: true,
      env: {
        DB: bindings.d1(database),
      },
    },
  };
});
