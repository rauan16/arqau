"use client";

import { Play } from "lucide-react";
import { useState } from "react";
import { landingFacts } from "@/lib/landingFacts";
import { useText } from "@/lib/language-context";
import { Title } from "./parts";

/** The player address of a YouTube or Vimeo page. Null means a video file. */
export function embedAddress(address: string): string | null {
  const youtube = address.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}?autoplay=1&rel=0`;
  const vimeo = address.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return vimeo ? `https://player.vimeo.com/video/${vimeo[1]}?autoplay=1` : null;
}

/** The project video. The page shows nothing at all until `projectVideo` in lib/landingFacts.ts has an address. */
export default function VideoSection({ address = landingFacts.projectVideo }: { address?: string | null }) {
  const tx = useText();
  const [playing, setPlaying] = useState(false);
  if (!address) return null;
  const title = tx("ARQAU project video", "Видео о проекте ARQAU");
  const embed = embedAddress(address);
  return (
    <section id="video" className="land-section bg-cream">
      <div className="land-wrap">
        <Title className="mb-10" first={tx("The whole story", "Вся история")} second={tx("in one video", "в одном видео")} />
        <div className="relative aspect-video overflow-hidden rounded-[24px] bg-ink">
          {playing ? (
            embed
              ? <iframe src={embed} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="absolute inset-0 h-full w-full" />
              : <video src={address} aria-label={title} controls autoPlay playsInline className="absolute inset-0 h-full w-full" />
          ) : (
            <button type="button" onClick={() => setPlaying(true)} className="absolute inset-0 grid w-full cursor-pointer place-items-center focus-visible:!-outline-offset-4">
              <span className="btn-primary"><Play size={18} fill="currentColor" aria-hidden="true" />{tx("Play the video", "Смотреть видео")}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
