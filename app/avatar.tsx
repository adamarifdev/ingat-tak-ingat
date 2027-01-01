import type { Profile } from "../lib/cards";

export function Avatar({
  p,
  localOnly = false,
}: {
  p: Pick<Profile, "name" | "avatar">;
  localOnly?: boolean;
}) {
  // Don't download off-page profile photos when opening the table.
  return p.avatar && (!localOnly || p.avatar.startsWith("data:")) ? (
    <img
      className="avatar"
      src={p.avatar}
      referrerPolicy="no-referrer"
      alt=""
    />
  ) : (
    <span className="avatar">{p.name.slice(0, 2).toUpperCase()}</span>
  );
}
