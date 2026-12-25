import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Addresses of the earlier demo, which lived in the browser only.
  redirects: async () => [{ source: "/demo/:page+", destination: "/demo", permanent: false }],
};

export default nextConfig;
