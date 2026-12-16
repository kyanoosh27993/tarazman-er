/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ["*"],
  // نسخه دسکتاپ (Electron): خروجی ایستا برای اجرای کاملاً آفلاین
  output: "export",
  images: { unoptimized: true },
};

export default nextConfig;
