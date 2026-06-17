/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow base64 images without optimization (needed for Vercel)
  images: {
    unoptimized: true,
  },
  // Remotion uses server-side incompatible APIs — tell webpack to skip
  // bundling these packages for the server.
  webpack: (config, { isServer }) => {
    if (isServer) {
      // Externalize remotion packages on the server to prevent
      // __webpack_modules__[moduleId] is not a function errors
      config.externals = [
        ...(Array.isArray(config.externals) ? config.externals : []),
        "remotion",
        "@remotion/player",
      ];
    }
    return config;
  },
};

export default nextConfig;
