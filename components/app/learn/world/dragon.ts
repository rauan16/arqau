import { BufferAttribute, type BufferGeometry, Color, Group, Mesh, Vector3 } from "three";
import { type Idea, IDEAS } from "@/lib/learn";
import { add, bake, ball, clay, eye, horn, onBall, type P, type Paint, press, shapeTube, teeth, tube } from "./clay";

/** One colour for each idea: the head of the dragon, the monster's screen and its stop on the path share it. */
export const HEAD_PAINT: Record<Idea, [dark: string, light: string]> = {
  bills: ["#1c43c4", "#6b97ff"], budgets: ["#e08600", "#ffd23a"], paid: ["#5a2fd6", "#a98bff"], expected: ["#d11a72", "#ff8cc4"], goals: ["#00786a", "#3fe0c4"], reserve: ["#5f9c06", "#c8f23c"], spent: ["#a99cff", "#ffffff"],
};
const GREEN: Paint = ["#006b46", "#22c47c"], MID = "#15a869";

/** The middle of the mouth is the origin of a head, so it can turn like a head. */
function skull(idea: Idea, down: boolean) {
  const g = new Group(), [dark, light] = down ? ["#6d7a78", "#aab5b2"] : HEAD_PAINT[idea], skin: Paint = [dark, light];
  add(g, ball(0.44, 0.4, 0.44, 36), skin, { at: [0, 0.12, -0.05] });
  add(g, ball(0.36, 0.22, 0.4, 32), skin, { at: [0, -0.02, 0.36] });
  // The jaw hangs a little: the dragon breathes through its mouth.
  add(g, ball(0.31, 0.13, 0.36, 28), skin, { at: [0, -0.27, 0.28], turn: [0.28, 0, 0] });
  add(g, ball(0.27, 0.12, 0.33, 24), "#4a0d1c", { at: [0, -0.18, 0.33], turn: [0.14, 0, 0] });
  add(g, ball(0.13, 0.05, 0.24, 18), "#ff5f7a", { at: [0, -0.2, 0.46], turn: [0.24, 0, 0] });
  if (!down) teeth(g, [[-0.24, -0.12, 0.58], [-0.1, -0.13, 0.7], [0.1, -0.13, 0.7], [0.24, -0.12, 0.58]], 0.13);
  for (const s of [-1, 1]) {
    add(g, ball(0.075, 0.06, 0.06, 14), dark, { at: [s * 0.15, 0.12, 0.68] });
    add(g, ball(0.03, 0.025, 0.02, 10), "#17131f", { at: [s * 0.155, 0.125, 0.735] });
    horn(g, [[s * 0.22, 0.42, -0.12], [s * 0.36, 0.72, -0.26], [s * 0.3, 0.98, -0.2]], 0.1, down ? "#d8d6d0" : ["#ffd98a", "#fffdf0"]);
    // Ear fins.
    horn(g, [[s * 0.38, 0.16, -0.12], [s * 0.66, 0.24, -0.24], [s * 0.86, 0.2, -0.3]], 0.13, skin, 0.05);
    horn(g, [[s * 0.36, 0.0, -0.12], [s * 0.6, -0.04, -0.22], [s * 0.72, -0.12, -0.26]], 0.09, skin, 0.05);
    eye(g, [s * 0.2, 0.32, 0.26], 0.165, down ? { mood: "hurt" } : { lid: 0.36, tilt: s * 0.42, skin, y: -0.1 });
  }
  for (const [y, z, r] of [[0.52, 0.02, 0.09], [0.5, -0.2, 0.1], [0.36, -0.4, 0.1]]) horn(g, [[0, y - 0.06, z], [0, y + r * 1.7, z - 0.08]], r, down ? "#8b9794" : "#ff7a2a", 0.05);
  return bake(g);
}

export type Head = { idea: Idea; group: Group; neck: BufferGeometry; line: Mesh; rest: Vector3; root: Vector3; down: boolean; pose: Vector3 };
export type DragonRig = { group: Group; heads: Head[]; body: Group; behind: Group; update: (time: number, target?: Vector3 | null, snap?: number) => void };
const LINE = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const thick = (t: number) => 0.235 - 0.075 * Math.min(1, t * 1.5);

function neckPaint(geometry: BufferGeometry, idea: Idea, down: boolean) {
  const [dark, light] = HEAD_PAINT[idea], from = new Color(down ? "#5d6f6a" : MID), to = new Color(down ? "#8b9794" : dark).lerp(new Color(down ? "#aab5b2" : light), 0.4), mix = new Color();
  const position = geometry.getAttribute("position"), colors = new Float32Array(position.count * 3), ring = 15;
  for (let i = 0; i < position.count; i++) mix.lerpColors(from, to, Math.min(1, Math.max(0, (Math.floor(i / ring) / 36 - 0.2) * 5))).toArray(colors, i * 3);
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
}

/** Aidahar: one body, seven necks that move on their own, and a head for every idea. */
export function dragon(beaten: Idea[] = []): DragonRig {
  const group = new Group(), still = new Group(), rear = new Group(), R: P = [1.12, 1.02, 0.94], c: P = [0, 1.02, 0], front = onBall(...R, c);
  add(still, ball(...R, 60), GREEN, { at: c });
  for (const [y, w] of [[1.48, 0.42], [1.2, 0.56], [0.9, 0.62], [0.6, 0.56], [0.34, 0.4]]) add(still, press([[-w, y], [-w * 0.6, y + 0.12], [0, y + 0.15], [w * 0.6, y + 0.12], [w, y], [w * 0.6, y - 0.11], [0, y - 0.13], [-w * 0.6, y - 0.11]], front, 0.055), ["#ffc65a", "#ffeab0"]);
  // Scales shine through on the shoulders.
  for (const [x, y, r] of [[0.78, 1.46, 0.12], [0.93, 1.24, 0.085], [0.62, 1.66, 0.09], [0.96, 0.98, 0.07]]) for (const s of [-1, 1]) add(still, press(Array.from({ length: 8 }, (_, i) => [s * x + Math.cos((i / 4) * Math.PI) * r, y + Math.sin((i / 4) * Math.PI) * r]), front, 0.018), "#7df0a8");
  for (const s of [-1, 1]) {
    add(still, ball(0.42, 0.42, 0.5, 30), GREEN, { at: [s * 0.86, 0.4, 0.28] });
    add(still, ball(0.36, 0.17, 0.46, 28), ["#006b46", MID], { at: [s * 0.88, 0.16, 0.68] });
    for (const f of [-1, 0, 1]) horn(still, [[s * 0.88 + f * 0.17, 0.12, 1.06], [s * 0.88 + f * 0.19, 0.1, 1.28]], 0.07, "#fff3d6");
    add(still, tube([[s * 0.92, 1.2, 0.42], [s * 1.2, 0.98, 0.74], [s * 1.02, 0.86, 1.0]], (t) => 0.17 - t * 0.04, 22, 14), GREEN);
    for (const f of [-1, 0, 1]) horn(still, [[s * 1.0 + f * 0.09, 0.84, 1.08], [s * 0.98 + f * 0.1, 0.72, 1.22]], 0.045, "#fff3d6");
    // Wings too small to fly with, and he knows it.
    const bones: P[][] = [[[s * 0.7, 1.4, -0.5], [s * 1.5, 1.95, -0.75], [s * 2.02, 1.98, -0.8]], [[s * 0.7, 1.35, -0.5], [s * 1.5, 1.5, -0.75], [s * 2.05, 1.38, -0.8]], [[s * 0.7, 1.3, -0.5], [s * 1.35, 1.12, -0.7], [s * 1.72, 0.84, -0.75]]];
    for (const bone of bones) horn(rear, bone, 0.1, ["#006b46", "#22c47c"], 0.3);
    const web = press([[s * 0.66, 1.4], [s * 1.5, 1.96], [s * 2.02, 1.98], [s * 1.86, 1.68], [s * 2.05, 1.38], [s * 1.74, 1.16], [s * 1.72, 0.84], [s * 1.2, 1.0], [s * 0.7, 1.2]], (x) => -0.52 - (Math.abs(x) - 0.66) * 0.2, 0.02, false);
    add(rear, web, ["#e2480a", "#ff9a3a"]);
  }
  add(rear, tube([[0.5, 0.42, -0.6], [1.5, 0.26, -0.55], [2.25, 0.36, -0.2], [2.5, 0.92, 0.0], [2.2, 1.24, 0.05]], (t) => 0.4 * (1 - t * 0.78), 48, 18), GREEN);
  horn(rear, [[2.28, 1.16, 0.05], [2.02, 1.42, 0.05], [1.92, 1.74, 0.05]], 0.24, ["#e2480a", "#ffb84a"], 0.04);
  for (const [x, y, z] of [[1.3, 0.66, -0.55], [1.78, 0.62, -0.42], [2.2, 0.66, -0.22]] as P[]) horn(rear, [[x, y - 0.12, z], [x + 0.06, y + 0.16, z]], 0.12, "#ff7a2a", 0.05);
  const body = bake(still), behind = bake(rear);
  group.add(behind, body);

  const heads = IDEAS.map((idea, index): Head => {
    const side = index - 3, far = Math.abs(side), angle = side * 0.45, down = beaten.includes(idea);
    const root = new Vector3(side * 0.17, 1.72 - far * 0.09, 0.12 - far * 0.13);
    // The outer necks are longer, so that every face is seen.
    const rest = new Vector3(Math.sin(angle) * 2.3 + (far === 1 ? side * 0.08 : 0), [3.85, 3.72, 2.92, 1.98][far], [0.5, 0.4, 0.5, 0.3][far]);
    const neck = tube([[0, 0, 0], [0, 1, 0]], thick, 36, 14);
    neckPaint(neck, idea, down);
    const mesh = new Mesh(neck, clay);
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    const head = skull(idea, down);
    head.scale.setScalar(down ? 0.9 : 1);
    group.add(mesh, head);
    return { idea, group: head, neck, line: mesh, rest, root, down, pose: rest.clone() };
  });
  const aim = new Vector3(), look = new Vector3();
  const update = (time: number, target: Vector3 | null = null, snap = 0) => {
    heads.forEach(({ group: head, neck, rest, root, down, pose }, index) => {
      const side = index - 3, beat = time * 1.5 + index * 1.7;
      aim.copy(rest);
      aim.x += Math.sin(beat) * 0.07; aim.y += Math.cos(beat * 0.8) * 0.06; aim.z += Math.sin(beat * 0.6) * 0.06;
      if (down) { aim.y -= 0.85; aim.z += 0.3; aim.x *= 1.04; }
      else if (target) {
        look.copy(target).sub(aim);
        const reach = Math.min(0.6, look.length() * 0.24) + snap * 0.35 / (1 + look.length());
        aim.addScaledVector(look.normalize(), reach);
      }
      pose.lerp(aim, time === 0 ? 1 : 0.12);
      head.position.copy(pose);
      if (down) head.rotation.set(0.75, side * 0.1, side * -0.22);
      else {
        look.copy(target ?? aim).sub(pose);
        const yaw = target ? Math.atan2(look.x, Math.max(1.4, look.z + 2.2)) : side * 0.12 + Math.sin(beat * 0.5) * 0.12;
        const pitch = target ? -Math.atan2(look.y, Math.max(1.6, look.z + 2.4)) : 0.04 + Math.cos(beat * 0.7) * 0.05;
        head.rotation.set(head.rotation.x + (pitch - head.rotation.x) * 0.2, head.rotation.y + (yaw - head.rotation.y) * 0.2, side * -0.07 + Math.sin(beat) * 0.05);
      }
      LINE[0].copy(root).y -= 0.25;
      LINE[1].copy(root).y += 0.1;
      LINE[2].lerpVectors(root, pose, 0.42).x += side * -0.02 + Math.sin(beat) * 0.03; LINE[2].x += side * 0.12; LINE[2].z -= 0.2;
      LINE[3].copy(pose); LINE[3].y -= 0.42; LINE[3].z -= 0.3; LINE[3].x -= side * 0.03;
      LINE[4].copy(pose); LINE[4].z -= 0.12; LINE[4].y += 0.02;
      shapeTube(neck, LINE, thick, 36, 14);
    });
  };
  update(0);
  return { group, heads, body, behind, update };
}
