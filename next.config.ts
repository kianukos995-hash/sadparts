import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the Next.js 16 "N" DevTools badge (corner indicator).
  // Users see it as a Z.ai/GLM watermark; it is not an app widget.
  devIndicators: false,
  // Minimal Node server for Electron / NSIS packaging.
  output: "standalone",
  serverExternalPackages: ["exceljs"],
  // Prevent accidental tracing of installer artifacts / backups into standalone.
  outputFileTracingExcludes: {
    "*": [
      "./release/**",
      "./dist/**",
      "./backup/**",
      "./data/**",
      "./.git/**",
      "./parts-soft-recon/**",
      "./node_modules/electron/**",
      "./node_modules/electron-builder/**",
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "80mb",
    },
  },
};

export default nextConfig;
