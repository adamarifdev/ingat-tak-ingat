import type { Profile } from "./cards";

// Only call with the result of the authenticated home/profile RPC. The database
// enforces unique, immutable handles. Display names and request fields don't count.
export function withPracticeAccess<T extends { me?: Profile }>(data: T) {
  if (!data.me?.id || data.me.handle !== "mada") return data;
  return {
    ...data,
    me: {
      ...data.me,
      practiceBots: [
        "Amir",
        "Sofia",
        "Faris",
        "Mia",
        "Daniel",
        "Aisha",
        "Zara",
        "Adam",
        "Hana",
        "Hafiz",
        "Nadia",
        "Ray",
      ],
    },
  };
}
