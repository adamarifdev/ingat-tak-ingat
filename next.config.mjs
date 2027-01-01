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
  for (const file of ["package.json", "package-lock.json", "next.config.mjs"]) hash.update(readFileSync(file));
  return hash.digest("hex").slice(0, 20);
}
export default {
  env: { NEXT_PUBLIC_GAME_BUILD: process.env.VERCEL_GIT_COMMIT_SHA || sourceBuild() },
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/collection/v2/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; img-src 'self' data: https://*.googleusercontent.com",
          },
        ],
      },
    ];
  },
};
