import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev mode only: allow the ngrok tunnel hostname so a phone browser can open
  // the app interactively (otherwise Next rejects the cross-origin dev
  // requests and the UI renders but stops responding).
  allowedDevOrigins: ["gratuity-case-flattery.ngrok-free.dev"],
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
