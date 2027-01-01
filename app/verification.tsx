"use client";
import { useEffect, useRef, useState } from "react";

type Widget = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
let loading: Promise<Widget> | undefined;
function load() {
  return (loading ??= new Promise<Widget>((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () =>
      resolve((window as unknown as Window & { turnstile: Widget }).turnstile);
    script.onerror = () => {
      loading = undefined;
      script.remove();
      reject();
    };
    document.head.append(script);
  }));
}

export function Verification({ signup=false, recovery=false }: { signup?: boolean; recovery?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  useEffect(() => {
    if (!sitekey) return;
    let disposed = false,
      cleanup: undefined | (() => void);
    const fail = () => {
      if (!disposed) setFailed(true);
    };
    const timer = setTimeout(fail, 15000);
    load()
      .then((widget) => {
        if (disposed || !ref.current) return;
        const id = widget.render(ref.current, {
          sitekey,
          action: recovery ? "recovery" : signup ? "register" : "login",
          theme: "dark",
          size: "flexible",
          "response-field-name": "verification",
          "refresh-expired": "auto",
          "error-callback": () => {
            fail();
            return true;
          },
          "before-interactive-callback": () => clearTimeout(timer),
          callback: () => {
            clearTimeout(timer);
            if (!disposed) setFailed(false);
          },
        });
        cleanup = () => widget.remove(id);
      })
      .catch(fail);
    return () => {
      disposed = true;
      clearTimeout(timer);
      cleanup?.();
    };
  }, [signup, recovery, sitekey, attempt]);
  return (
    <div className="verification">
      {!sitekey ? (
        <small role="status">
          {recovery ? "Email verification is temporarily unavailable." : signup
            ? "Registration verification is temporarily unavailable."
            : "Wait five minutes before signing in again."}
        </small>
      ) : (
        <>
          <div ref={ref} />
          {failed && (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setFailed(false);
                setAttempt((n) => n + 1);
              }}
            >
              Retry verification
            </button>
          )}
        </>
      )}
    </div>
  );
}
