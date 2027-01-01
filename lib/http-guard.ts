import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

export class InvalidRequest extends Error {
  constructor(public status = 400) {
    super("Invalid request.");
  }
}

export function digest(cap: string, value: string) {
  return createHmac("sha256", cap).update(value).digest("hex");
}

export function networkId(req: Request, cap: string) {
  const raw = process.env.VERCEL
    ? req.headers.get("x-vercel-forwarded-for")?.trim()
    : "127.0.0.1";
  if (!raw || !isIP(raw)) throw new InvalidRequest(503);
  const ip = ipaddr.process(raw);
  // One budget per IPv4 or IPv6 /64, including privacy addresses.
  return digest(
    cap,
    "network:" +
      ip.kind() +
      ":" +
      Buffer.from(ip.toByteArray().slice(0, 8)).toString("hex"),
  );
}

export async function readJson(req: Request, max: number) {
  const origin = req.headers.get("origin"),
    site = req.headers.get("sec-fetch-site");
  // Behind Vercel the internal request URL may use the deployment host.
  const expected = process.env.VERCEL && req.headers.has("host")
    ? "https://" + req.headers.get("host")
    : new URL(req.url).origin;
  if ((site && site !== "same-origin") || (origin && origin !== expected))
    throw new InvalidRequest(403);
  if (
    req.headers.get("content-type")?.split(";")[0].toLowerCase().trim() !==
      "application/json" ||
    req.headers.has("content-encoding")
  )
    throw new InvalidRequest(415);
  if (Number(req.headers.get("content-length")) > max)
    throw new InvalidRequest(413);
  const reader = req.body?.getReader();
  if (!reader) throw new InvalidRequest();
  const buf = Buffer.alloc(max);
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (n + value.byteLength > max) {
      void reader.cancel().catch(() => {});
      throw new InvalidRequest(413);
    }
    buf.set(value, n);
    n += value.byteLength;
  }
  try {
    const data = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(buf.subarray(0, n)),
    );
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch {}
  throw new InvalidRequest();
}
