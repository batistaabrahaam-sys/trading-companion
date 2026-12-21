import type { NextConfig } from "next";

// One id per build, inlined in both the client bundle and /api/version:
// an open app compares them to notice a new deploy and reload itself.
const BUILD_ID = Date.now().toString(36);

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
