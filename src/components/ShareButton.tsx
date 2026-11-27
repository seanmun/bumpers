"use client";

import { useState } from "react";

/** Share the game link, with the phone's share sheet where there is one, otherwise by copying it. */
export function ShareButton({ text, label = "Share", className }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = window.location.origin;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Bumpers", text, url });
      } else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Share sheet dismissed, or clipboard blocked.
    }
  };
  return (
    <button className={className} onClick={share}>
      {copied ? "Link copied" : label}
    </button>
  );
}
