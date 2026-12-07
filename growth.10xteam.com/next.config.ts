import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/diagnostics/*/html": ["./src/lib/diagnostics/templates/diagnostico-estrategico-10x-template.html"],
  },
  turbopack: {
    root: path.join(__dirname),
  },
  async rewrites() {
    return [
      {
        source: "/",
        destination: "/growth-site",
      },
    ];
  },
};

export default nextConfig;
