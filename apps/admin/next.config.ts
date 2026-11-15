import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ['@commerce/visual-renderer'],
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  cacheComponents: true,
  partialPrefetching: true,
  // The development status badge can cover low sidebar controls in browser
  // fixtures. This documented option retains compile/runtime error reporting.
  ...(process.env.BUILDER_LAB_BROWSER_TEST === 'true' ? { devIndicators: false as const } : {}),
  // Optional test-worker optimization; normal Admin compilation is unchanged.
  ...(process.env.BUILDER_LAB_LOW_MEMORY === 'true' ? {
    webpack: (config: Parameters<NonNullable<NextConfig['webpack']>>[0]) => { config.cache = false; return config; },
  } : {}),
  // Compatibility spike only: opt in annotated lab components, leaving normal
  // Admin compilation unchanged unless this test environment flag is set.
  reactCompiler: process.env.BUILDER_LAB_REACT_COMPILER === 'true'
    ? { compilationMode: 'annotation' }
    : false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  experimental: {
    ...(process.env.BUILDER_LAB_LOW_MEMORY === 'true' ? { webpackMemoryOptimizations: true, devMemoryThresholdRestart: false } : {}),
    // AdminShell intentionally withholds pages until the browser verifies the
    // session. Validate instant navigation only on routes that explicitly opt in.
    instantInsights: {
      validationLevel: 'manual-warning',
    },
    agentUpgrade: 'security',
  },
};

export default nextConfig;
