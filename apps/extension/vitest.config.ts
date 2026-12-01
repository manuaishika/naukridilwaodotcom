import { defineConfig } from "vitest/config";

export default defineConfig({
  define: { __WEB_ORIGIN__: JSON.stringify("https://app.example.com"), __SUPABASE_URL__: JSON.stringify("https://proj.supabase.co"), __SUPABASE_ANON_KEY__: JSON.stringify("anon") },
  test: { environment: "happy-dom", include: ["test/**/*.test.ts"], testTimeout: 120_000 },
});
