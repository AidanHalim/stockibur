import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone", // <--- ADD THIS LINE
  // ... any other config you have
};

export default nextConfig;