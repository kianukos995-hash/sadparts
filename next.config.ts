import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the Next.js 16 "N" DevTools badge (corner indicator).
  // Users see it as a Z.ai/GLM watermark; it is not an app widget.
  devIndicators: false,
  serverExternalPackages: ["exceljs"],
  experimental: {
    serverActions: {
      bodySizeLimit: "80mb",
    },
  },
};

export default nextConfig;
