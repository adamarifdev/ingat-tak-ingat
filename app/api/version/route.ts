import { GAME_BUILD } from "../../../lib/game-version";
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({ build: GAME_BUILD }, { headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" } });
}
