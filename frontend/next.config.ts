import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return process.env.NODE_ENV === "production"
      ? [
          {
            source: "/api/v1/auth/google/:action",
            has: [{ type: "host", value: "jobpilotab[.]com" }],
            destination: "https://hire-me-find-job-backend.vercel.app/api/v1/auth/google/:action?jobpilot_site=com",
          },
          { source: "/api/v1/:path*", destination: "https://hire-me-find-job-backend.vercel.app/api/v1/:path*" },
        ]
      : [];
  },
  cacheComponents: true,
  partialPrefetching: true,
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
