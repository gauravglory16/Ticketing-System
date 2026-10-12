import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in this app is behind authentication and reads tenant-
  // scoped, per-request data (session, live DB queries) — there is
  // essentially nothing to statically prerender, so Cache Components /
  // Partial Prerendering (both aimed at mixing static and dynamic content
  // on the same page) add build complexity without a real benefit here.
  // Revisit if a genuinely public, cacheable page (e.g. a status page) is
  // added later.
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
