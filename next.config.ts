import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Include kuromoji dictionary files in the serverless bundle
  outputFileTracingIncludes: {
    "/api/parse": ["./node_modules/kuromoji/dict/**/*"],
  },
};

export default nextConfig;
