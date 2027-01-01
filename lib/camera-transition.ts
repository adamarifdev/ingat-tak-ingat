// Closing has its own forward-running timeline: it settles gently rather
// than reversing the opening ease-out curve into a fast finish.
export const CLOSE_CAMERA_MS=400;
export const CLOSE_CAMERA_EASE="cubic-bezier(.22,.61,.36,1)";
export const CLOSE_HAND_REVEAL=[{opacity:0,offset:0},{opacity:0,offset:.82},{opacity:1,offset:1}];
export function closingCardFrames(seat:string,hand:string) {
 return [
  {transform:seat,opacity:1,offset:0},
  {transform:hand,opacity:1,offset:.82},
  {transform:hand,opacity:0,offset:1},
 ];
}

// The clipped game stage is smaller than the phone screen. Keep the rail
// and seats at their measured positions. Only the cards travel between views.
export function cameraLayers(opening: boolean) {
  const outgoing = [
    { opacity: 1, offset: 0 },
    { opacity: 0, offset: .34 },
    { opacity: 0, offset: 1 },
  ];
  const incoming = [
    { opacity: 0, offset: 0 },
    { opacity: 0, offset: .34 },
    { opacity: 1, offset: .82 },
    { opacity: 1, offset: 1 },
  ];
  // The felt can appear under the departing hand, but never show two sets
  // of piles, player names or turn announcements at once.
  const felt = opening
    ? [{ opacity: 0, offset: 0 }, { opacity: 1, offset: .68 }, { opacity: 1, offset: 1 }]
    : [{ opacity: 1, offset: 0 }, { opacity: 0, offset: .6 }, { opacity: 0, offset: 1 }];
  return { hand: opening ? outgoing : incoming, table: opening ? incoming : outgoing, felt };
}

const SEAT_LANDING = .9;
// Make the real backs opaque underneath the landed copies first. Fading
// both at the same time lets the felt show through on slow displays.
const SEAT_READY = .96;
export const SEAT_REVEAL = [
  { opacity: 0, offset: 0 },
  { opacity: 0, offset: SEAT_LANDING },
  { opacity: 1, offset: SEAT_READY },
  { opacity: 1, offset: 1 },
];

export function openingCardFrames(hand: string, seat: string) {
  return [
    { transform: hand, opacity: 1, offset: 0 },
    { transform: seat, opacity: 1, offset: SEAT_LANDING },
    { transform: seat, opacity: 1, offset: SEAT_READY },
    { transform: seat, opacity: 0, offset: 1 },
  ];
}
