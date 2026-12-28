"use client";

import { useEffect, useState } from "react";

/** The height of a capital letter in this typeface, as a part of its size. */
const CAP = 0.66, SIZE = 100 / CAP;
/** A guess for the first paint: the real width is measured as soon as the letters are here. */
const guess = (row: string) => row.length * 0.385 * SIZE;

/** Letters as large as the place allows. Every row is as wide as the others, whatever it says. Decoration: the same words stand next to it as real text. */
export default function BigWord({ rows, tall = 1.7, className = "" }: { rows: string[]; tall?: number; className?: string }) {
  return <div aria-hidden="true" className={`big-word ${className}`} style={{ "--rows": rows.length } as React.CSSProperties}>{rows.map((row, index) => <Row key={`${row}-${index}`} row={row} tall={tall} index={index} />)}</div>;
}

function Row({ row, tall, index }: { row: string; tall: number; index: number }) {
  const [width, setWidth] = useState(() => guess(row));
  useEffect(() => {
    let gone = false;
    const font = `900 100px "Sofia Sans Extra Condensed"`;
    // Measured on a canvas, because the letters may stand on a screen that is not shown yet.
    const measure = () => {
      const pen = document.createElement("canvas").getContext("2d");
      if (gone || !pen) return;
      pen.font = font;
      setWidth(pen.measureText(row).width * (SIZE / 100));
    };
    void document.fonts?.load(font, row).then(measure);
    return () => { gone = true; };
  }, [row]);
  return (
    <svg viewBox={`0 0 ${width.toFixed(1)} 100`} preserveAspectRatio="none" style={{ aspectRatio: `${width.toFixed(1)} / ${100 * tall}`, "--way": index % 2 ? 1 : -1 } as React.CSSProperties}>
      <text x="0" y="100" fontSize={SIZE}>{row}</text>
    </svg>
  );
}
