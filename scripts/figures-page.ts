import { Group, PerspectiveCamera, Scene } from "three";
import { bake } from "../components/app/learn/world/clay";
import { dragon } from "../components/app/learn/world/dragon";
import * as figures from "../components/app/learn/world/figures";
import { light, newRenderer, studio } from "../components/app/learn/world/studio";
import { IDEAS } from "../lib/learn";

/** Pictures of the clay figures for the screens that do not run the 3D scene. See render-figures.mjs. */
type Picture = { name: string; width: number; x: [number, number]; y: [number, number]; make: () => Group; turn?: number; above?: number };
const pictures: Picture[] = [];
const FIGURE = { width: 640, x: [-1.95, 1.95], y: [-0.14, 3.62] } as const;
const put = (name: string, make: () => Group, frame: Partial<Picture> = {}) => pictures.push({ ...(FIGURE as unknown as Picture), name, make: () => bake(make()), ...frame });

for (const idea of IDEAS) for (const mood of ["calm", "hurt", "bite"] as const) put(mood === "calm" ? idea : `${idea}-${mood}`, () => figures.MONSTERS[idea](mood), { turn: -0.16 });
for (const mood of ["calm", "happy", "hurt"] as const) put(mood === "calm" ? "cub" : `cub-${mood}`, () => figures.leopard(mood), { width: 520, x: [-1.35, 1.6], y: [-0.1, 2.9], turn: 0.3 });

const DRAGON = { width: 760, x: [-3.2, 3.2], y: [-0.2, 5.2] } as unknown as Picture;
const part = (name: string, beaten: boolean, pick: (rig: ReturnType<typeof dragon>) => Group["children"]) => pictures.push({ ...DRAGON, name, make: () => { const rig = dragon(beaten ? IDEAS : []), group = new Group(); group.add(...pick(rig)); return group; } });
pictures.push({ ...DRAGON, name: "dragon", make: () => dragon().group });
part("dragon-rear", false, ({ behind }) => [behind]);
part("dragon-body", false, ({ body }) => [body]);
IDEAS.forEach((idea, index) => { for (const down of [false, true]) part(`dragon-${idea}${down ? "-down" : ""}`, down, ({ heads }) => [heads[index].line, heads[index].group]); });

put("coin", () => figures.coin(), { width: 420, x: [-1.35, 1.35], y: [-1.35, 1.35], turn: 0.45, above: 0.1 });
put("yurt", () => figures.yurt(), { width: 420, x: [-1.6, 1.6], y: [-0.5, 2.3], above: 0.25 });
put("fir", () => figures.fir(["#0a5c36", "#3fd45a"]), { width: 260, x: [-0.85, 0.85], y: [-0.12, 2.2], above: 0.2 });
put("fir-blue", () => figures.fir(["#2a1f8a", "#7f9bff"]), { width: 260, x: [-0.85, 0.85], y: [-0.12, 2.2], above: 0.2 });
put("bush", () => figures.bush(["#2f8f1a", "#b4f03c"]), { width: 260, x: [-0.85, 0.85], y: [-0.12, 0.85], above: 0.2 });
put("balbal", () => figures.balbal(["#a59bb0", "#efe8f5"]), { width: 220, x: [-0.6, 0.6], y: [-0.12, 2.0], turn: 0.3, above: 0.15 });
put("cloud", () => figures.cloud(), { width: 420, x: [-1.6, 1.6], y: [-0.1, 1.4] });
put("peaks", () => figures.mountain(["#3a2ac0", "#8f7dff"]), { width: 760, x: [-2.7, 2.7], y: [-0.1, 2.95], above: 0.12 });
put("peaks-red", () => figures.mountain(["#7a0f2c", "#ff5a3c"], ["#ffd9b0", "#fff6e6"]), { width: 760, x: [-2.7, 2.7], y: [-0.1, 2.95], above: 0.12 });
for (const [name, top, side] of [["step", ["#f3eee6", "#ffffff"], ["#b9b0c4", "#e4dcec"]], ["step-now", ["#ff8a1f", "#ffc21a"], ["#b8330a", "#ff5a1f"]], ["step-done", ["#7de05a", "#c6f04a"], ["#1f7a3a", "#33b45a"]]] as [string, [string, string], [string, string]][]) put(name, () => figures.pedestal(top, side), { width: 420, x: [-1.4, 1.4], y: [-0.85, 1.4], above: 0.62 });
put("pebble", () => figures.pebble(["#cfc4d8", "#ffffff"]), { width: 120, x: [-0.56, 0.56], y: [-0.2, 0.44], above: 0.62 });

for (const idea of IDEAS) for (const gold of [false, true]) put(`yurt-${idea}${gold ? "-gold" : ""}`, () => figures.YURT[idea](gold), { width: 640, x: [-2.35, 2.35], y: [-0.62, 2.72], above: 0.24 });

const renderer = newRenderer(undefined, true);
const env = studio(renderer);
Object.assign(window, {
  names: pictures.map(({ name }) => name),
  draw(name: string) {
    const { make, width, x, y, turn = 0, above = 0.1 } = pictures.find((picture) => picture.name === name)!;
    const scene = new Scene();
    scene.environment = env;
    light(scene, 5, 2048);
    const holder = new Group();
    holder.add(make()); holder.rotation.y = turn; scene.add(holder);
    const w = x[1] - x[0], h = y[1] - y[0], height = Math.round((width * h) / w), far = 24;
    const camera = new PerspectiveCamera((Math.atan(h / 2 / far) * 360) / Math.PI, w / h, 1, 60), cx = (x[0] + x[1]) / 2, cy = (y[0] + y[1]) / 2;
    camera.position.set(cx, cy + Math.sin(above) * far, Math.cos(above) * far); camera.lookAt(cx, cy, 0);
    // Drawn twice as large and made smaller afterwards: smooth edges.
    renderer.setPixelRatio(2); renderer.setSize(width, height); renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/png");
  },
});
