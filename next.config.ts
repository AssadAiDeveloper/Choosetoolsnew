import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { missingOperatorDetails } from "./src/lib/operator";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const missingOperator = missingOperatorDetails();
if (missingOperator.length > 0) {
  console.warn(
    `[operator] Build warning: ${missingOperator.join(", ")} are empty in src/lib/operator.ts. ` +
      "Fill them in before publishing legal/contact details; blank fields are never rendered."
  );
}

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://cdn.jsdelivr.net",
  "worker-src 'self' blob: https://cdn.jsdelivr.net",
  "connect-src 'self' https://cdn.jsdelivr.net",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  // blob: is required by the PDF editor: a font the user uploads is turned into
  // a FontFace from an ArrayBuffer so the canvas preview can draw the same
  // typeface that gets embedded into the exported PDF.
  "font-src 'self' data: blob: https://fonts.gstatic.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: __dirname,
  experimental: {
    // The site is fully static (no runtime CSS injection), so inlining the
    // render-blocking stylesheet into <head> removes ~450 ms of critical-path
    // latency per PSI: nav -> inlined CSS -> fonts, with no blocking request.
    inlineCss: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=()" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
