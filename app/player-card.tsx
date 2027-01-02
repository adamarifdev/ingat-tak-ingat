"use client";
import { useState } from "react";
import { achievements } from "../lib/achievements";
import { cardBacks, tableThemes, playerTitles } from "../lib/cosmetics";
import type { PlayerCard } from "../lib/player-card";
import { TitleMark, MedalArt } from "./insignia";
import { Paged } from "./viewport";
import {Avatar} from "./avatar";
import {recordRows,timePlayed} from "../lib/activity";
export function PlayerProfile({
  profile,
  onlyBadges = false,
}: {
  profile: PlayerCard;
  onlyBadges?: boolean;
}) {
  const [tab, setTab] = useState("overview");
  const earned = profile.badges;
  const stats = profile.stats;
  const title = playerTitles.find((x) => x.id === profile.appearance.title);
  return (
    <div className="publicPlayerCard">
      <div className="playerCardHero">
        <Avatar p={{name:profile.name,avatar:profile.avatar||""}}/>
        <div>
          <b>{profile.name}</b>
          <small>
            @{profile.handle} {title && <TitleMark item={title} compact />}
          </small>
        </div>
        <span className="badge">
          {earned.length}/{achievements.length}
        </span>
      </div>
      {!onlyBadges && (
        <div className="friendTabs">
          {["overview", "records", "badges", "history"].map((x) => (
            <button key={x} aria-pressed={tab === x} onClick={() => setTab(x)}>
              {x === "overview"
                ? "Overview"
                : x === "badges"
                  ? "Achievements"
                  : x==="records"?"Records":"History"}
            </button>
          ))}
        </div>
      )}
      {!onlyBadges && tab === "overview" && (
        <>
          <div className="stats">
            {[
              ["Games", stats.games],
              ["Wins", stats.wins],
              ["Win rate", stats.winRate + "%"],
              ["Best streak", stats.longest],
              ["Matches", stats.hits],
              ["Time played", timePlayed(stats.playSeconds??0)],
            ].map(([label, n]) => (
              <div key={label}>
                <strong>{n}</strong>
                {label}
              </div>
            ))}
          </div>
          <div className="profileLook">
            <span
              data-back={profile.appearance.back}
              className="cosmeticPreview"
            >
              <span className="card hiddenCard">
                <b />
              </span>
            </span>
            <div>
              <b>
                {cardBacks.find((x) => x.id === profile.appearance.back)?.name}
              </b>
              <small>
                {
                  tableThemes.find((x) => x.id === profile.appearance.theme)
                    ?.name
                }
              </small>
            </div>
            <span
              data-theme={profile.appearance.theme}
              className="themePreview"
            />
          </div>
        </>
      )}
      {!onlyBadges&&tab==="records"&&<div className="stats">{recordRows(stats).map(([label,value])=><div key={label}><strong>{value}</strong>{label}</div>)}</div>}
      {(onlyBadges || tab === "badges") && (
        <Paged
          label="Achievements"
          perPage={onlyBadges ? 4 : 2}
          items={achievements.map((a) => (
            <div
              className={
                "achievementLine " +
                (earned.includes(a.id) ? "earned" : "locked")
              }
              key={a.id}
            >
              <span className="achievementIcon" aria-hidden>
                <MedalArt id={a.id} />
              </span>
              <div>
                <b>{a.name}</b>
                <small>{a.description}</small>
                <small>{earned.includes(a.id) ? "Unlocked" : "Locked"}</small>
              </div>
            </div>
          ))}
        />
      )}
      {!onlyBadges &&
        tab === "history" &&
        (profile.history.length ? (
          <Paged
            label="Recent rounds"
            perPage={3}
            items={profile.history.map((h) => (
              <div className="history" key={h.game}>
                <b>
                  #{h.place} · {h.score} points
                </b>
                <p>
                  {new Date(h.ended).toLocaleDateString()} · Round {h.n} · Total{" "}
                  {h.total}
                </p>
              </div>
            ))}
          />
        ) : (
          <p>No completed online rounds yet.</p>
        ))}
    </div>
  );
}
