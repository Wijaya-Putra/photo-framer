import { readdirSync } from "node:fs";
import path from "node:path";
import Image from "next/image";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { FeedbackLink } from "@/components/feedback-link";
import { ThemeSwitch } from "@/components/theme-switch";
import { cn } from "@/lib/utils";
import { LANDING } from "./landing-content";

// The page is static, so the folder is read once at build time (and on each request in dev).
const EXAMPLES = readdirSync(path.join(process.cwd(), "public/examples"))
  .filter((name) => /\.(jpe?g|png|webp)$/i.test(name))
  .sort()
  .map((name) => `/examples/${name}`);

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between gap-4 border-b px-4 py-3 lg:px-6">
        <span className="text-lg font-semibold">Photo Framer</span>
        <div className="flex items-center gap-4">
          <ThemeSwitch />
          <FeedbackLink />
        </div>
      </header>

      <main className="flex w-full flex-col items-center gap-8 py-10 text-center lg:py-14">
        <div className="flex max-w-3xl flex-col items-center gap-5 px-4">
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{LANDING.heading}</h1>
          <p className="text-lg text-balance text-muted-foreground sm:text-xl">{LANDING.intro}</p>
        </div>

        <ul className="grid max-w-5xl gap-6 px-4 text-left sm:grid-cols-3">
          {LANDING.features.map((feature) => (
            <li key={feature.title} className="space-y-1">
              <h2 className="font-semibold">{feature.title}</h2>
              <p className="text-muted-foreground">{feature.text}</p>
            </li>
          ))}
        </ul>

        <div className="flex flex-col items-center gap-2 px-4">
          <Link href="/frame" className={cn(buttonVariants({ size: "lg" }), "h-11 px-6 text-base")}>
            {LANDING.button}
          </Link>
          <p className="text-sm text-muted-foreground">{LANDING.buttonNote}</p>
        </div>

        <section aria-label="Examples" className="w-full overflow-hidden pb-4">
          <div className="examples-track flex w-max">
            {[...EXAMPLES, ...EXAMPLES].map((src, i) => (
              // The second copy is only for the loop, so screen readers skip it.
              <Image
                key={i}
                src={src}
                alt={i < EXAMPLES.length ? `${LANDING.exampleAlt} ${i + 1}` : ""}
                aria-hidden={i >= EXAMPLES.length || undefined}
                width={0}
                height={0}
                sizes="(min-width: 640px) 800px, 500px"
                loading="eager"
                className="mr-6 h-[clamp(12rem,35vh,26rem)] w-auto rounded-md shadow-lg"
              />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
