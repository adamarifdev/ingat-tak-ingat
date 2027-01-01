import { NextRequest, NextResponse } from "next/server";

// Only HTML needs a nonce. No proxy on game requests, status checks or assets.
export function proxy(req: NextRequest) {
  const nonce = crypto.randomUUID().replaceAll("-", "");
  const db = new URL(
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
      "https://ojfbwhfcnrkdiwfjdvch.supabase.co",
  );
  const cf = "https://challenges.cloudflare.com";
  const dev = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "script-src 'self' 'nonce-" +
      nonce +
      "' " +
      cf +
      (dev ? " 'unsafe-eval'" : ""),
    "style-src 'self' 'unsafe-inline'",
    "frame-src " + cf,
    "img-src 'self' data: blob: https://*.googleusercontent.com",
    "connect-src 'self' " +
      db.origin +
      " wss://" +
      db.host +
      " " +
      cf +
      (dev ? " ws:" : ""),
    "worker-src 'self' blob:",
  ].join("; ");
  const headers = new Headers(req.headers);
  headers.set("Content-Security-Policy", policy);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", policy);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
export const config = { matcher: ["/","/recover"] };
