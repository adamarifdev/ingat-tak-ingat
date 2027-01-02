import {connection} from "next/server";
import "./style.css";
import "./materials.css";
import "./table-overview.css";
import "./results.css";
import "./collection.css";
import "./party-lobby.css";
export const metadata = {
  title: "Ingat Tak Ingat",
  description:
    "A Malaysian memory card game for friends. Remember your cards and outplay the table.",
  manifest: "/manifest.webmanifest",
  icons: { apple: "/icon-192.png", icon: "/icon-192.png" },
  appleWebApp: { capable: true, title: "Ingat Tak Ingat", statusBarStyle: "default" as const },
};
export const viewport = { themeColor: "#234837", viewportFit: "cover" };
export default async function Layout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
