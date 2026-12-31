import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const reply = (body: object, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (error: string, status = 400) => reply({ error }, status);
export async function POST(req: Request) {
  try {
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      Number(req.headers.get("content-length")) > 1024
    )
      return fail("Invalid request.");
    const { username, password, action } = await req.json();
    const login =
      typeof username === "string" ? username.trim().toLowerCase() : "";
    if (
      !["register", "login"].includes(action) ||
      !/^[a-z0-9_]{3,20}$/.test(login)
    )
      return fail("Use 3–20 letters, numbers or underscores.");
    if (
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password) > 72
    )
      return fail("Use at least 8 characters and at most 72 bytes.");
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      cap = process.env.GAME_CAPABILITY;
    if (!url || !key || !cap) return fail("Account service unavailable.", 503);
    const hash = (value: string) =>
      createHmac("sha256", cap).update(value).digest("hex");
    const network = hash(
      "network:" +
        (
          req.headers.get("x-vercel-forwarded-for") ||
          req.headers.get("x-real-ip") ||
          "local"
        )
          .split(",")[0]
          .trim(),
    );
    // An internal, non-deliverable identifier. Only the username is shown in the UI.
    const email =
      "p" + hash("player:" + login).slice(0, 56) + "@players.ingat.invalid";
    const db = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const limited = () =>
      fail("Too many attempts. Wait a minute and try again.", 429);
    if (action === "register") {
      const res = await fetch(url + "/functions/v1/register-player", {
        method: "POST",
        headers: { "content-type": "application/json", apikey: key },
        body: JSON.stringify({ cap, network, login, email, password }),
        cache: "no-store",
        redirect: "error",
      });
      if (res.status === 429) return limited();
      if (res.status === 409)
        return fail("Username taken. Try another or sign in.");
      if (res.status === 422) return fail("Choose a stronger password.");
      if (res.status !== 201)
        return fail("Could not create your account. Please retry.", 502);
    } else {
      const { data, error } = await db.rpc("iti_account_gate", {
        cap,
        network,
        login,
        signup: false,
      });
      if (error) return fail("Account service unavailable.", 503);
      if (data !== true) return limited();
    }
    const { data, error } = await db.auth.signInWithPassword({
      email,
      password,
    });
    if (error?.status === 429) return limited();
    if (error || !data.session || data.user?.app_metadata.iti_handle !== login)
      return fail(
        action === "register"
          ? "Account created. Please sign in."
          : "Incorrect username or password.",
        401,
      );
    return reply({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
  } catch {
    return fail("Please try again.", 400);
  }
}
