/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false, // Disable strict mode to prevent double renders
  experimental: {
    optimizePackageImports: ['@heroicons/react']
  }
};

module.exports = nextConfig;
