import "@fontsource-variable/nunito";
import "@fontsource/fredoka/latin-700.css";
import "./style.css";
export const metadata = {
  title: "Ingat Tak Ingat",
  description:
    "A Malaysian memory card game for friends. Remember your cards and outplay the table.",
  manifest: "/manifest.webmanifest",
  icons: { apple: "/icon-192.png", icon: "/icon-192.png" },
  appleWebApp: { capable: true, title: "Ingat Tak Ingat" },
};
export const viewport = { themeColor: "#073d34", viewportFit: "cover" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
