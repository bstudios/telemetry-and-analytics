import { defineConfig } from "drizzle-kit";

// Only used to generate and check migrations from the schema. Migrations are
// applied with `cf d1 migrations apply` (see the d1:* scripts in package.json).
export default defineConfig({
  dialect: "sqlite",
  schema: "./app/db/schema/*.ts",
  out: "./migrations",
  verbose: true,
});
