// Keep the completed deal on screen before easing into memorization.
const TABLE_HOLD_MS = 1000;
export const DEAL_CAMERA = {
  duration: 640,
  easing: "cubic-bezier(.4,0,.28,1)",
};

// Server seat zero starts every pass. The display may be rotated so that
// the viewer is at the bottom, but all viewers see the same dealing order.
export function dealPlan(count: number, firstSeat: number, game: number) {
  const interval =
    count <= 5
      ? 140
      : count <= 7
        ? 120
        : count <= 9
          ? 105
          : count === 10
            ? 96
            : 90;
  const gap = game === 1 ? interval : Math.max(90, Math.round(interval * 0.8));
  const lead = game === 1 ? 210 : 110;
  const travel = game === 1 ? 340 : 290;
  const settle = 110;
  const duration = travel + settle;
  const flights = Array.from({ length: count * 4 }, (_, step) => ({
    seat: (firstSeat + step) % count,
    slot: Math.floor(step / count),
    delay: lead + step * gap,
    endPass: (step + 1) % count === 0,
  }));
  return {
    flights,
    duration,
    travel,
    end: flights[flights.length - 1].delay + duration + TABLE_HOLD_MS,
  };
}

// A layout change can happen mid-flight, during the hold, or in the zoom.
// Negative delays resume the in-progress animations at their current frame.
export function dealPlayback(
  plan: ReturnType<typeof dealPlan>,
  elapsed: number,
) {
  return {
    flights: plan.flights
      .filter(({ delay }) => delay + plan.duration > elapsed)
      .map((flight) => ({ ...flight, delay: flight.delay - elapsed })),
    deckDelay: -elapsed,
    cameraDelay: plan.end - elapsed,
  };
}

// Each animation runs on its final slot. The transform starts at the
// deck's centre, with a tiny lateral arc, then settles to the identity.
export function dealFrames(
  x: number,
  y: number,
  scale: number,
  landing: number,
): Keyframe[] {
  const distance = Math.hypot(x, y) || 1;
  const curve = Math.min(9, distance * 0.055);
  const tilt = x > 0 ? -7 : 7;
  const pose = (t: number, turn: number, size: number, bend = 0) =>
    `translate3d(${x * (1 - t) - (y * bend) / distance}px,${y * (1 - t) + (x * bend) / distance}px,0) rotate(${turn}deg) scale(${size})`;
  return [
    { offset: 0, opacity: 0, transform: pose(0, 0, scale) },
    {
      offset: 0.035,
      opacity: 1,
      transform: pose(0.04, tilt * 0.24, scale * 0.97),
      easing: "cubic-bezier(.28,.14,.68,.61)",
    },
    {
      offset: landing * 0.45,
      opacity: 1,
      transform: pose(0.55, tilt, 1 + (scale - 1) * 0.45, curve),
      easing: "cubic-bezier(.18,.52,.38,1)",
    },
    {
      offset: landing,
      opacity: 1,
      transform: pose(1, tilt * 0.1, 1.045),
      easing: "ease-out",
    },
    { offset: 1, opacity: 1, transform: pose(1, 0, 1) },
  ];
}

export function dealDepthFrames(
  plan: ReturnType<typeof dealPlan>,
  remaining: number,
): Keyframe[] {
  const initial = remaining + plan.flights.length;
  const depth = (count: number) => `scaleY(${(count - 1) / (initial - 1)})`;
  return [
    { offset: 0, transform: depth(initial) },
    ...plan.flights.map(({ delay }, i) => ({
      offset: delay / plan.end,
      transform: depth(initial - i),
    })),
    {
      offset: (plan.flights.at(-1)!.delay + 80) / plan.end,
      transform: depth(remaining),
    },
    { offset: 1, transform: depth(remaining) },
  ];
}

// The repeat-game shuffle is a local presentation of gathering the old
// deck, discard pile and hands. Six bounded packets represent all cards.
export const RESHUFFLE_MS=1360;
export const SHUFFLE_PACKETS=6;
// Start the 777 ms recording during the split; it ends before the 1360 ms reshuffle.
export const SHUFFLE_SOUND_MS=510;
export function shuffleSoundDelay(shuffle:number,elapsed:number):number|undefined {
  return shuffle > SHUFFLE_SOUND_MS && elapsed >= 0 && elapsed <= SHUFFLE_SOUND_MS ? SHUFFLE_SOUND_MS-elapsed : undefined;
}
export function roundIntroPlan(count:number,firstSeat:number,game:number){
  const plan=dealPlan(count,firstSeat,game);
  const lead=game>1?RESHUFFLE_MS:0;
  return {...plan,flights:plan.flights.map(f=>({...f,delay:f.delay+lead})),end:plan.end+lead,shuffle:lead};
}
export function shufflePacketFrames(index:number,width:number,gathered=false):Keyframe[]{
  // First gather the remaining deck (left), main pile (right) and hands
  // (top/bottom). Then split into two packets, interleave and square up.
  const origins=[[-1.12,0],[1.12,0],[-.95,-1.12],[.95,-1.12],[-.95,1.12],[.95,1.12]];
  const [x,y]=origins[index];
  const side=index%2?1:-1;
  const pose=(a:number,b:number,angle:number)=>`translate3d(${a*width}px,${b*width}px,0) rotate(${angle}deg)`;
  return [
    {offset:0,opacity:1,transform:gathered?pose(0,0,0):pose(x,y,side*8)},
    {offset:.32,opacity:1,transform:pose(side*.12,0,side*3),easing:"ease-in-out"},
    {offset:.52,opacity:1,transform:pose(side*(.62+index*.025),-.02*index,side*12)},
    {offset:.77,opacity:1,transform:pose(side*.09,-.017*index,side*3)},
    {offset:.9,opacity:1,transform:pose(0,0,0)},
    {offset:1,opacity:0,transform:pose(0,0,0)},
  ];
}
