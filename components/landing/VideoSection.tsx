"use client";

import { Play } from "lucide-react";
import { useState } from "react";
import { landingFacts } from "@/lib/landingFacts";
import { useText } from "@/lib/language-context";

/** The player address of a YouTube or Vimeo page. Null means a video file. */
export function embedAddress(address: string): string | null {
  const youtube = address.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}?autoplay=1&rel=0`;
  const vimeo = address.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return vimeo ? `https://player.vimeo.com/video/${vimeo[1]}?autoplay=1` : null;
}

/** The explaining video in "Our solution". `children` is the still picture: the poster, or all there is until `solutionVideo` has an address. */
export default function VideoSection({ address = landingFacts.solutionVideo, children }: { address?: string | null; children?: React.ReactNode }) {
  const tx = useText();
  const [playing, setPlaying] = useState(false);
  if (!address) return children;
  const title = tx("What ARQAU is, in one minute", "Что такое ARQAU, за одну минуту");
  const embed = embedAddress(address);
  return (
    <div id="video" className="relative aspect-video overflow-hidden rounded-[24px] bg-near-black">
      {playing ? (
        embed
          ? <iframe src={embed} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="absolute inset-0 h-full w-full" />
          : <video src={address} aria-label={title} controls autoPlay playsInline className="absolute inset-0 h-full w-full" />
      ) : (
        <>
          <div aria-hidden="true" className="absolute inset-0 opacity-45">{children}</div>
          <button type="button" onClick={() => setPlaying(true)} className="absolute inset-0 grid w-full cursor-pointer place-items-center focus-visible:!-outline-offset-4">
            <span className="btn-primary"><Play size={18} fill="currentColor" aria-hidden="true" />{tx("Watch the video", "Смотреть видео")}</span>
          </button>
        </>
      )}
    </div>
  );
}
