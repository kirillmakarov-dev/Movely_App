import type { NextConfig } from "next";
import { generateLocales } from "./scripts/generate-locales.mjs";

generateLocales();

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: { "/api/acquisition": ["./drizzle/*.sql"] },
};

export default nextConfig;
