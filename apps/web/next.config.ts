import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ["@outreach-iq/config", "@outreach-iq/shared-types"],
};

export default nextConfig;
