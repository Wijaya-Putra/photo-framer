// Every font the app loads through next/font, shared by the layout and the Caption font control.
import { Dancing_Script, JetBrains_Mono, Noto_Sans_JP, Playfair_Display } from "next/font/google";

export const notoSansJP = Noto_Sans_JP({ subsets: ["latin"], variable: "--font-noto-sans-jp" });
export const playfairDisplay = Playfair_Display({ subsets: ["latin"], variable: "--font-heading" });
// Only a Caption uses these two, so they load when the worker asks for them, not with the page.
const jetBrainsMono = JetBrains_Mono({ subsets: ["latin"], preload: false });
const dancingScript = Dancing_Script({ subsets: ["latin"], preload: false });

export const CAPTION_FONTS = {
  sans: { label: "Sans-serif", font: notoSansJP },
  serif: { label: "Serif", font: playfairDisplay },
  mono: { label: "Monospace", font: jetBrainsMono },
  script: { label: "Script", font: dancingScript },
} as const;
export type CaptionFont = keyof typeof CAPTION_FONTS;

/** The Caption font choices, in the form the Select takes. */
export const CAPTION_FONT_ITEMS = (Object.keys(CAPTION_FONTS) as CaptionFont[]).map((value) => ({
  value,
  label: CAPTION_FONTS[value].label,
}));
