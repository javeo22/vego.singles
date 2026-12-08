import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Preserve the four legacy card URLs reported in Search Console.
  async redirects() {
    return [
      {
        source: "/cards/8b01f3da-ab04-4b74-a06b-b298327d134f",
        destination: "/productos/swarmyard-massacre-8b01f3da-ab04-4b74-a06b-b298327d134f",
        permanent: true,
      },
      {
        source: "/cards/3054ebbf-41c4-4947-b827-8ef345a9df42",
        destination: "/productos/temur-battlecrier-3054ebbf-41c4-4947-b827-8ef345a9df42",
        permanent: true,
      },
      {
        source: "/cards/914fa365-c7d6-409e-b68c-ab68bdc0db14",
        destination: "/productos/mistrise-village-914fa365-c7d6-409e-b68c-ab68bdc0db14",
        permanent: true,
      },
      {
        source: "/cards/e2e490f2-e591-469b-917c-8ff8f4d387ad",
        destination: "/productos/earth-king-s-lieutenant-e2e490f2-e591-469b-917c-8ff8f4d387ad",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/:key([a-f0-9]{32}).txt",
        destination: "/api/indexnow-proof?key=:key",
      },
    ];
  },
};
export default nextConfig;
