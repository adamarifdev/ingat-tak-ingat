"use client";
import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Camera,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronRight,
  KeyRound,
  LockKeyhole,
  LogOut,
  Mail,
  UserRound,
} from "lucide-react";
import type { Profile } from "../lib/cards";
import { Avatar } from "./avatar";
import { RecoveryForm } from "./recovery-form";

const metrics = {
  games: "Games played",
  wins: "Game wins",
  winRate: "Win rate",
  sets: "Sets played",
  setWins: "Set wins",
  setRate: "Set win rate",
  lowest: "Lowest score",
  average: "Best average",
  zeros: "Zero-card wins",
  current: "Current streak",
  longest: "Longest streak",
  punishments: "Punishments",
  hits: "Matches",
  misses: "Missed matches",
  matchRate: "Match success",
  safe: "Successful knocks",
  failed: "Failed knocks",
  knockRate: "Knock success",
};
type Stats = Record<string, number | null>;
import {recordRows} from "../lib/activity";
export function PersonalRecords({stats}:{stats:Stats|null}){return <dl className="myStats">{recordRows(stats||{}).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;}
type Props = {
  me: Profile;
  initialName: string;
  email?: string;
  token: string;
  onRecoveryStatus?: (verified: boolean) => void;
  saved: boolean;
  stats?: Stats | null;
  loadStats?: () => void;
  pending: boolean;
  working: boolean;
  preview: boolean;
  exit: () => void;
  photo?: (draft: string) => void;
  view: (draft: string) => void;
  save: (name: string) => void;
  passwordInput: ReactNode;
  changePassword: (form: HTMLFormElement) => void;
  logout: () => void;
};

export function ProfileStatistics({ stats }: { stats: Stats | null }) {
  return (
    <dl id="my-stats" className="myStats">
      {(Object.keys(metrics) as (keyof typeof metrics)[]).map((key) => {
        const value =
          stats?.[key] ?? (key === "average" || key === "lowest" ? "—" : 0);
        return (
          <div key={key}>
            <dt>{metrics[key]}</dt>
            <dd>
              {value}
              {key.endsWith("Rate") ? "%" : ""}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function MyProfile({
  me,
  initialName,
  email,
  token,
  onRecoveryStatus,
  saved,
  stats,
  loadStats,
  pending,
  working,
  preview,
  exit,
  photo,
  view,
  save,
  passwordInput,
  changePassword,
  logout,
}: Props) {
  const [tab, setTab] = useState<"Profile" | "Account">("Profile");
  const [name, setName] = useState(initialName);
  const [expanded, setExpanded] = useState(false);
  const [records,setRecords]=useState(false);
  const [security, setSecurity] = useState<"password" | "recovery" | null>(
    null,
  );
  const clean = name.trim();
  const changed = !!clean && clean !== (me.name || "").trim();
  const picture = <Avatar p={me} />;
  const account = tab === "Account";
  return (
    <section className="myProfile" aria-label="My profile">
      <div className="myHeading">
        {me.handle && (
          <button aria-label="Back" onClick={exit}>
            <ArrowLeft />
          </button>
        )}
        <h2>My profile</h2>
      </div>
      <div role="tablist" aria-label="My profile" className="myTabs">
        {(["Profile", "Account"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            id={"tab-" + t}
            aria-controls={"panel-" + t}
            aria-selected={tab === t}
            tabIndex={tab === t ? 0 : -1}
            onKeyDown={(e) => {
              if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key))
                return;
              e.preventDefault();
              const to =
                e.key === "Home"
                  ? "Profile"
                  : e.key === "End"
                    ? "Account"
                    : account
                      ? "Profile"
                      : "Account";
              setTab(to);
              document.getElementById("tab-" + to)?.focus();
            }}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        aria-labelledby="tab-Profile"
        id="panel-Profile"
        hidden={account}
        className="myDetails"
      >
        <div className="myIdentity" hidden={expanded}>
          {photo ? (
            <button
              className="myPortrait"
              aria-label="Edit profile picture"
              disabled={pending}
              onClick={() => photo(name)}
            >
              {picture}
              <span>
                <Camera />
              </span>
            </button>
          ) : (
            picture
          )}
          <strong>{me.name}</strong>
          {me.handle && (
            <>
              <span>@{me.handle}</span>
              <button
                className="myPublic"
                disabled={pending}
                onClick={() => view(name)}
              >
                {preview ? "Preview my profile" : "View public profile"}{" "}
                <ChevronRight />
              </button>
            </>
          )}
        </div>
        <form
          className="myEdit"
          hidden={expanded}
          onSubmit={(e) => {
            e.preventDefault();
            if (!pending && changed) {
              setName(clean);
              save(clean);
            }
          }}
        >
          <label>
            Username
            <input
              name="handle"
              readOnly
              title="Login usernames are permanent"
              value={me.handle || ""}
              pattern="[A-Za-z0-9_]{3,20}"
              maxLength={20}
              required
              autoComplete="username"
            />
            <LockKeyhole aria-label="Permanent username" />
          </label>
          <label>
            Display name
            <input
              name="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              readOnly={pending}
              autoComplete="nickname"
              enterKeyHint="done"
              required
              maxLength={30}
            />
          </label>
          <button
            aria-live="polite"
            className="btn"
            disabled={pending || !changed}
          >
            {saved && !changed ? "Profile saved." : "Save profile"}
          </button>
        </form>
        {loadStats && (
          <div className="myRecord">
            <button
              className="myRow"
              aria-expanded={expanded}
              aria-controls="my-stats"
              onClick={() => {
                if (!expanded && stats === undefined) loadStats();
                setExpanded(!expanded);
              }}
              disabled={pending && !expanded}
            >
              <ChartNoAxesColumn />
              Player statistics
              <ChevronDown />
            </button>
            {expanded &&
              (stats !== undefined ? (
                <><div className="achievementCategories"><button aria-pressed={!records} onClick={()=>setRecords(false)}>Statistics</button><button aria-pressed={records} onClick={()=>setRecords(true)}>Personal records</button></div>{records?<PersonalRecords stats={stats}/>:<ProfileStatistics stats={stats}/>}</>
              ) : pending ? (
                <p role="status">Loading…</p>
              ) : (
                <button className="ghost" onClick={loadStats}>
                  Retry
                </button>
              ))}
          </div>
        )}
      </div>
      <div
        role="tabpanel"
        aria-labelledby="tab-Account"
        id="panel-Account"
        hidden={!account}
        className="myAccount"
      >
        <div className="myAccountInfo" hidden={!!security}>
          <div className="myRow">
            <UserRound />
            Signed in as<b>@{me.handle}</b>
          </div>
          {email && !email.toLowerCase().endsWith(".invalid") && (
            <div className="myRow">
              <Mail />
              Email<b>{email}</b>
            </div>
          )}
        </div>
        <button
          className="myRow"
          hidden={security === "recovery"}
          aria-expanded={security === "password"}
          onClick={() => setSecurity(security ? null : "password")}
        >
          <KeyRound />
          Change password
          <ChevronDown />
        </button>
        {security === "password" && (
          <form
            className="myEdit"
            onSubmit={(e) => {
              e.preventDefault();
              changePassword(e.currentTarget);
            }}
          >
            <label>New password{passwordInput}</label>
            <button className="btn" disabled={working}>
              Update password
            </button>
          </form>
        )}
        <button
          className="myRow"
          hidden={security === "password"}
          aria-expanded={security === "recovery"}
          onClick={() => setSecurity(security ? null : "recovery")}
        >
          <Mail />
          Recovery email
          <ChevronDown />
        </button>
        {security === "recovery" && (
          <RecoveryForm
            mode="link"
            accessToken={token}
            onStatus={onRecoveryStatus}
            exit={() => setSecurity(null)}
            exitLabel="Done"
          />
        )}
        <button hidden={!!security} className="mySignOut" onClick={logout}>
          <LogOut />
          Sign out
        </button>
      </div>
    </section>
  );
}
