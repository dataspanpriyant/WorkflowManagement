/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  devIndicators: false,
  allowedDevOrigins: ["localhost", "127.0.0.1", "172.26.112.1"],
};
export default nextConfig;
