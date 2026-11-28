import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Merry Memories | 思い出を贈るアドベントカレンダー",
  description: "大切な人と、クリスマスまでの24日間に一枚ずつ思い出を贈ろう。招待した人だけのフォトアドベントカレンダー。",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ja"><body>{children}</body></html>;
}
