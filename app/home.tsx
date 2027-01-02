import {
  BookOpen, FlaskConical, History, KeyRound, Medal, Palette, Plus, Settings2, Trophy, Users,
} from "lucide-react";
import type { Profile } from "../lib/cards";
import { playerTitles } from "../lib/cosmetics";
import { Avatar } from "./avatar";
import { TitleMark } from "./insignia";

type Navigate = (page: string) => void;

export function HomeProfile({ player, title, open }: {
  player: Profile;
  title: string;
  open: Navigate;
}) {
  const equipped = playerTitles.find(item => item.id === title) ?? playerTitles[0];
  return (
    <button type="button" className="homeProfile" onClick={() => open("My profile")}
      aria-label={`My profile, @${player.handle}, ${equipped.name}`}>
      <Avatar p={player} />
      <span className="homeIdentity">
        <strong>@{player.handle}</strong>
        <TitleMark compact item={equipped} />
      </span>
    </button>
  );
}

const destinations = [
  { label: "Leaderboard", Icon: Trophy, page: "Global leaderboard" },
  { label: "Achievements", Icon: Medal },
  { label: "Friends", Icon: Users, regularOnly: true },
  { label: "Game history", Icon: History, regularOnly: true },
  { label: "Collection", Icon: Palette },
  { label: "How to play", Icon: BookOpen },
];

type HomeProps = {
  waiting: boolean;
  mode: "regular" | "unranked" | "private";
  pending: boolean;
  restarting: boolean;
  notifications: number;
  open: Navigate;
  create: () => void;
};

export function HomeMenu({ waiting, mode, pending, restarting, notifications, open, create }: HomeProps) {
  return (
    <section className={"welcome homeMenu" + (waiting ? " startupPreview" : "")} inert={waiting} aria-busy={waiting}>
      <div className="homePlay">
        <img src="/mascot-vintage-6f6bed43.webp" width={520} height={330} className="cat mascotArt" alt="" />
        <h1>Ingat <em>Tak</em> Ingat</h1>
        <div className="homeActions">
          {mode !== "regular" && (
            <button type="button" className="btn homePractice" disabled={pending || restarting}
              onClick={() => open("Private test")}>
              <FlaskConical aria-hidden /> Private Test
            </button>
          )}
          {mode !== "private" && <>
            <button type="button" className="btn" disabled={pending} onClick={create}>
              <Plus aria-hidden /> Create party
            </button>
            <button type="button" className="btn light" onClick={() => open("Join party")}>
              <KeyRound aria-hidden /> Join party
            </button>
          </>}
        </div>
      </div>
      <div className="homeBrowse">
        <nav aria-label="Game menu">
          {destinations.map(({ label, Icon, page, regularOnly }) => {
            if (regularOnly && mode !== "regular") return null;
            const unread = label === "Friends" && notifications > 0;
            return (
              <button key={label} type="button" onClick={() => open(page ?? label)}
                aria-label={unread ? `Friends, ${notifications} new requests or invitations` : undefined}>
                <Icon aria-hidden />
                <span>{label}</span>
                {unread && <span className="homeUnread" aria-hidden>{notifications > 99 ? "99+" : notifications}</span>}
              </button>
            );
          })}
        </nav>
        <button type="button" className="homeSettings" onClick={() => open("Settings")}>
          <Settings2 aria-hidden /> Settings
        </button>
      </div>
    </section>
  );
}
