import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import { cn } from "@/lib/utils";
import { notoSansJP, playfairDisplay } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Photo Framer", template: "%s | Photo Framer" },
  description:
    "Put your photo in a white frame with the camera details from its EXIF data.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // next-themes sets the theme class on <html> before React hydrates.
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("h-full", "antialiased", notoSansJP.variable,"font-sans-jp", playfairDisplay.variable)}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
