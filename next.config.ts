import type { NextConfig } from "next";

// Static export mode is used for the public GitHub Pages build.
// Set NEXT_PUBLIC_STATIC_EXPORT=1 (or NODE_ENV=production with build:static)
// to emit a fully static site under /SynthWave/ with no server runtime.
// Default remains a standalone server build with API routes intact.
const isStaticExport = process.env.NEXT_STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  output: isStaticExport ? "export" : "standalone",
  basePath: isStaticExport ? "/SynthWave" : undefined,
  images: isStaticExport ? { unoptimized: true } : undefined,
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
