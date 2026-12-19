import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { HomeScrollReset } from "@/components/layout/home-scroll-reset";
import { AuthSessionProvider } from "@/lib/auth-session";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Global SMS Management Platform",
  description:
    "A focused platform concept for preparing and monitoring international business SMS with destination-specific requirements in view.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <AuthSessionProvider>
          <HomeScrollReset />
          {children}
        </AuthSessionProvider>
      </body>
    </html>
  );
}
