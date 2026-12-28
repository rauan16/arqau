import type { Stage } from "@/lib/course";
import { type Idea, IDEAS } from "@/lib/learn";
import { YurtPart } from "./Creatures";

/** From the ground up and from the back to the front. */
const LAYERS: Idea[] = ["spent", "bills", "expected", "reserve", "goals", "paid", "budgets"];

/**
 * The prize of the course: a yurt that is put up part by part. Each part stands for one idea and has its colour.
 * A part that is not earned yet is only a shadow, an idea that was kept has its ornament.
 */
export default function Yurt({ stages, fresh, label, className = "" }: { stages: Record<Idea, Stage>; fresh?: Idea; label: string; className?: string }) {
  return (
    <div role="img" aria-label={`${label}: ${IDEAS.filter((idea) => stages[idea] !== "none").length} / 7`} className={className}>
      <div className="relative" style={{ aspectRatio: "640 / 455" }}>
        {LAYERS.map((idea) => <YurtPart key={idea} idea={idea} gold={stages[idea] === "gold"} missing={stages[idea] === "none"} className={`absolute inset-0 w-full ${fresh === idea ? "yurt-new" : ""}`} />)}
      </div>
    </div>
  );
}
