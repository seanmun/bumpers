import type { Metadata } from "next";
import { RunOutLoader } from "@/components/GameLoader";

export const metadata: Metadata = { title: "Rocket Run-Out Pro" };

export default function Page() {
  return <RunOutLoader variant="rro11" />;
}
