// Every font the app loads through next/font, shared by the layout and the Font control.
import { Dancing_Script, JetBrains_Mono, Klee_One, Noto_Sans_JP, Noto_Serif_JP, Playfair_Display, Zen_Maru_Gothic } from "next/font/google";

export const notoSansJP = Noto_Sans_JP({ subsets: ["latin"], variable: "--font-noto-sans-jp" });
export const playfairDisplay = Playfair_Display({ subsets: ["latin"], variable: "--font-heading" });
// Only the Framed Photo uses these, so they load when the worker asks for them, not with the page.
const jetBrainsMono = JetBrains_Mono({ subsets: ["latin"], preload: false });
const dancingScript = Dancing_Script({ subsets: ["latin"], preload: false });
// Japanese fonts: the stylesheet splits each into many unicode-range parts; the browser and worker fetch only the parts the text uses.
const notoSerifJP = Noto_Serif_JP({ subsets: ["latin"], preload: false });
const zenMaruGothic = Zen_Maru_Gothic({ weight: ["400", "700"], subsets: ["latin"], preload: false });
const kleeOne = Klee_One({ weight: ["400", "600"], subsets: ["latin"], preload: false });

export const FONTS = {
  sans: { label: "Sans-serif", font: notoSansJP },
  serif: { label: "Serif", font: playfairDisplay },
  mono: { label: "Monospace", font: jetBrainsMono },
  script: { label: "Script", font: dancingScript },
  serifJP: { label: "Noto Serif JP", font: notoSerifJP },
  maruGothic: { label: "Zen Maru Gothic", font: zenMaruGothic },
  klee: { label: "Klee One", font: kleeOne },
} as const;
export type Font = keyof typeof FONTS;

/** The Font choices, in the form the Select takes. */
export const FONT_ITEMS = (Object.keys(FONTS) as Font[]).map((value) => ({
  value,
  label: FONTS[value].label,
}));
