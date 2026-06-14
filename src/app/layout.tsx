import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "نظام إدارة المراكز الطبية",
  description: "منصة احترافية لإدارة المراكز والعيادات والتقارير الشهرية.",
  icons: {
    icon: [{ url: "/aleppo-eagle.png", type: "image/png" }],
    shortcut: "/aleppo-eagle.png",
    apple: "/aleppo-eagle.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        {children}
        <div
          className="fixed bottom-3 left-1/2 z-50 -translate-x-1/2 rounded-full border border-slate-200/80 bg-white/90 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur-sm"
          aria-label="علامة مبرمج النظام"
        >
          مبرمج النظام م. محمد شعبان ريمه
        </div>
      </body>
    </html>
  );
}
