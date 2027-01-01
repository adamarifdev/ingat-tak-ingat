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
