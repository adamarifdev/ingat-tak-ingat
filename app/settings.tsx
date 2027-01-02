"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Download,
  Info,
  LogOut,
  Mail,
  Smartphone,
  Volume2,
} from "lucide-react";
import { GAME_BUILD } from "../lib/game-version";
import { RecoveryForm } from "./recovery-form";

type Props = {
  token?: string;
  verified?: boolean;
  onStatus: (verified: boolean) => void;
  sound: boolean;
  buzz: boolean;
  toggleSound: () => void;
  toggleBuzz: () => void;
  logout: () => void;
  back: () => void;
};

export function installHelp(agent: string, touchPoints: number) {
  if (
    /iPhone|iPad|iPod/.test(agent) ||
    (/Macintosh/.test(agent) && touchPoints > 1)
  )
    return "In Safari, tap Share, then Add to Home Screen. Keep Open as Web App on and tap Add.";
  if (/SamsungBrowser/.test(agent))
    return "In Samsung Internet, open the menu, choose Add page to, then Home screen.";
  if (/Android/.test(agent))
    return "Open the browser menu and choose Install app or Add to Home screen. Confirm to finish.";
  if (/Macintosh/.test(agent) && /Safari/.test(agent) && !/Chrome/.test(agent))
    return "In Safari, choose File, then Add to Dock. Select Add to finish.";
  return "In Chrome or Edge, select the install icon in the address bar, then choose Install.";
}

function InstallApp() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [installed, setInstalled] = useState(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone ===
          true),
  );
  useEffect(() => {
    if (installed) return;
    const hide = () => setInstalled(true);
    window.addEventListener("appinstalled", hide);
    return () => window.removeEventListener("appinstalled", hide);
  }, [installed]);
  if (installed) return null;
  return (
    <>
      <button
        className="settingsRow"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Download /> Install app <ChevronRight />
      </button>
      <dialog
        ref={dialog}
        className="installHelp"
        aria-labelledby="install-title"
      >
        <h3 id="install-title">Install app</h3>
        <p>
          {typeof window !== "undefined" &&
            installHelp(navigator.userAgent, navigator.maxTouchPoints)}
        </p>
        <p>Playing requires an internet connection.</p>
        <form method="dialog">
          <button className="btn">Done</button>
        </form>
      </dialog>
    </>
  );
}

export function Settings({
  token,
  verified,
  onStatus,
  sound,
  buzz,
  toggleSound,
  toggleBuzz,
  logout,
  back,
}: Props) {
  const [recovery, setRecovery] = useState(false);
  const canVibrate =
    typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
  if (recovery && token) {
    const close = () => setRecovery(false);
    return (
      <section className="myProfile settingsRecovery">
        <div className="myHeading">
          <button aria-label="Back to Settings" onClick={close}>
            <ArrowLeft />
          </button>
          <h2>Recovery email</h2>
        </div>
        <div className="myAccount">
          <RecoveryForm
            mode="link"
            accessToken={token}
            exit={close}
            exitLabel="Done"
            onStatus={onStatus}
          />
        </div>
      </section>
    );
  }
  return (
    <section className="settingsPage" aria-labelledby="settings-title">
      <div className="myHeading">
        <button aria-label="Back" onClick={back}>
          <ArrowLeft />
        </button>
        <h2 id="settings-title">Settings</h2>
      </div>
      <div className="settingsList">
        <section>
          <h3>Preferences</h3>
          <button
            className="settingsRow"
            role="switch"
            aria-checked={sound}
            onClick={toggleSound}
          >
            <Volume2 /> Sound effects{" "}
            <span className="settingsSwitch" aria-hidden="true" />
          </button>
          <button
            className="settingsRow"
            role="switch"
            aria-checked={canVibrate && buzz}
            disabled={!canVibrate}
            onClick={toggleBuzz}
          >
            <Smartphone /> Vibration
            {canVibrate ? (
              <span className="settingsSwitch" aria-hidden="true" />
            ) : (
              <small>Unavailable</small>
            )}
          </button>
        </section>
        {token && (
          <section>
            <h3>Account</h3>
            <button className="settingsRow" onClick={() => setRecovery(true)}>
              <Mail /> Recovery email
              {verified !== undefined && (
                <small>{verified ? "Verified" : "Not set"}</small>
              )}
              <ChevronRight />
            </button>
            <button className="settingsRow settingsLogout" onClick={logout}>
              <LogOut /> Sign out
            </button>
          </section>
        )}
        <section className="settingsAbout">
          <h3>About</h3>
          <InstallApp />
          <a className="settingsRow" href="/sound-credits.txt" target="_blank" rel="noopener noreferrer">
            <Volume2 /> Sound credits <ChevronRight />
          </a>
          <div className="settingsRow">
            <Info /> Game version <small>{GAME_BUILD.slice(0, 8)}</small>
          </div>
        </section>
      </div>
    </section>
  );
}
