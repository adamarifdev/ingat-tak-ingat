import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Vercel normally provides the commit SHA. Hash tracked source as a fallback,
// so a release cannot silently keep the same version if the source changed.
function sourceBuild() {
  const hash = createHash("sha256");
  function walk(path) {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
      const file = join(path, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile()) hash.update(file).update(readFileSync(file));
    }
  }
  for (const dir of ["app", "lib", "public"]) walk(dir);
  for (const file of ["package.json", "package-lock.json", "next.config.mjs", "proxy.ts"]) hash.update(readFileSync(file));
  return hash.digest("hex").slice(0, 20);
}
export default {
  env: { NEXT_PUBLIC_GAME_BUILD: process.env.VERCEL_GIT_COMMIT_SHA || sourceBuild() },
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/mascot-vintage-6f6bed43.webp",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/collection/v2/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Frame-Options", value:"DENY" },
          { key: "Strict-Transport-Security", value:"max-age=31536000" },
          { key: "Cross-Origin-Resource-Policy", value:"same-origin" },
          { key: "Cross-Origin-Opener-Policy", value:"same-origin" },
          { key: "Permissions-Policy", value:"camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Content-Security-Policy", value:"frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'" },
        ],
      },
    ];
  },
};
