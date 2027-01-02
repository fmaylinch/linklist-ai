export default {
  experimental: { useTypeScriptCli: false },
  devIndicators: false,
  serverExternalPackages: ["pg", "better-auth", "cheerio"],
  outputFileTracingIncludes: {
    "/sw.js": ["./lib/sw.js"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
};
