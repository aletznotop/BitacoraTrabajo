import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.DOCKER_BUILD === "1" ? { output: "standalone" } : {}),
  serverExternalPackages: ["node-cron", "exceljs"],
};

export default nextConfig;
