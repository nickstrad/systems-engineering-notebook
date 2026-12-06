import type { NextConfig } from "next";

const config: NextConfig = {
  ...(process.env.LAB_TEST_MODE === "1" && process.env.LAB_NEXT_BUILD_DIR === ".next-docker-smoke"
    ? { distDir: ".next-docker-smoke" } : {}),
  serverExternalPackages: ["unpdf"],
};

export default config;
