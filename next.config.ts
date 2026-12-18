import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep server-side data directory outside static bundle
  serverExternalPackages: [],
};

export default nextConfig;
