// Only the Vercel account endpoint can mint a short-lived, single-use grant.
export async function register(req, client) {
  const reply = (status) =>
    new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (req.method !== "POST") return reply(405);
  const length = Number(req.headers.get("content-length") ?? 2048);
  if (
    length < 1 ||
    length > 2048 ||
    !Number.isInteger(length) ||
    req.headers.get("content-encoding") ||
    req.headers.get("content-type") !== "application/json"
  )
    return reply(400);
  try {
    const reader = req.body.getReader();
    const body = new Uint8Array(length);
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (n + value.length > length) return reply(413);
      body.set(value, n);
      n += value.length;
    }
    const { cap, ticket, login, email, password } = JSON.parse(
      new TextDecoder().decode(body.subarray(0, n)),
    );
    if (
      typeof login !== "string" ||
      !/^[a-z0-9_]{3,20}$/.test(login) ||
      typeof email !== "string" ||
      !/^p[a-f0-9]{56}@players\.ingat\.invalid$/.test(email) ||
      typeof ticket !== "string" ||
      !/^[a-f0-9-]{36}$/.test(ticket) ||
      typeof password !== "string" ||
      password.length < 8 ||
      new TextEncoder().encode(password).length > 72 ||
      typeof cap !== "string"
    )
      return reply(400);
    const db = client();
    const { data, error } = await db.rpc("iti_redeem", {
      cap,
      ticket,
      login,
      email,
    });
    if (error || data !== true) return reply(403);
    const result = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { iti_handle: login },
    });
    if (!result.error) return reply(201);
    return reply(
      ["email_exists", "user_already_exists"].includes(result.error.code)
        ? 409
        : result.error.code === "weak_password"
          ? 422
          : result.error.status === 429
            ? 429
            : 502,
    );
  } catch {
    return reply(400);
  }
}
