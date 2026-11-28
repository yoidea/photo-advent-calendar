import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "写真アドベントカレンダー",
  description: "招待メンバーで写真を共有するアドベントカレンダー。",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ja"><body>{children}</body></html>;
}
