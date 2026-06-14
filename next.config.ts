import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  turbopack: {
    root: __dirname,
  },
  devIndicators: false,
  serverExternalPackages: ["exceljs"],
};

export default nextConfig;
