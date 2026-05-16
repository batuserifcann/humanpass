import type { NextConfig } from "next";
import path from "node:path";

const humanBrowserBundle = path.resolve(
  process.cwd(),
  "node_modules/@vladmandic/human/dist/human.esm.js"
);

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    resolveAlias: {
      "@vladmandic/human": humanBrowserBundle,
    },
  },
  webpack: (config) => {
    config.resolve ??= {};
    config.resolve.alias = {
      ...(config.resolve.alias ?? {}),
      "@vladmandic/human": humanBrowserBundle,
    };
    return config;
  },
};

export default nextConfig;
