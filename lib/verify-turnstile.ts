export async function verified(token: unknown, action: "register" | "login" | "recovery") {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (
    !secret ||
    !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ||
    typeof token !== "string" ||
    !token.trim() ||
    token.length > 2048
  )
    return false;
  if (/^([123])x0{10}/.test(secret)) return false;
  try {
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({ secret, response: token }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!res.ok) return false;
    const data = await res.json();
    const age = Date.now() - Date.parse(data.challenge_ts);
    return (
      data.success === true &&
      data.hostname === "ingat-tak-ingat.vercel.app" &&
      data.action === action &&
      age >= -5000 &&
      age < 300000
    );
  } catch {
    return false;
  }
}
