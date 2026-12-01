import { defineConfig } from "wxt";

// Build-time configuration. Set these in apps/extension/.env (see .env.example).
const WEB = (process.env.WXT_WEB_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "");
const SUPABASE = (process.env.WXT_SUPABASE_URL ?? "https://example.supabase.co").replace(/\/$/, "");

export default defineConfig({
  manifestVersion: 3,
  manifest: ({ browser }) => ({
    name: "Job Application Agent",
    description: "Evidence-backed answers for job applications, built from your own career history. Never submits for you.",
    // activeTab + scripting: the assistant is injected only when you click the toolbar button.
    permissions: ["storage", "activeTab", "scripting"],
    // Only our own web app and Supabase auth endpoint. No blanket <all_urls>.
    host_permissions: [`${WEB}/*`, `${SUPABASE}/*`],
    action: { default_title: "Job Application Agent" },
    ...(browser === "firefox"
      ? { browser_specific_settings: {
          gecko: {
            id: "job-application-agent@example.invalid", // replace with your real add-on id before publishing
            strict_min_version: "115.0",
            // What leaves the browser: career data + form/job text (to our API), and the sign-in token.
            data_collection_permissions: { required: ["personallyIdentifyingInfo", "websiteContent", "authenticationInfo"] },
          },
        } }
      : {}),
  }),
  vite: () => ({
    define: {
      __WEB_ORIGIN__: JSON.stringify(WEB),
      __SUPABASE_URL__: JSON.stringify(SUPABASE),
      __SUPABASE_ANON_KEY__: JSON.stringify(process.env.WXT_SUPABASE_ANON_KEY ?? ""),
    },
  }),
});
