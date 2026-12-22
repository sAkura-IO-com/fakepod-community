import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toast } from "@heroui/react";

import { Toaster as SonnerToaster } from "@/components/ui/sonner";

import "./globals.css";
import { AuthDialogProvider } from "@/components/auth-dialog";
import { PwaRegister } from "@/components/pwa-register";
import { ThemeProvider } from "@/components/theme-provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FAKE POD NANO 社区",
  description: "FAKE POD NANO 固件分享与在线烧录",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-background text-foreground">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <AuthDialogProvider
            githubEnabled={Boolean(
              process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET,
            )}
            giteeEnabled={Boolean(
              process.env.GITEE_CLIENT_ID && process.env.GITEE_CLIENT_SECRET,
            )}
          >
            {children}
          </AuthDialogProvider>
          <Toast.Provider placement="top" />
          <SonnerToaster />
          <PwaRegister />
        </ThemeProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
