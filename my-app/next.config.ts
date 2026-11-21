import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the root to this monorepo. Without it, Next infers the root from the
  // outermost lockfile it finds — a stray one in a parent folder makes Turbopack
  // watch and cache that entire folder (huge CPU + .next size).
  turbopack: {
    root: path.join(__dirname, ".."),
  },
  images: {
    remotePatterns: [
      { hostname: "lh3.googleusercontent.com" },
      { hostname: "avatars.githubusercontent.com" },
    ],
  },
}; 

export default nextConfig;
