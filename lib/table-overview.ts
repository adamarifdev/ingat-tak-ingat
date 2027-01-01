import { rank } from "./cards";
import type { Board } from "./engine";

// Stable across presence and score updates, unique to this private draw.
export function rivalPowerDraw(
  board: Pick<Board, "phase" | "actor" | "fromStock" | "held" | "gameId" | "last">,
  self: string,
) {
  if (board.phase !== "held" || board.actor !== self || !board.fromStock || !board.held) return;
  const value = rank(board.held);
  if (value === "8" || value === "J") return [board.gameId, self, board.last?.id, board.held].join(":");
}

// Board order follows the engine's turn order. Rotate it so seat zero is south.
export function seatedPlayers<T extends { id: string }>(players: T[], self: string) {
  const start = players.findIndex(p => p.id === self);
  return start > 0 ? [...players.slice(start), ...players.slice(0, start)] : players;
}

export function hiddenSlots(cards: (string | null)[]): ("?" | null)[] {
  return cards.map(c => c ? "?" : null);
}

// Keep the original four memory positions and interior gaps. Extra slots
// are temporary: a matched fifth/sixth card must not leave a numbered ghost.
export function visibleCardSlots<T>(cards: (T|null)[]): (T|null)[] {
  let end=cards.length;
  while(end>4 && cards[end-1]===null)end--;
  return cards.slice(0,end);
}

// All dimensions are relative to a 1600 x 1000 playing surface. The felt is
// circular. Give upright nameplates extra room outside its left and right rail.
export function tableLayout(count: number) {
  // Slightly tighten the arcs across the top and bottom of crowded tables
  // to leave enough vertical space at the sides. Mirror across the centre.
  const arc = count === 13 ? [0, 25, 56, 83, 109, 139, 166]
    : count === 12 ? [0, 28, 63, 90, 117, 152, 180]
    : undefined;
  const height = count <= 6 ? 222 : count <= 8 ? 214 : count <= 10 ? 180 : 158;
  const width = height * 1.58;
  const rx = count <= 6 ? 508 : count <= 10 ? 572 : 645;
  const ry = 492 - height / 2;
  const seats = Array.from({ length: count }, (_, i) => {
    const angle = arc
      ? arc[Math.min(i, count - i)] * Math.PI / 180 * (i > count / 2 ? -1 : 1)
      : (2 * Math.PI * i) / count;
    return { x: -Math.sin(angle) * rx, y: Math.cos(angle) * ry };
  });
  return { seats, width, height };
}

// Fit every original index, including holes, in a row-major grid. Maximize
// the size of each individual card instead of shrinking every player's hand.
export function slotGrid(count: number, width = 1.46, height = .56) {
  let size = 0, columns = 1;
  for (let n = 1; n <= count; n++) {
    const candidate = Math.min(width / (1.12 * n), height / (1.5 * Math.ceil(count / n)));
    if (candidate > size) {
      size = candidate;
      columns = n;
    }
  }
  return { columns, size };
}

// Half of the rail, clockwise from south, measured in percent from centre.
// Mirror the west side to preserve the engine's turn order. The deal intro
// uses its own circular coordinate system above.
type Rail = {
  width: number;
  height: number;
  west: [number, number][];
};
const rails: Record<number, Rail> = {
  2: { width: 33, height: 26, west: [[0,36],[0,-36]] },
  3: { width: 32, height: 26, west: [[0,36],[33,-23]] },
  4: { width: 30, height: 26, west: [[0,36],[34,0],[0,-36]] },
  5: { width: 28, height: 25, west: [[0,36],[35,10],[20,-35.5]] },
  6: { width: 28, height: 25, west: [[0,36],[34,17],[34,-17],[0,-36]] },
  7: { width: 27, height: 24, west: [[0,37],[31,25],[36,-4],[17,-35]] },
  8: { width: 26, height: 23, west: [[0,37],[31,26],[36,0],[31,-26],[0,-37]] },
  9: { width: 23, height: 22, west: [[0,38],[28,30],[38,5],[36,-19],[13,-37]] },
  10: { width: 23, height: 21, west: [[0,38],[25,33],[38,11.5],[38,-11.5],[25,-33],[0,-38]] },
  11: { width: 22, height: 20, west: [[0,38],[24,34],[38,12],[38,-10],[34,-31],[11.5,-38]] },
  12: { width: 19, height: 20, west: [[0,39],[20,35],[39.5,22],[40,0],[39.5,-22],[20,-35],[0,-39]] },
  13: { width: 19, height: 20, west: [[0,39],[20,35],[39.5,28],[40,6.5],[40,-15],[30,-36],[10,-39]] },
};

export function overviewLayout(count:number){
  const {width,height,west}=rails[count] ?? rails[2];
  const seats=Array.from({length:count},(_,i)=>{
    const [x,y]=west[Math.min(i,count-i)];
    // Use the same 1600 x 1000 units as the existing camera zoom.
    return {x:x===0?0:(i>count/2?16:-16)*x,y:y*10};
  });
  return {seats,width,height};
}
