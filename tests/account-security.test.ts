import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { POST } from "../app/api/account/route";
import { readJson, networkId } from "../lib/http-guard";
import { verified } from "../lib/verify-turnstile";
import { validateAction } from "../lib/game-request";
import { register } from "../supabase/functions/register-player/register.js";

const local = "https://local.test/api/account";
function request(input: object, headers: Record<string, string> = {}) {
  return new Request(local, {
    method: "POST",
    body: JSON.stringify(input),
    headers: { "content-type": "application/json", ...headers },
  });
}
test("bounded streaming JSON, same origin and action schema", async () => {
  assert.equal(
    (await POST(request({}, { origin: "https://other.test" }))).status,
    403,
  );
  assert.equal(
    (await POST(request({}, { "content-type": "text/plain" }))).status,
    415,
  );
  assert.equal(
    (
      await POST(
        request({ value: "a".repeat(4100) }, { "content-length": "15" }),
      )
    ).status,
    413,
  );
  await assert.rejects(readJson(request([]), 100));
  for (const invalid of [
    { kind: "force" },
    { kind: "draw", score: 1 },
    { kind: "ready", version: -2 },
    { kind: "draw", body: {} },
    { kind: "profile", name: "u\u202Eser" },
    { kind: "join", invitedRoom: null },
    { kind: "match", slots: ["0"] },
    { kind: "claimReward" },
    { kind: "home", cached: { wins: 9 } },
    { kind: "__proto__" },
  ])
    assert.throws(() => validateAction(invalid));
  for (const valid of [
    { kind: "sync" },
    { kind: "ready", room: randomUUID(), gameId: "", version: 1 },
    { kind: "power", slots: [0], other: randomUUID(), slot: 2 },
    { kind: "inspectCosmetic", item: "back:eternal-cat" },
  ])
    validateAction(valid);
});
test("trusted address only, mapped IPv4 and normalized IPv6", () => {
  process.env.VERCEL = "1";
  try {
    const id = (address: string) =>
      networkId(
        request(
          {},
          {
            "x-vercel-forwarded-for": address,
            "x-forwarded-for": randomUUID(),
          },
        ),
        "key",
      );
    assert.equal(id("192.0.2.1"), id("::ffff:192.0.2.1"));
    assert.equal(id("2001:db8::1"), id("2001:db8::a:b"));
    assert.notEqual(id("2001:db8::1"), id("2001:db8:1::1"));
    assert.throws(() =>
      networkId(request({}, { "x-real-ip": "192.0.2.1" }), "key"),
    );
    assert.throws(() => id("192.0.2.1,192.0.2.2"));
  } finally {
    delete process.env.VERCEL;
  }
});
test("Siteverify checks action, exact hostname, expiry and failures", async (t) => {
  process.env.TURNSTILE_SECRET_KEY = "synthetic";
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "site";
  const valid = {
    hostname: "ingat-tak-ingat.vercel.app",
    action: "register",
    success: true,
    challenge_ts: new Date().toISOString(),
  };
  let outcome: object = valid;
  t.mock.method(globalThis, "fetch", async () => Response.json(outcome));
  assert.ok(await verified("one", "register"));
  assert.equal(await verified("one", "login"), false);
  for (const token of ["", undefined, "t".repeat(2049)])
    assert.equal(await verified(token, "register"), false);
  for (const change of [
    { success: false },
    { hostname: valid.hostname + ".example" },
    { challenge_ts: new Date(Date.now() - 301000).toISOString() },
    { challenge_ts: "unknown" },
  ]) {
    outcome = { ...valid, ...change };
    assert.equal(await verified("x", "register"), false);
  }
});
test("registration, challenge, cooldown, and session approval through simulated service boundaries", async (t) => {
  Object.assign(process.env, {
    GAME_CAPABILITY: "synthetic",
    NEXT_PUBLIC_SUPABASE_URL: "https://local.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test",
    TURNSTILE_SECRET_KEY: "synthetic",
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site",
  });
  const form = {
    username: "example",
    password: "example-password",
    action: "register",
  };
  const ticket = randomUUID();
  const claimed = new Set<string>();
  let challenge = false,
    limited = false,
    approved = true,
    logins = 0,
    created = 0,
    proofs = 0;
  const jwt = "header.payload.signature";
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/siteverify")) {
      proofs++;
      return Response.json({
        success: true,
        action: "register",
        hostname: "ingat-tak-ingat.vercel.app",
        challenge_ts: new Date().toISOString(),
      });
    }
    const body = JSON.parse(String(init.body || "{}"));
    if (path.endsWith("/rpc/iti_auth_gate")) {
      assert.equal(body.args.password, undefined);
      assert.equal(body.args.token, undefined);
      if (body.op === "approve") {
        assert.equal(
          new Headers(init.headers).get("authorization"),
          "Bearer " + jwt,
        );
        return Response.json({ approved });
      }
      if (body.op === "claim") {
        if (claimed.has(body.args.proof)) return Response.json({});
        claimed.add(body.args.proof);
        return Response.json({ ticket });
      }
      return Response.json(limited ? { retry: 40 } : { challenge });
    }
    if (path.endsWith("/register-player")) {
      return register(
        request(body, {
          "content-length": String(Buffer.byteLength(String(init.body))),
        }),
        () => ({
          rpc: async (_op: string, args: any) => ({
            data: args.ticket === ticket,
          }),
          auth: {
            admin: {
              createUser: async () => {
                created++;
                return {};
              },
            },
          },
        }),
      );
    }
    if (path.endsWith("/token")) {
      logins++;
      return Response.json({
        access_token: jwt,
        refresh_token: "refresh",
        expires_in: 3600,
        user: { id: randomUUID() },
      });
    }
    throw Error("Unexpected service request");
  });
  assert.equal((await POST(request(form))).status, 403);
  assert.equal((await POST(request({ ...form, token: "valid" }))).status, 200);
  assert.equal((await POST(request({ ...form, token: "valid" }))).status, 403);
  assert.equal(created, 1);
  const login = { ...form, action: "login" };
  const result = await POST(request(login));
  assert.deepEqual(await result.json(), {
    access_token: jwt,
    refresh_token: "refresh",
  });
  assert.equal(proofs, 2);
  challenge = true;
  assert.equal((await POST(request(login))).status, 403);
  limited = true;
  const rate = await POST(request(login));
  assert.equal(rate.status, 429);
  assert.equal(rate.headers.get("retry-after"), "40");
  assert.equal(logins, 2);
  approved = challenge = limited = false;
  assert.equal((await POST(request(login))).status, 503);
  assert.equal(
    (await register(request(form), () => assert.fail())).status,
    400,
  );
  const invalid = {
    ...form,
    login: "example",
    email: "p" + "b".repeat(56) + "@players.ingat.invalid",
    cap: "invalid",
    ticket,
  };
  assert.equal(
    (
      await register(
        request(invalid, {
          "content-length": String(JSON.stringify(invalid).length),
        }),
        () => ({ rpc: async () => ({ data: false }) }),
      )
    ).status,
    403,
  );
});
