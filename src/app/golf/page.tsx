import type { Metadata } from "next";
import { GolfLoader } from "@/components/GameLoader";

export const metadata: Metadata = { title: "Golf" };

export default function Page() {
  return <GolfLoader />;
}
