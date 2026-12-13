import Link from "next/link";
import { FeaturedCardImage } from "./featured-card";
import { CARD_COLORS, CARD_STYLES, withCardOptions, type CardColorId } from "@/lib/share-card/options";

const avatar = (login: string, size = 160) => `https://avatars.githubusercontent.com/${encodeURIComponent(login)}?s=${size}`;
const COLORS = Object.keys(CARD_COLORS) as CardColorId[];

/** Two rows of avatars drifting in opposite directions; each opens that person's wrap. */
function AvatarWall({ logins }: { logins: string[] }) {
  // Repeat so a short list still fills the widest screens, then double for a seamless loop.
  const row = Array.from({ length: Math.max(2, Math.ceil(24 / logins.length)) }, () => logins).flat();
  const rows = [row, [...row].reverse()];
  return (
    <div className="flex flex-col gap-4 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)] py-2">
      {rows.map((people, r) => (
        <div key={r} className={`flex w-max gap-4 hover:[animation-play-state:paused] ${r === 0 ? "marquee" : "marquee-reverse"}`}>
          {[...people, ...people].map((login, i) => (
            <Link
              key={`${login}-${i}`}
              href={`/u/${login}`}
              title={`@${login}`}
              aria-label={`@${login}'s wrap`}
              aria-hidden={i >= people.length ? true : undefined}
              tabIndex={i >= people.length ? -1 : undefined}
              className="shrink-0 rounded-full ring-2 ring-white/20 transition hover:scale-110 hover:ring-vermilion"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={avatar(login)}
                alt=""
                width={72}
                height={72}
                loading="lazy"
                className="size-16 rounded-full bg-white/10 sm:size-[72px]"
              />
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}

/** The landing's showcase: friends of the deployment, wrapped from public data. */
export function Featured({ logins }: { logins: string[] }) {
  if (logins.length === 0) return null;
  const cards = logins.slice(0, 6);
  return (
    <section aria-labelledby="featured" className="overflow-hidden bg-ink py-16 text-paper sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <p className="font-mono text-xs font-bold tracking-widest text-sun">FEATURED</p>
        <h2 id="featured" className="display mt-2 text-[clamp(40px,6vw,72px)]">
          Developers, wrapped
        </h2>
        <p className="mt-2 max-w-xl text-paper/70">Their year in code, from public GitHub activity. Tap anyone to watch the full story.</p>
      </div>

      <div className="mt-8">
        <AvatarWall logins={logins} />
      </div>

      <ul className="mx-auto mt-10 flex max-w-6xl snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-4 sm:px-6 lg:grid lg:grid-cols-3 lg:overflow-visible">
        {cards.map((login, i) => {
          const style = CARD_STYLES[i % CARD_STYLES.length].id;
          const color = COLORS[(i * 2) % COLORS.length];
          return (
            <li key={login} className="w-[78%] shrink-0 snap-center sm:w-[46%] lg:w-auto">
              <Link href={`/u/${login}`} className="group block">
                <div className="aspect-[4/5] overflow-hidden rounded-3xl bg-white/5 ring-1 ring-white/10 transition duration-300 group-hover:-translate-y-1.5 group-hover:rotate-[-1deg]">
                  <FeaturedCardImage
                    src={withCardOptions(`/api/card/u/${login}`, style, color)}
                    login={login}
                    avatar={avatar(login, 240)}
                    bg={CARD_COLORS[color].bg}
                    fg={CARD_COLORS[color].fg}
                  />
                </div>
                <div className="mt-3 flex items-center gap-2 font-mono text-sm text-paper/80">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={avatar(login, 48)} alt="" width={24} height={24} className="size-6 rounded-full" />@{login}
                  <span className="ml-auto text-xs text-paper/50 transition group-hover:text-sun">watch →</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
