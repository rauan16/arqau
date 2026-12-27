import Image from "next/image";

export type BrandLogoProps = {
  /** Height in pixels of the box the mark stands in, and so of the link around it. The mark is about half as high. */
  size?: number;
  /** Empty where the name is written next to the mark. */
  alt?: string;
  /** Extra classes for the box. */
  className?: string;
};

/** The artwork in `/arqau-mark.png`, cut to its edges. */
const WIDTH = 320;
const HEIGHT = 195;

/**
 * The ARQAU brand mark: the orange A.
 *
 * Single source of truth for the logo so the header, footer, auth screens and
 * in-app chrome never drift apart. The image is transparent, keeps its own
 * proportions, and is served unchanged so that its orange stays exact.
 */
export default function BrandLogo({ size = 44, alt = "ARQAU", className = "" }: BrandLogoProps) {
  const height = Math.round(size * 0.54);
  return (
    <span className={`inline-flex shrink-0 items-center ${className}`} style={{ height: size }}>
      <Image src="/arqau-mark.png" alt={alt} width={Math.round((height * WIDTH) / HEIGHT)} height={height} unoptimized priority className="shrink-0" />
    </span>
  );
}
