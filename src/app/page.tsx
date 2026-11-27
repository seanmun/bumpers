import Link from "next/link";
import { ShareButton } from "@/components/ShareButton";

const GAMES = [
  {
    href: "/golf",
    name: "Golf",
    tag: "18 holes · par 72",
    blurb: "Clear each rack in as few shots as you can. Stay out of the water and the sand pocket.",
  },
  {
    href: "/run-out",
    name: "Rocket Run-Out",
    tag: "9 balls · 5 racks",
    blurb: "Break, pick solids or stripes, run them out and sink the 8 last. Up to 200 points a rack.",
  },
  {
    href: "/run-out-pro",
    name: "Rocket Run-Out Pro",
    tag: "11 balls · 5 racks",
    blurb: "The tour format. Five of each suit and the 8. Longer runs, same 200-point ceiling.",
  },
];

export default function Home() {
  return (
    <main className="home">
      <div className="eyebrow">Pool games for one</div>
      <h1>Bumpers</h1>
      <p className="lede">Pick a game.</p>
      <div className="games">
        {GAMES.map((g) => (
          <Link key={g.href} href={g.href} className="game">
            <span className="tag">{g.tag}</span>
            <strong>{g.name}</strong>
            <span>{g.blurb}</span>
          </Link>
        ))}
      </div>
      <ShareButton className="share" label="Share with a friend" text="Pool games you can play in your browser." />
      <p className="credit">Rocket Run-Out© is a format created by Rodney &ldquo;Rocket&rdquo; Morris.</p>
    </main>
  );
}
