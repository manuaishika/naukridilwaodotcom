import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@jobagent/core"],
  serverExternalPackages: ["unpdf", "mammoth"],
};

export default config;
