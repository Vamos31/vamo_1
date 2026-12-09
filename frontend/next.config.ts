import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  logging: {
    // 招待トークンを含む URL (/invite/...、/login?next=%2Finvite...) はログに残さない (仕様書 11.5 節)
    incomingRequests: { ignore: [/invite(\/|%2F)/i] },
  },
};

export default nextConfig;
