/** Demo mode: run the whole web app with sample data, no Supabase and no API keys. */
export const isDemo = () => process.env.DEMO_MODE === "1";
export const DEMO_USER_ID = "00000000-0000-4000-8000-00000000d3a0";
