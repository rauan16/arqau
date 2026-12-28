import { BoxGeometry, ExtrudeGeometry, Group, LatheGeometry, Shape, SphereGeometry, Vector2, type Vector3 } from "three";
import type { Idea } from "@/lib/learn";
import { add, ball, eye, horn, INK, lathe, limb, type Look, onBall, type P, type Paint, pillow, press, teeth, tube, turned } from "./clay";

/** Every figure stands on y = 0, is about 2.6 high and looks along +z. */
export type Mood = "calm" | "hurt" | "bite";
const MOUTH = "#4a0d1c", TONGUE: Paint = ["#ff5f7a", "#ff8fa0"];

function eyes(group: Group, dx: number, y: number, z: number, r: number, look: Look, angry = 0.3) {
  eye(group, [-dx, y, z], r, { ...look, tilt: -angry });
  eye(group, [dx, y, z], r, { ...look, tilt: angry });
}
function star(size: number) {
  const shape = new Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? size * 0.5 : size; shape[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
  shape.closePath();
  return new ExtrudeGeometry(shape, { depth: size * 0.22, bevelEnabled: true, bevelThickness: size * 0.16, bevelSize: size * 0.14, bevelSegments: 6 }).translate(0, 0, -size * 0.11);
}
const foot = (group: Group, x: number, z: number, color: Paint, size = 1) => add(group, ball(0.24 * size, 0.15 * size, 0.33 * size, 24), color, { at: [x, 0.13 * size, z + 0.1] });

/** Billbiter: a long receipt that bites. */
function bills(mood: Mood) {
  const g = new Group(), H = 2.35, W = 1.62, wave = (y: number) => 0.2 * Math.sin(y * 1.5 + 0.4) - 0.16 * Math.max(0, y - 0.75) ** 2 * 3;
  const bend = (p: Vector3) => {
    const edge = Math.max(0, (Math.abs(p.y) - H / 2 + 0.3) / 0.3), saw = Math.abs((((p.x / 0.27 + 100.5) % 1) + 1) % 1 - 0.5) * 2;
    p.y += Math.sign(p.y) * (saw - 0.5) * 0.2 * edge;
    p.z += wave(p.y);
    p.x += 0.05 * Math.sin(p.y * 1.3);
  };
  const body = new Group();
  body.position.y = 1.62;
  g.add(body);
  add(body, pillow(W, H, 0.4, 0.15, 48, 52, 5, bend), ["#cfe0ff", "#ffffff"]);
  const front = (x: number, y: number) => wave(y) + 0.2;
  const line = (x0: number, x1: number, y: number, color: string, r = 0.035) => add(body, tube([[x0, y, front(0, y)], [(x0 + x1) / 2, y, front(0, y)], [x1, y, front(0, y)]], () => r, 14, 8), color);
  line(-0.55, 0.05, 0.98, "#2457f5", 0.055); line(0.35, 0.55, 0.98, "#ff5a1f", 0.055);
  line(-0.55, -0.1, -0.86, "#2457f5"); line(0.3, 0.55, -0.86, "#2457f5"); line(-0.55, 0.1, -0.99, "#8fb0ff"); line(0.3, 0.55, -0.99, "#ff5a1f");
  eyes(body, 0.34, 0.48, front(0, 0.48) + 0.02, 0.29, { mood: mood === "hurt" ? "hurt" : "calm", lid: mood === "bite" ? 0.5 : 0.36, skin: ["#2457f5", "#5b86ff"], x: 0, y: -0.15 }, 0.4);
  const open = mood === "bite" ? 1.22 : mood === "hurt" ? 0.62 : 1;
  add(body, press([[-0.62, 0.06], [-0.3, 0.1], [0, 0.08], [0.3, 0.1], [0.62, 0.06], [0.56, -0.34 * open], [0.28, -0.6 * open], [0, -0.66 * open], [-0.28, -0.6 * open], [-0.56, -0.34 * open]], front, 0.03), MOUTH);
  add(body, press([[-0.3, -0.44 * open], [0, -0.3 * open], [0.3, -0.44 * open], [0.2, -0.57 * open], [0, -0.61 * open], [-0.2, -0.57 * open]], front, 0.07), TONGUE);
  teeth(body, [-0.46, -0.23, 0, 0.23, 0.46].map((x) => [x, 0.06, front(x, 0.06) + 0.04]), 0.26);
  if (mood !== "hurt") teeth(body, [-0.34, -0.12, 0.12, 0.34].map((x) => [x, -0.47 * open - (0.34 - Math.abs(x)) * 0.35, front(x, -0.5) + 0.04]), 0.17, -1);
  const up = mood === "bite" ? 0.75 : mood === "hurt" ? -0.5 : 0.2;
  for (const s of [-1, 1]) {
    limb(g, [[s * 0.74, 1.6, 0.05], [s * 1.12, 1.45 + up * 0.35, 0.18], [s * 1.18, 1.78 + up * 0.7, 0.42]], 0.1, "#2457f5");
    add(g, ball(0.19, 0.19, 0.17, 20), "#5b86ff", { at: [s * 1.18, 1.86 + up * 0.75, 0.46] });
    for (const f of [-1, 0, 1]) horn(g, [[s * 1.18 + f * 0.1, 1.96 + up * 0.75, 0.5], [s * 1.18 + f * 0.16, 2.14 + up * 0.75, 0.58]], 0.055, "#fffdf5");
    limb(g, [[s * 0.38, 0.62, 0], [s * 0.4, 0.2, 0.02]], 0.12, "#2457f5");
    foot(g, s * 0.42, 0.05, ["#1c43c4", "#5b86ff"]);
  }
  return g;
}

/** Lunchgulp: a pot with a lid that opens like a jaw. */
function budgets(mood: Mood) {
  const g = new Group(), SKIN: Paint = ["#d9270f", "#ff6a35"], open = mood === "bite" ? 0.86 : mood === "hurt" ? 0.2 : 0.55;
  const body = new Group();
  body.position.y = 0.24;
  g.add(body);
  add(body, lathe([[0, 0], [0.5, 0.02], [0.98, 0.26], [1.22, 0.72], [1.2, 1.08], [1.1, 1.24], [1.0, 1.2], [1.0, 1.08]]), SKIN);
  add(body, lathe([[0, 0.5], [0.6, 0.55], [0.92, 0.8], [1.03, 1.16]]), ["#2a0510", "#7a1426"]);
  add(body, ball(0.62, 0.3, 0.66, 30), TONGUE, { at: [0, 0.86, 0.22], turn: [0.25, 0, 0] });
  add(body, press([[-0.5, 0.62], [0, 0.72], [0.5, 0.62], [0.42, 0.3], [0, 0.16], [-0.42, 0.3]], (x, y) => 1.2 * Math.sqrt(Math.max(0.05, 1 - (x / 1.22) ** 2 - ((y - 0.86) / 1.0) ** 2)) + 0.05, 0.04), ["#ffb84a", "#ffd98a"]);
  const lid = new Group();
  lid.position.set(0, 1.22, -0.92);
  lid.rotation.x = -open;
  body.add(lid);
  const dome = new Group();
  dome.position.z = 0.92;
  lid.add(dome);
  add(dome, new SphereGeometry(1, 48, 26, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.2, 0.86, 1.14), ["#e8381a", "#ff7a40"]);
  add(dome, new SphereGeometry(1, 48, 18, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.08, 0.6, 1.03), ["#7a1426", "#2a0510"]);
  add(dome, turned([[1.05, -0.02], [1.12, -0.07], [1.2, -0.02], [1.2, 0.05], [1.05, 0.04]]).scale(1, 1, 0.955), "#ff8a50");
  add(dome, ball(0.17), "#ffd23a", { at: [0, 0.95, -0.05], surface: "gloss" });
  eyes(dome, 0.42, 0.62, 0.72, 0.3, { mood: mood === "hurt" ? "hurt" : "calm", lid: mood === "bite" ? 0.46 : 0.3, skin: ["#c9240d", "#ff6a35"], y: -0.5 }, 0.34);
  const rim = (r: number, y: number, count: number, spread: number): P[] => Array.from({ length: count }, (_, i) => { const a = (i / (count - 1) - 0.5) * spread; return [Math.sin(a) * r, y, Math.cos(a) * r * 0.96]; });
  teeth(dome, rim(1.08, -0.03, 8, 2.7), 0.27);
  teeth(body, rim(1.06, 1.2, 7, 2.3), 0.2, -1);
  for (const s of [-1, 1]) {
    horn(dome, [[s * 0.72, 0.6, -0.1], [s * 1.06, 0.92, -0.12], [s * 1.02, 1.3, -0.05]], 0.17, ["#ffe9c4", "#fffdf5"]);
    foot(g, s * 0.5, 0.35, ["#a81a08", "#e8381a"], 1.25);
  }
  limb(body, [[-1.14, 0.8, 0.1], [-1.46, 0.72, 0.3], [-1.5, 1.0, 0.5]], 0.11, "#e8381a");
  add(body, ball(0.18), "#ff6a35", { at: [-1.5, 1.06, 0.52] });
  limb(body, [[1.14, 0.8, 0.1], [1.45, 0.68, 0.3], [1.52, 0.95, 0.52]], 0.11, "#e8381a");
  add(body, ball(0.18), "#ff6a35", { at: [1.52, 1.02, 0.54] });
  add(body, tube([[1.42, 0.62, 0.56], [1.62, 1.42, 0.5], [1.7, 1.72, 0.48]], () => 0.055, 24, 12), "#dfe6f2", { surface: "metal" });
  add(body, ball(0.2, 0.28, 0.1, 24), "#dfe6f2", { at: [1.75, 1.95, 0.48], turn: [0, 0, -0.2], surface: "metal" });
  return g;
}

/** Doubler: the same creature twice. */
function paid(mood: Mood) {
  const g = new Group();
  const bean = (skin: Paint, dark: string, grin: boolean) => {
    const b = new Group(), R = 0.8, front = (x: number) => R * 0.92 * Math.sqrt(Math.max(0.03, 1 - (x / R) ** 2));
    add(b, lathe([[0, 0.1], [0.46, 0.12], [0.76, 0.36], [0.82, 0.9], [0.79, 1.5], [0.66, 2.02], [0.36, 2.32], [0, 2.4]]).scale(1, 1, 0.92), skin);
    add(b, press([[-0.4, 0.75], [0, 0.86], [0.4, 0.75], [0.42, 0.42], [0, 0.26], [-0.42, 0.42]], (x, y) => front(x) * (y < 0.5 ? 1 - (0.5 - y) * 0.16 : 1) + 0.03, 0.04), "#f6ffd0");
    eyes(b, 0.27, 1.62, 0.63, 0.25, { mood: mood === "hurt" ? "hurt" : "calm", lid: 0.4, skin, x: 0.35, y: -0.1 }, 0.36);
    const k = mood === "bite" ? 1.35 : 1;
    add(b, press([[-0.4, 1.26], [0, 1.18], [0.4, 1.26], [0.34, 1.04], [0, 0.98 - 0.14 * k], [-0.34, 1.04]], front, 0.03), MOUTH);
    if (grin) teeth(b, [-0.24, -0.08, 0.08, 0.24].map((x) => [x, 1.215, front(x) + 0.04]), 0.15);
    limb(b, [[0, 2.36, 0], [0.05, 2.6, 0.02], [0.2, 2.68, 0.05]], 0.05, dark);
    add(b, ball(0.12), "#ff5a1f", { at: [0.25, 2.68, 0.05], surface: "gloss" });
    for (const s of [-1, 1]) foot(b, s * 0.34, 0.25, dark, 0.95);
    return b;
  };
  const back = bean(["#5aa51a", "#b4e04a"], "#4a8a12", true), one = bean(["#83cf17", "#e6ff66"], "#5c9c12", true);
  back.position.set(0.62, 0.08, -0.5); back.rotation.set(0, -0.12, -0.13);
  one.position.set(-0.42, 0, 0.22); one.rotation.set(0, 0.1, 0.05);
  g.add(back, one);
  const lift = mood === "bite" ? 0.5 : 0;
  limb(g, [[-1.16, 1.05, 0.3], [-1.45, 0.85 + lift, 0.5], [-1.42, 1.1 + lift * 1.6, 0.72]], 0.1, "#83cf17"); add(g, ball(0.16), "#c8f23c", { at: [-1.42, 1.18 + lift * 1.6, 0.74] });
  limb(g, [[1.38, 1.1, -0.42], [1.7, 0.95 + lift, -0.2], [1.72, 1.22 + lift * 1.6, 0]], 0.1, "#5aa51a"); add(g, ball(0.16), "#a4d83c", { at: [1.72, 1.3 + lift * 1.6, 0.02] });
  limb(g, [[0.34, 1.0, 0.36], [0.6, 0.92, 0.58], [0.86, 1.12, 0.44]], 0.1, "#83cf17"); add(g, ball(0.16), "#c8f23c", { at: [0.9, 1.18, 0.4] });
  return g;
}

/** Soonster: a sweet-talking speech bubble. */
function expected(mood: Mood) {
  const g = new Group(), SKIN: Paint = ["#c4062f", "#ff4a63"], c: P = [0, 1.62, 0], R: P = [1.22, 1.0, 0.8], front = onBall(...R, c);
  add(g, ball(...R, 56), SKIN, { at: c });
  add(g, tube([[-0.45, 1.05, 0.1], [-0.78, 0.6, 0.2], [-1.08, 0.36, 0.34]], (t) => 0.42 * (1 - t * 0.86), 24, 18), "#d00c36");
  eye(g, [-0.42, 1.92, 0.62], 0.3, { mood: mood === "hurt" ? "hurt" : "calm", lid: 0.6, tilt: -0.22, skin: ["#a80428", "#ff4a63"], x: 0.55, y: -0.05 });
  eye(g, [0.42, 1.92, 0.62], 0.3, { mood: mood === "hurt" ? "hurt" : "calm", lid: 0.44, tilt: 0.34, skin: ["#a80428", "#ff4a63"], x: 0.55, y: -0.05 });
  const k = mood === "bite" ? 1.4 : 1;
  add(g, press([[-0.68, 1.5], [-0.3, 1.38], [0.1, 1.36], [0.5, 1.46], [0.82, 1.68], [0.68, 1.26], [0.3, 1.36 - 0.34 * k], [-0.14, 1.34 - 0.32 * k], [-0.5, 1.22]], front, 0.03), MOUTH);
  add(g, press([[-0.16, 1.12], [0.16, 1.2], [0.44, 1.16], [0.3, 1.36 - 0.3 * k], [-0.1, 1.36 - 0.29 * k]], front, 0.07), TONGUE);
  teeth(g, ([[-0.44, 1.42], [-0.2, 1.37], [0.08, 1.36], [0.52, 1.46]] as const).map(([x, y]) => [x, y, front(x, y) + 0.04]), 0.2);
  add(g, ball(0.09), "#ffcf3a", { at: [0.31, 1.33, front(0.31, 1.33) + 0.05], surface: "metal" });
  const ear = mood === "hurt" ? -0.35 : 0;
  for (const s of [-1, 1]) {
    horn(g, [[s * 0.72, 2.3, -0.1], [s * 1.16, 2.72 + ear, -0.15], [s * 1.62, 2.84 + ear * 2, -0.1]], 0.27, ["#c4062f", "#ff6a7c"], 0.05);
    limb(g, [[s * 0.4, 0.86, 0], [s * 0.44, 0.2, 0.02]], 0.11, "#a80428");
    foot(g, s * 0.46, 0.05, ["#7d0320", "#d00c36"]);
  }
  limb(g, [[1.1, 1.4, 0.2], [1.5, 1.2, 0.42], [1.55, 1.62, 0.6]], 0.1, "#d00c36"); add(g, ball(0.18), "#ff4a63", { at: [1.55, 1.7, 0.62] });
  for (const f of [-1, 1]) limb(g, [[1.55 + f * 0.06, 1.8, 0.64], [1.55 - f * 0.05, 2.12, 0.66]], 0.055, "#ff6a7c");
  return g;
}

/** Dreamchew: a cloud that feeds on dreams. */
function goals(mood: Mood) {
  const g = new Group(), WHITE: Paint = ["#8fe9d2", "#ffffff"];
  for (const [x, y, z, r] of [[0, 1.5, 0, 0.98], [-0.86, 1.3, -0.1, 0.66], [0.88, 1.32, -0.1, 0.7], [-0.5, 2.02, -0.16, 0.62], [0.42, 2.12, -0.18, 0.7], [-0.44, 0.96, 0.02, 0.6], [0.48, 0.94, 0.02, 0.62], [-1.28, 1.02, -0.12, 0.42], [1.34, 1.02, -0.14, 0.42]]) add(g, ball(r, r * 0.95, r * 0.9, 44), WHITE, { at: [x, y, z] });
  const front = onBall(0.98, 0.93, 0.88, [0, 1.5, 0]);
  eyes(g, 0.36, 1.82, 0.72, 0.29, { mood: mood === "hurt" ? "hurt" : "calm", lid: 0.42, skin: ["#5fd6ba", "#d6fff4"], y: 0 }, 0.42);
  const k = mood === "bite" ? 1.35 : 1;
  add(g, press([[-0.56, 1.44], [0, 1.38], [0.56, 1.44], [0.48, 1.12], [0, 1.4 - 0.5 * k], [-0.48, 1.12]], front, 0.04), MOUTH);
  add(g, press([[-0.2, 1.1], [0, 1.16], [0.2, 1.1], [0.14, 1.4 - 0.42 * k], [-0.14, 1.4 - 0.42 * k]], front, 0.08), TONGUE);
  teeth(g, [-0.4, -0.2, 0, 0.2, 0.4].map((x) => [x, 1.42, front(x, 1.42) + 0.05]), 0.2);
  for (const s of [-1, 1]) {
    limb(g, [[s * 0.42, 2.6, -0.15], [s * 0.6, 2.86, -0.1], [s * 0.86, 3.0 - (s > 0 ? 0 : 0.14), 0]], 0.04, "#5fd6ba");
    add(g, star(0.24), "#ffc21a", { at: [s * 0.98, 3.08 - (s > 0 ? 0 : 0.14), 0.02], turn: [0, 0, s * -0.3], surface: "gloss" });
    limb(g, [[s * 0.42, 0.6, 0], [s * 0.44, 0.18, 0.02]], 0.12, "#5fd6ba");
    foot(g, s * 0.46, 0.05, ["#2fb89a", "#8fe9d2"]);
  }
  // One star is already between the teeth.
  if (mood !== "hurt") add(g, star(0.2), "#ffc21a", { at: [0.62, 1.2, 0.86], turn: [0, 0.3, 0.5], surface: "gloss" });
  return g;
}

/** Itsfine: nothing has ever worried this one. */
function reserve(mood: Mood) {
  const g = new Group(), SKIN: Paint = ["#0a5c36", "#23b46a"];
  add(g, lathe([[0, 0], [1.1, 0.02], [1.42, 0.2], [1.3, 0.55], [1.0, 1.05], [0.82, 1.6], [0.7, 2.05], [0.42, 2.4], [0, 2.5]]).scale(1, 1, 0.86), SKIN);
  const side = (y: number) => (y > 1.6 ? 0.82 - (y - 1.6) * 0.27 : 1.0 - (y - 1.05) * 0.33), front = (x: number, y: number) => side(y) * 0.86 * Math.sqrt(Math.max(0.04, 1 - (x / side(y)) ** 2));
  add(g, press([[-0.56, 1.0], [0, 1.14], [0.56, 1.0], [0.66, 0.6], [0, 0.4], [-0.66, 0.6]], (x: number) => 1.12 * 0.86 * Math.sqrt(Math.max(0.05, 1 - (x / 1.2) ** 2)) + 0.02, 0.05), ["#8fe08a", "#c9f7b0"]);
  const slip = mood === "hurt" ? 0.2 : 0;
  if (slip) eyes(g, 0.3, 1.98, 0.56, 0.17, { lid: 0, x: 0, y: 0.2 }, 0);
  for (const s of [-1, 1]) {
    add(g, pillow(0.62, 0.42, 0.16, 0.075, 16, 12, 4, (p) => { p.x *= 1 - Math.max(0, -p.y) * 0.5; p.z -= p.x * p.x * 0.25; }), "#0c0a12", { at: [s * 0.35, 1.86 - slip, 0.72], turn: [0, s * 0.28, s * 0.05], surface: "gloss" });
    limb(g, [[s * 0.62, 1.96 - slip, 0.6], [s * 0.78, 1.98 - slip, 0.2]], 0.04, "#0c0a12");
    add(g, ball(0.34, 0.2, 0.42, 24), ["#0a5c36", "#2cc276"], { at: [s * 0.74, 0.18, 0.95], turn: [-0.15, s * 0.3, 0] });
  }
  limb(g, [[-0.1, 2.0 - slip, 0.72], [0, 2.02 - slip, 0.76], [0.1, 2.0 - slip, 0.72]], 0.045, "#0c0a12");
  if (mood === "bite") { add(g, press([[-0.34, 1.5], [0, 1.44], [0.4, 1.56], [0.3, 1.26], [0, 1.18], [-0.26, 1.28]], front, 0.03), MOUTH); teeth(g, [-0.16, 0.02, 0.2].map((x) => [x, 1.47, front(x, 1.47) + 0.04]), 0.14); }
  else limb(g, mood === "hurt" ? [[-0.2, 1.3, front(-0.2, 1.3)], [0, 1.38, front(0, 1.38)], [0.2, 1.3, front(0.2, 1.3)]] : [[-0.26, 1.42, front(-0.26, 1.42)], [0.06, 1.33, front(0, 1.33)], [0.36, 1.5, front(0.36, 1.5)]], 0.05, "#053520");
  add(g, tube([[0, 2.42, 0], [0.04, 2.66, 0], [0.02, 2.8, 0]], () => 0.05, 14, 8), "#0a5c36");
  add(g, ball(0.34, 0.09, 0.18, 24), ["#3fd45a", "#b4ff5e"], { at: [0.32, 2.9, 0], turn: [0.2, 0, 0.42] });
  add(g, ball(0.28, 0.08, 0.16, 24), ["#3fd45a", "#b4ff5e"], { at: [-0.24, 2.86, 0.02], turn: [0.2, 0, -0.5] });
  limb(g, [[-0.86, 1.3, 0.2], [-1.18, 0.95, 0.6], [-0.62, 0.86, 1.02]], 0.13, "#139a58"); add(g, ball(0.2), "#23b46a", { at: [-0.52, 0.86, 1.06] });
  limb(g, mood === "bite" ? [[0.86, 1.3, 0.2], [1.3, 1.5, 0.4], [1.42, 2.0, 0.5]] : [[0.86, 1.3, 0.2], [1.2, 0.95, 0.6], [0.66, 0.78, 1.04]], 0.13, "#139a58"); add(g, ball(0.2), "#23b46a", { at: mood === "bite" ? [1.43, 2.1, 0.52] : [0.56, 0.78, 1.08] });
  return g;
}

/** Payday Ghost: the money was here, really. */
function spent(mood: Mood) {
  const g = new Group();
  const cloth = lathe([[0, 2.72], [0.42, 2.64], [0.82, 2.3], [0.98, 1.8], [1.02, 1.2], [1.1, 0.7], [1.22, 0.34], [1.16, 0.3], [0.9, 0.8], [0.6, 1.4], [0, 1.6]], 84).scale(1, 1, 0.88);
  const position = cloth.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i), low = Math.max(0, 1.3 - y) / 1.1, angle = Math.atan2(z, x);
    position.setXYZ(i, x * (1 + 0.11 * low * Math.cos(angle * 8)), y - 0.17 * low * Math.cos(angle * 8 + 0.4), z * (1 + 0.11 * low * Math.cos(angle * 8)));
  }
  cloth.computeVertexNormals();
  add(g, cloth, ["#9a86ff", "#ffffff"]);
  const front = (x: number, y: number) => (y > 1.8 ? 0.98 * Math.sqrt(Math.max(0.06, 1 - ((y - 1.7) / 1.02) ** 2)) : 1.0) * 0.88 * Math.sqrt(Math.max(0.04, 1 - (x / 1.0) ** 2));
  const oval = (x: number, y: number, rx: number, ry: number): [number, number][] => Array.from({ length: 12 }, (_, i) => [x + Math.cos((i / 6) * Math.PI) * rx, y + Math.sin((i / 6) * Math.PI) * ry]);
  if (mood === "hurt") eyes(g, 0.32, 2.02, front(0.32, 2.02) - 0.14, 0.24, { mood: "hurt" });
  else for (const s of [-1, 1]) {
    add(g, press(oval(s * 0.33, 2.02, 0.19, mood === "bite" ? 0.32 : 0.27), front, 0.03), INK, { surface: "gloss" });
    add(g, ball(0.06), "#ffffff", { at: [s * 0.33 + 0.06, 2.12, front(s * 0.33 + 0.06, 2.12) + 0.04], surface: "gloss" });
    add(g, ball(0.035), "#ffffff", { at: [s * 0.33 - 0.05, 1.93, front(s * 0.33 - 0.05, 1.93) + 0.04], surface: "gloss" });
    add(g, press(oval(s * 0.62, 1.74, 0.13, 0.07), front, 0.02), "#ff9ec4");
  }
  add(g, press(oval(0, 1.6, mood === "bite" ? 0.24 : 0.14, mood === "bite" ? 0.3 : 0.18), front, 0.03), "#2a1140");
  const up = mood === "bite" ? 0.1 : 0;
  for (const s of [-1, 1]) add(g, tube([[s * 0.86, 1.6, 0.2], [s * 1.12, 1.3 + up, 0.6], [s * 0.62, 1.1 + up * 1.6, 1.0]], (t) => 0.2 - t * 0.05, 26, 16), ["#cdc2ff", "#ffffff"]);
  // The wallet is open, and there is nothing in it but a tag.
  const wallet = new Group();
  wallet.position.set(0, 0.98 + up * 1.4, 1.12); wallet.rotation.x = -0.12;
  g.add(wallet);
  add(wallet, pillow(1.16, 0.62, 0.16, 0.07, 14, 10, 3), ["#7a3b12", "#a85a22"]);
  add(wallet, pillow(1.16, 0.5, 0.1, 0.045, 14, 10, 3, (p) => { p.z += (p.y + 0.25) * 0.55; }), ["#8f4a1a", "#c06c2c"], { at: [0, 0.3, 0.1], turn: [0.7, 0, 0] });
  add(wallet, pillow(0.3, 0.24, 0.08, 0.035, 8, 8, 3), "#ffcf3a", { at: [0.36, -0.02, 0.1], surface: "metal" });
  return g;
}

export const MONSTERS: Record<Idea, (mood: Mood) => Group> = { bills, budgets, paid, expected, goals, reserve, spent };

/** The learner's own character: a snow leopard cub in an orange scarf. */
export function leopard(mood: "calm" | "happy" | "hurt" = "calm") {
  const g = new Group(), FUR: Paint = ["#dcd6d0", "#fbf8f3"], SPOT = "#4a4450", R: P = [0.92, 0.8, 0.76], c: P = [0, 1.82, 0.05], front = onBall(...R, c);
  add(g, ball(0.6, 0.72, 0.52), FUR, { at: [0, 0.72, 0] });
  add(g, press([[-0.28, 1.0], [0, 1.08], [0.28, 1.0], [0.34, 0.6], [0, 0.32], [-0.34, 0.6]], onBall(0.6, 0.72, 0.52, [0, 0.72, 0]), 0.04), "#ffffff");
  add(g, ball(...R, 52), FUR, { at: c });
  for (const s of [-1, 1]) {
    add(g, ball(0.3, 0.32, 0.16, 28), FUR, { at: [s * 0.66, 2.46, -0.02], turn: [0, 0, s * -0.35] });
    add(g, ball(0.19, 0.21, 0.1, 24), "#ff9a6a", { at: [s * 0.655, 2.45, 0.1], turn: [0, 0, s * -0.35] });
    add(g, ball(0.24, 0.18, 0.32, 24), ["#efeae4", "#ffffff"], { at: [s * 0.32, 0.16, 0.34] });
    for (const f of [-1, 0, 1]) add(g, ball(0.028, 0.05, 0.03, 8), SPOT, { at: [s * 0.32 + f * 0.09, 0.13, 0.65] });
    add(g, ball(0.27, 0.2, 0.2, 28), "#ffffff", { at: [s * 0.18, 1.55, 0.7] });
    add(g, ball(0.12, 0.07, 0.05, 16), "#ffb39a", { at: [s * 0.62, 1.58, front(s * 0.62, 1.58) - 0.01], turn: [0, s * 0.7, 0] });
  }
  if (mood === "calm") for (const s of [-1, 1]) {
    add(g, ball(0.175, 0.215, 0.12, 28), INK, { at: [s * 0.4, 1.88, front(0.4, 1.88) - 0.02], turn: [0, s * 0.35, 0], surface: "gloss" });
    add(g, ball(0.062), "#ffffff", { at: [s * 0.4 + 0.05, 1.98, front(0.4, 1.95) + 0.075], surface: "gloss" });
    add(g, ball(0.032), "#ffffff", { at: [s * 0.4 - 0.05, 1.8, front(0.4, 1.8) + 0.085], surface: "gloss" });
  } else for (const s of [-1, 1]) eye(g, [s * 0.4, 1.88, front(0.4, 1.88) - 0.1], 0.2, { mood });
  add(g, ball(0.1, 0.075, 0.07, 20), "#ff6a3a", { at: [0, 1.66, 0.88], surface: "gloss" });
  if (mood === "happy") { add(g, press([[-0.17, 1.47], [0, 1.45], [0.17, 1.47], [0.12, 1.32], [0, 1.27], [-0.12, 1.32]], (x) => 0.86 - Math.abs(x) * 0.2, 0.03), MOUTH); add(g, ball(0.08, 0.05, 0.04, 14), "#ff7a90", { at: [0, 1.33, 0.89] }); }
  else limb(g, mood === "hurt" ? [[-0.12, 1.38, 0.86], [0, 1.43, 0.9], [0.12, 1.38, 0.86]] : [[-0.14, 1.52, 0.9], [-0.07, 1.47, 0.91], [0, 1.52, 0.9], [0.07, 1.47, 0.91], [0.14, 1.52, 0.9]], 0.022, INK);
  // Rosettes: rings on the forehead and cheeks, dots on the back.
  for (const [x, y, r] of [[0, 2.36, 0.09], [-0.24, 2.3, 0.08], [0.24, 2.3, 0.08], [-0.12, 2.16, 0.055], [0.12, 2.16, 0.055], [-0.7, 2.1, 0.08], [0.7, 2.1, 0.08], [-0.8, 1.86, 0.06], [0.8, 1.86, 0.06]]) add(g, press(Array.from({ length: 10 }, (_, i) => [x + Math.cos((i / 5) * Math.PI) * r, y + Math.sin((i / 5) * Math.PI) * r * 0.8]), front, 0.012), SPOT);
  for (const [x, y, z] of [[-0.55, 0.86, 0.12], [0.55, 0.86, 0.12], [-0.57, 0.56, 0.05], [0.57, 0.56, 0.05]] as P[]) add(g, ball(0.09, 0.11, 0.09, 14), SPOT, { at: [x, y, z] });
  const tail: P[] = [[0.42, 0.34, -0.3], [0.95, 0.24, -0.35], [1.3, 0.62, -0.3], [1.16, 1.14, -0.25], [1.32, 1.42, -0.2]];
  add(g, tube(tail, () => 0.17, 44, 16), FUR);
  add(g, ball(0.19, 0.2, 0.19, 20), SPOT, { at: [1.3, 1.42, -0.2] });
  for (const [x, y] of [[1.2, 0.42], [1.27, 0.86]]) add(g, ball(0.185, 0.07, 0.185, 20), SPOT, { at: [x, y, -0.29], turn: [0, 0, y < 0.6 ? 0.9 : -0.2] });
  add(g, turned(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return [0.55 + Math.cos(a) * 0.17, Math.sin(a) * 0.15]; })).scale(1, 1, 0.92), ["#e2480a", "#ff8a3a"], { at: [0, 1.17, 0.03], turn: [0.1, 0, 0] });
  add(g, pillow(0.26, 0.56, 0.12, 0.055, 8, 16, 3, (p) => { p.z += 0.08 * Math.sin(p.y * 5); }), ["#ff8a3a", "#e2480a"], { at: [0.34, 0.86, 0.58], turn: [-0.12, 0.3, 0.28] });
  for (const s of [-1, 1]) add(g, tube(mood === "happy" ? [[s * 0.46, 0.98, 0.2], [s * 0.82, 1.1, 0.42], [s * 0.96, 1.42, 0.5]] : [[s * 0.46, 0.95, 0.2], [s * 0.66, 0.68, 0.42], [s * 0.5, 0.5, 0.62]], () => 0.16, 24, 16), FUR);
  return g;
}

const GOLD: Paint = ["#ffae00", "#ffc91f"];
/** The sign of the tenge, for the face of a coin. */
function tenge(group: Group, z: number, size: number, color: Paint) {
  const s = Math.sign(z);
  add(group, pillow(1.0 * size, 0.17 * size, 0.12, 0.05, 10, 4, 3), color, { at: [0, 0.5 * size, z], surface: "metal" });
  add(group, pillow(1.0 * size, 0.17 * size, 0.12, 0.05, 10, 4, 3), color, { at: [0, 0.2 * size, z], surface: "metal" });
  add(group, pillow(0.19 * size, 0.86 * size, 0.12, 0.05, 4, 10, 3), color, { at: [0, -0.22 * size, z - s * 0.001], surface: "metal" });
}
export type Slice = { color?: Paint; thick: number; mark?: boolean; surface?: "clay" | "metal" };
/** A coin, or one slice of a coin, lying in the plane of the screen. */
export function coin({ color = GOLD, thick = 0.34, mark = true, surface = "metal" }: Partial<Slice> = {}) {
  const g = new Group(), h = thick / 2, r = 1.2, e = Math.min(0.07, h * 0.6);
  const profile: [number, number][] = [[0.0001, h - 0.05], [r - 0.2, h - 0.05], [r - 0.17, h], [r - e, h], [r - e * 0.3, h - e * 0.3], [r, h - e], [r, -h + e], [r - e * 0.3, -h + e * 0.3], [r - e, -h], [r - 0.17, -h], [r - 0.2, -h + 0.05], [0.0001, -h + 0.05]];
  const disc = add(g, turned(profile, 96), color, { turn: [Math.PI / 2, 0, 0], surface });
  disc.geometry.computeVertexNormals();
  for (let i = 0; i < 88; i++) { const a = (i / 88) * Math.PI * 2; add(g, new BoxGeometry(0.03, 0.04, thick - e * 2.4), typeof color === "string" ? color : color[1], { at: [Math.cos(a) * r, Math.sin(a) * r, 0], turn: [0, 0, a], surface }); }
  if (mark) for (const s of [-1, 1]) tenge(g, s * (h - 0.01), 0.95, surface === "metal" ? ["#ffe680", "#fff6c4"] : color);
  return g;
}

// ---- Things that stand along the path ----

/** A stone step for a stop of the path. */
export function pedestal(top: Paint, side: Paint) {
  const g = new Group();
  add(g, lathe([[0, 0.02], [1.2, 0.02], [1.3, 0.1], [1.26, 0.42], [1.16, 0.5], [0, 0.5]]), side);
  add(g, lathe([[0, 0.5], [1.06, 0.5], [1.14, 0.55], [1.12, 0.64], [1.02, 0.68], [0, 0.68]]), top);
  return g;
}
export function pebble(color: Paint) { const g = new Group(); add(g, ball(0.5, 0.16, 0.34, 30), color, { at: [0, 0.14, 0] }); return g; }
export function fir(color: Paint) {
  const g = new Group();
  limb(g, [[0, 0, 0], [0, 0.5, 0]], 0.13, "#8a4a22");
  for (const [y, r, h] of [[0.35, 0.72, 0.9], [0.86, 0.58, 0.8], [1.34, 0.42, 0.76]]) add(g, lathe([[0, 0], [r * 0.8, 0.0], [r, 0.08], [r * 0.7, h * 0.36], [r * 0.3, h * 0.78], [0, h]]), color, { at: [0, y, 0] });
  return g;
}
export function yurt(cover: Paint = ["#efe2cf", "#ffffff"], band: Paint = "#ff5a1f") {
  const g = new Group();
  add(g, lathe([[0, 0], [1.3, 0], [1.36, 0.06], [1.36, 0.9], [1.3, 1.0]]), cover);
  add(g, lathe([[1.42, 0.94], [1.4, 1.02], [1.1, 1.34], [0.66, 1.62], [0.34, 1.72], [0, 1.74]]), cover);
  add(g, turned([[1.37, 0.62], [1.42, 0.62], [1.42, 0.86], [1.37, 0.86]]), band);
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; add(g, ball(0.07, 0.07, 0.03, 10), "#fff3dc", { at: [Math.sin(a) * 1.43, 0.74, Math.cos(a) * 1.43], turn: [0, a, 0] }); }
  add(g, turned(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [0.36 + Math.cos(a) * 0.08, 1.74 + Math.sin(a) * 0.08]; }), 40), band);
  add(g, pillow(0.62, 0.86, 0.12, 0.05, 8, 10, 3), ["#a8390a", "#e8590c"], { at: [0, 0.44, 1.34] });
  add(g, pillow(0.06, 0.8, 0.05, 0.02, 3, 6, 2), "#ffd23a", { at: [0, 0.44, 1.41] });
  return g;
}
export function mountain(rock: Paint, snow: Paint = ["#dfe9ff", "#ffffff"]) {
  const g = new Group();
  const peak = (x: number, z: number, w: number, h: number) => {
    const body = lathe([[0, h], [w * 0.12, h * 0.93], [w * 0.42, h * 0.58], [w * 0.78, h * 0.22], [w, 0]], 44), p = body.getAttribute("position");
    const crag = (angle: number, y: number) => 1 + 0.12 * Math.sin(angle * 5 + x * 3) * (1 - y / h) + 0.05 * Math.sin(angle * 11 + 1);
    for (let i = 0; i < p.count; i++) { const k = crag(Math.atan2(p.getZ(i), p.getX(i)), p.getY(i)); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); }
    body.computeVertexNormals();
    add(g, body, rock, { at: [x, 0, z] });
    const cap = lathe([[0, h * 1.03], [w * 0.15, h * 0.95], [w * 0.36, h * 0.7], [w * 0.4, h * 0.6], [w * 0.3, h * 0.6]], 44), q = cap.getAttribute("position");
    for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getZ(i), q.getX(i)), y = q.getY(i), k = crag(a, y); q.setXYZ(i, q.getX(i) * k * 1.04, y - Math.max(0, h * 0.8 - y) * 0.6 * Math.cos(a * 6), q.getZ(i) * k * 1.04); }
    cap.computeVertexNormals();
    add(g, cap, snow, { at: [x, 0, z] });
  };
  peak(0, 0, 1.5, 2.7); peak(-1.3, 0.25, 1.05, 1.7); peak(1.35, 0.3, 1.0, 1.45);
  return g;
}
export function cloud(color: Paint = ["#e6ecff", "#ffffff"]) {
  const g = new Group();
  for (const [x, y, r] of [[0, 0.6, 0.6], [-0.7, 0.44, 0.44], [0.72, 0.46, 0.46], [-0.3, 0.84, 0.44], [0.36, 0.86, 0.4], [-1.18, 0.3, 0.28], [1.2, 0.3, 0.28]]) add(g, ball(r, r * 0.92, r * 0.8, 32), color, { at: [x, y, 0] });
  return g;
}
export function bush(color: Paint) { const g = new Group(); for (const [x, y, z, r] of [[0, 0.32, 0, 0.42], [-0.42, 0.22, 0.05, 0.3], [0.42, 0.24, 0.05, 0.32]]) add(g, ball(r, r * 0.9, r, 28), color, { at: [x, y, z] }); return g; }
/** A stone figure of the steppe. */
export function balbal(color: Paint) {
  const g = new Group();
  add(g, pillow(0.86, 1.9, 0.5, 0.22, 14, 22, 8, (p) => { p.x *= 1 - Math.max(0, p.y - 0.2) * 0.14; }), color, { at: [0, 0.95, 0] });
  limb(g, [[-0.24, 1.5, 0.26], [0, 1.56, 0.29], [0.24, 1.5, 0.26]], 0.05, "#7d7488"); limb(g, [[0, 1.5, 0.28], [0, 1.24, 0.32]], 0.05, "#7d7488"); limb(g, [[-0.14, 1.1, 0.27], [0.14, 1.1, 0.27]], 0.035, "#7d7488");
  limb(g, [[-0.4, 0.86, 0.2], [0, 0.64, 0.3], [0.4, 0.86, 0.2]], 0.06, "#7d7488");
  return g;
}

/** The ram's horn, the most common Kazakh ornament: two curls on one stem, bent around the yurt at the given radius and angle. */
function horns(group: Group, radius: number, angle: number, y: number, size: number) {
  const on = ([dx, dy]: [number, number]): P => { const a = angle + (dx * size) / radius; return [Math.sin(a) * radius, y + dy * size, Math.cos(a) * radius]; };
  for (const s of [-1, 1]) add(group, tube(([[0, -0.3], [0, 0.02], [s * 0.1, 0.24], [s * 0.3, 0.24], [s * 0.34, 0.06], [s * 0.2, 0.02]] as [number, number][]).map(on), () => 0.05 * size, 26, 8), "#ff7a1a");
}
const WALL = 1.4, HIGH = 1.04, CROWN = 1.92;
const roof = (share: number, a: number): P => { const r = WALL + (0.42 - WALL) * share, y = HIGH + (CROWN - HIGH) * Math.pow(share, 0.72); return [Math.sin(a) * r, y, Math.cos(a) * r]; };

/** The yurt of the course, part by part. A part with `gold` has its ornament. */
export const YURT: Record<Idea, (gold: boolean) => Group> = {
  spent: (gold) => {
    const g = new Group();
    add(g, turned([[0, 0], [1.9, 0], [1.96, 0.05], [1.9, 0.1], [0, 0.1]]).scale(1.05, 1, 0.98), ["#8d7cf0", "#c9beff"]);
    if (gold) for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; add(g, ball(0.075, 0.035, 0.075, 10), "#ffc21a", { at: [Math.sin(a) * 1.84, 0.1, Math.cos(a) * 1.72] }); }
    return g;
  },
  bills: (gold) => {
    const g = new Group();
    const lean = (from: number, way: number): P[] => [0, 0.25, 0.5, 0.75, 1].map((t) => { const a = from + way * t * 0.62; return [Math.sin(a) * WALL, 0.1 + t * (HIGH - 0.1), Math.cos(a) * WALL]; });
    for (let i = 0; i < 26; i++) for (const way of [-1, 1]) add(g, tube(lean((i / 26) * Math.PI * 2, way), () => 0.033, 10, 8), ["#1c43c4", "#5b86ff"]);
    for (const y of [0.12, HIGH]) add(g, turned(Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return [WALL + Math.cos(a) * 0.05, y + Math.sin(a) * 0.05]; })), "#2457f5");
    if (gold) { add(g, turned([[WALL + 0.02, 0.5], [WALL + 0.07, 0.5], [WALL + 0.07, 0.68], [WALL + 0.02, 0.68]]), "#ffffff"); for (let i = 0; i < 34; i++) { const a = (i / 34) * Math.PI * 2; add(g, ball(0.055, 0.055, 0.03, 10), "#ff7a1a", { at: [Math.sin(a) * (WALL + 0.08), 0.59, Math.cos(a) * (WALL + 0.08)], turn: [0, a, 0] }); } }
    return g;
  },
  expected: (gold) => {
    const g = new Group();
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; add(g, tube([0, 0.25, 0.5, 0.75, 1].map((t) => roof(t, a)), () => 0.036, 14, 8), ["#d11a72", "#ff8cc4"]); }
    if (gold) for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, [x, y, z] = roof(0.34, a); add(g, ball(0.06), "#ffc21a", { at: [x * 1.02, y + 0.03, z * 1.02], surface: "gloss" }); }
    return g;
  },
  reserve: (gold) => {
    const g = new Group(), from = 0.36, wide = 2.5;
    const wall = [[WALL + 0.03, 0.1], [WALL + 0.1, 0.12], [WALL + 0.1, HIGH], [WALL + 0.03, HIGH]].map(([x, y]) => new Vector2(x, y));
    add(g, new LatheGeometry(wall, 60, from, wide), ["#f0e8da", "#ffffff"]);
    const top = Array.from({ length: 14 }, (_, i) => { const [, y, r] = roof((i / 13) * 0.96, 0); return new Vector2(r + 0.08, y + 0.05); });
    add(g, new LatheGeometry([new Vector2(WALL + 0.14, HIGH - 0.06), ...top], 60, from, wide), ["#fffdf8", "#f0e8da"]);
    add(g, new LatheGeometry([[WALL + 0.12, 0.78], [WALL + 0.16, 0.79], [WALL + 0.16, 0.95], [WALL + 0.12, 0.96]].map(([x, y]) => new Vector2(x, y)), 60, from, wide), "#7cc414");
    if (gold) { for (const a of [0.62, 1.02, 1.42]) horns(g, WALL + 0.12, a, 0.44, 0.62); for (const a of [0.66, 1.06]) { const [x, y, z] = roof(0.3, a); add(g, ball(0.09, 0.09, 0.05, 14), "#ff7a1a", { at: [x * 1.09, y + 0.08, z * 1.09], turn: [-0.6, a, 0] }); } }
    return g;
  },
  goals: (gold) => {
    const g = new Group();
    add(g, turned(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [0.42 + Math.cos(a) * 0.09, CROWN + Math.sin(a) * 0.09]; }), 48), ["#00786a", "#3fe0c4"]);
    for (const turn of [0, Math.PI / 2]) for (const shift of [-0.09, 0.09]) add(g, tube([[-0.4, 0, shift], [-0.2, 0.22, shift], [0, 0.29, shift], [0.2, 0.22, shift], [0.4, 0, shift]], () => 0.034, 18, 8), "#00a892", { at: [0, CROWN, 0], turn: [0, turn + 0.4, 0] });
    if (gold) { limb(g, [[0, CROWN + 0.26, 0], [0, CROWN + 0.62, 0]], 0.025, "#ff7a1a"); add(g, pillow(0.36, 0.2, 0.05, 0.02, 10, 4, 2, (p) => { p.y *= 1 - (p.x + 0.18) * 1.6; p.z += Math.sin(p.x * 9) * 0.03; }), "#ff5a1f", { at: [0.2, CROWN + 0.52, 0] }); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; add(g, ball(0.04), "#ffc21a", { at: [Math.sin(a) * 0.5, CROWN, Math.cos(a) * 0.5], surface: "gloss" }); } }
    return g;
  },
  paid: (gold) => {
    const g = new Group(), z = WALL + 0.08;
    add(g, pillow(0.84, 1.02, 0.1, 0.045, 10, 12, 3), "#4a24b8", { at: [0, 0.6, z - 0.02] });
    for (const s of [-1, 1]) { add(g, pillow(0.35, 0.86, 0.1, 0.04, 8, 12, 3), ["#6b3df0", "#a98bff"], { at: [s * 0.185, 0.58, z + 0.04] }); add(g, ball(0.035), "#ffc21a", { at: [s * 0.05, 0.58, z + 0.11], surface: "gloss" }); }
    if (gold) for (const s of [-1, 1]) for (const y of [0.36, 0.82]) { const h = new Group(); horns(h, 30, 0, 0, 0.36); h.position.set(s * 0.185, y, z + 0.1 - 30); g.add(h); }
    return g;
  },
  budgets: (gold) => {
    const g = new Group(), x = -1.62, z = 1.25;
    for (const [dx, h, r] of [[-0.12, 0.3, 0.1], [0.1, 0.34, 0.11], [0, 0.42, 0.13]]) add(g, tube([[x + dx, 0.04, z + 0.08], [x + dx * 1.3, h * 0.6, z + 0.1], [x + dx * 0.7, h, z + 0.08]], (t) => r * (1 - t * 0.9), 16, 12), ["#ff5a1f", "#ffd23a"]);
    for (const a of [0.5, 2.6, 4.7]) limb(g, [[x + Math.sin(a) * 0.42, 0.02, z + Math.cos(a) * 0.36], [x + Math.sin(a) * 0.24, 0.5, z + Math.cos(a) * 0.2]], 0.035, "#3a3346");
    add(g, lathe([[0, 0.34], [0.22, 0.36], [0.4, 0.52], [0.42, 0.68], [0.45, 0.72], [0.4, 0.74], [0.36, 0.66], [0, 0.62]]), ["#2a2434", "#5a5068"], { at: [x, 0, z] });
    add(g, lathe([[0, 0.71], [0.36, 0.7]]), "#ffc21a", { at: [x, 0, z] });
    if (gold) { for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; add(g, ball(0.035), "#ffc21a", { at: [x + Math.sin(a) * 0.43, 0.6, z + Math.cos(a) * 0.43], surface: "gloss" }); } for (const s of [-1, 1]) limb(g, [[x + s * 0.12, 0.84, z], [x + s * 0.18, 0.94, z], [x + s * 0.1, 1.04, z], [x + s * 0.16, 1.14, z]], 0.03, "#ffffff"); }
    return g;
  },
};
