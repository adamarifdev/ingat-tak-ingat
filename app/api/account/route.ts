import { createClient } from "@supabase/supabase-js";
import {
  digest,
  InvalidRequest,
  networkId,
  readJson,
} from "../../../lib/http-guard";
import { verified } from "../../../lib/verify-turnstile";
import { normalizeEmail,sendRecovery,recoveryConfigured } from "../../../lib/recovery-server";

export const preferredRegion = "sin1";
function reply(body: object, status = 200, retry?: number) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      ...(retry ? { "Retry-After": String(retry) } : {}),
    },
  });
}
const unavailable = () =>
  reply({ error: "Account service unavailable. Please retry." }, 503);
const limited = (seconds: number) =>
  reply(
    {
      error:
        "Too many attempts. Retry in " +
        (seconds < 60 ? seconds + "s" : Math.ceil(seconds / 60) + " min") +
        ".",
      retry: seconds,
    },
    429,
    seconds,
  );

export async function POST(req: Request) {
  try {
    const input = await readJson(req, 4096);
    const { username, password, action, token } = input;
    const login =
      typeof username === "string" ? username.trim().toLowerCase() : "";
    if (
      !["register", "login"].includes(action) ||
      !/^[a-z0-9_]{3,20}$/.test(login) ||
      Object.keys(input).some(
        (k) => !["username", "password", "action", "token", "recoveryEmail"].includes(k),
      )
    )
      return reply({ error: "Use 3–20 letters, numbers or underscores." }, 400);
    if (
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password) > 72 ||
      password.includes("\0")
    )
      return reply(
        { error: "Use at least 8 characters and at most 72 bytes." },
        400,
      );
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      cap = process.env.GAME_CAPABILITY;
    if (!url || !key || !cap) return unavailable();
    const network = networkId(req, cap);
    // Preserve the existing internal mapping exactly.
    const email =
      "p" +
      digest(cap, "player:" + login).slice(0, 56) +
      "@players.ingat.invalid";
    const db = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    async function gate(op: string, extra: object = {}) {
      const { data, error } = await db.rpc("iti_auth_gate", {
        cap,
        op,
        args: { network, account: digest(cap!, "login:" + login), ...extra },
      });
      if (error || !data) throw Error("Unavailable");
      return data;
    }
    const budget = await gate(action);
    if (budget.retry) return limited(budget.retry);
    if (action === "register" || budget.challenge) {
      const challenge = () =>
        reply(
          {
            challenge: true,
            error:
              process.env.TURNSTILE_SECRET_KEY &&
              process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
                ? "Complete verification and try again."
                : action === "register"
                  ? "Registration verification is unavailable."
                  : "Please wait five minutes before signing in again.",
          },
          403,
        );
      if (!(await verified(token, action))) {
        if (token || action === "register") await gate("captcha_failure");
        return challenge();
      }
      const claim = await gate("claim", {
        proof: digest(cap, "captcha:" + token),
        signup: action === "register",
        email,
        login,
      });
      if (!claim.ticket) return challenge();
      if (action === "register") {
        const res = await fetch(url + "/functions/v1/register-player", {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: key },
          body: JSON.stringify({
            cap,
            ticket: claim.ticket,
            login,
            email,
            password,
          }),
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        });
        if (res.status === 409)
          return reply(
            { error: "Username unavailable. Try another or sign in." },
            409,
          );
        if (res.status === 422)
          return reply({ error: "Choose a stronger password." }, 422);
        if (res.status === 429) return limited(60);
        if (res.status !== 201) return unavailable();
      }
    }
    const {
      data: { session },
      error,
    } = await db.auth.signInWithPassword({ email, password });
    if (error || !session) {
      if (action === "register")
        return reply({ error: "Account created. Please sign in." }, 503);
      if (error?.status === 429) return limited(60);
      if (!error?.status || error.status >= 500) return unavailable();
      const failure = await gate("failure");
      if (failure.retry) return limited(failure.retry);
      return reply(
        {
          error: "Incorrect username or password.",
          challenge: failure.challenge,
        },
        401,
      );
    }
    // RPC now runs with the signed-in JWT. The browser never supplies this session ID.
    if (!(await gate("approve", { login })).approved) return unavailable();
    let recoveryNotice:string|undefined;
    if(action==="register"&&input.recoveryEmail){
      const address=normalizeEmail(input.recoveryEmail);
      try{recoveryNotice=address&&recoveryConfigured()&&await sendRecovery(db,cap,network,address,"link",login)?"Check your recovery email to verify it.":"Account created. Add your recovery email in Settings when available.";}catch{recoveryNotice="Account created. Add your recovery email in Settings when available.";}
    }
    return reply({
      ...(recoveryNotice?{recoveryNotice}:{}),
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
  } catch (e) {
    return e instanceof InvalidRequest
      ? reply({ error: e.message }, e.status)
      : unavailable();
  }
}
