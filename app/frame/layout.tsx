import type { Metadata } from "next";

// The tool page is a client component, so its metadata lives here.
export const metadata: Metadata = { title: "Frame your photos" };

export default function FrameLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
