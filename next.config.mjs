/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com"
      },
      {
        protocol: "https",
        hostname: "upload.wikimedia.org"
      },
      {
        protocol: "https",
        hostname: "thumb.wikimedia.org"
      },
      {
        protocol: "https",
        hostname: "commons.wikimedia.org"
      }
    ]
  },
  typedRoutes: true
};

export default nextConfig;
