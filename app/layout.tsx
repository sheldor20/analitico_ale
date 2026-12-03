import type { Metadata } from "next";
import "./globals.css";
import "./portal.css";
export const metadata: Metadata = {
  metadataBase: new URL("https://analitico-ale.vercel.app"),
  title: "Sicoob | Gestão Comercial",
  description:
    "Acompanhamento comercial Sicoob: centrais, cooperativas, PAs, metas e produção realizada.",
  icons: { icon: "/brand/sicoob-icon.svg" },
  openGraph: { images: ["/brand/sicoob-social.png"] },
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
