import type { Metadata } from "next";
import "./globals.css";
import { SettingsProvider } from "@/context/SettingsContext";
import { Toaster } from "@/components/ui/sonner";

export const metadata: Metadata = {
  title: "AgriWeather — Weather intelligence for Kenyan farmers",
  description:
    "Agricultural weather dashboard for Kenya: live Open-Meteo forecasts, Gemini-powered farm advisories, and AI farm-image analysis. Swahili & English.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <SettingsProvider>{children}</SettingsProvider>
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
