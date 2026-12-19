import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Static export for AWS Amplify static web hosting compatibility with Next.js 16 */
  output: "export",
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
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
