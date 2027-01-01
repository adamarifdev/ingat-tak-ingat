import { ListOrdered, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { Board } from "../lib/engine";

type Player = Pick<Board["players"][number], "id" | "name" | "total" | "turns">;
type Props = { players: Player[]; id: string; game: number; games: number };

// Rank completed games only. Equal totals share a place, just like set results.
export function rankedPlayers(players: Player[]) {
  let rank = 0;
  return [...players]
    .sort((a, b) => a.total - b.total)
    .map(({ id, name, total, turns }, i, sorted) => {
      if (!i || total !== sorted[i - 1].total) rank++;
      return { id, name, total, turns, rank };
    });
}

export function StandingsRows({ players, id }: Pick<Props, "players" | "id">) {
  const ranked = rankedPlayers(players);
  const split =
    ranked.length > 7 ? Math.ceil(ranked.length / 2) : ranked.length;
  const groups = [ranked.slice(0, split), ranked.slice(split)].filter(
    (group) => group.length,
  );
  return (
    <div className="standingsLists">
      {groups.map((group, index) => (
        <table
          key={index}
          aria-label={index ? "Standings continued" : "Current standings"}
        >
          <thead>
            <tr>
              <th scope="col" aria-label="Rank">
                #
              </th>
              <th scope="col">Player</th>
              <th scope="col">Set pts</th>
              <th scope="col">Turns</th>
            </tr>
          </thead>
          <tbody>
            {group.map((player) => (
              <tr key={player.id} data-self={player.id === id || undefined}>
                <td>{player.rank}</td>
                <th scope="row">{player.id === id ? "You" : player.name}</th>
                <td>{player.total}</td>
                <td>{player.turns}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

function StandingsDialog({
  dismiss,
  ...props
}: Props & { dismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const portrait = matchMedia("(orientation: portrait)");
    portrait.addEventListener("change", dismiss);
    return () => {
      portrait.removeEventListener("change", dismiss);
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="setStandings"
      aria-labelledby="standingsTitle"
      onCancel={dismiss}
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <section>
        <div className="standingsHeading">
          <h2 id="standingsTitle">Standings</h2>
          <span>
            Game {props.game} of {props.games}
          </span>
          <button type="button" aria-label="Close standings" onClick={dismiss}>
            <X />
          </button>
        </div>
        <StandingsRows {...props} />
      </section>
    </dialog>
  );
}

export function StandingsButton({
  disabled,
  ...props
}: Props & { disabled: boolean }) {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  return (
    <>
      <button
        className="standingsButton"
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-label="Standings"
        title="Standings"
        onClick={() => setOpen(true)}
      >
        <ListOrdered aria-hidden="true" />
        <span>Standings</span>
      </button>
      {open && !disabled && (
        <StandingsDialog {...props} dismiss={() => setOpen(false)} />
      )}
    </>
  );
}
