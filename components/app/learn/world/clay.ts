import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Euler, Float32BufferAttribute, Group, LatheGeometry, Matrix4, Mesh, MeshPhysicalMaterial, Quaternion, SphereGeometry, Vector2, Vector3,
} from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Modelling clay for the figures of the course: soft shapes, a colour that may change from bottom to top, and `bake`, which
 * presses a figure into two meshes (matt and shiny), so a whole crowd of them stays cheap on a phone.
 */
export type P = [number, number, number];
export type Paint = string | [from: string, to: string];

export const clay = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.46, clearcoat: 0.5, clearcoatRoughness: 0.3, side: DoubleSide });
export const gloss = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 });
export const metal = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.27, metalness: 0.18, clearcoat: 1, clearcoatRoughness: 0.12, side: DoubleSide });
const SURFACES = { clay, gloss, metal };
type Surface = keyof typeof SURFACES;

export function paint(geometry: BufferGeometry, color: Paint) {
  const position = geometry.getAttribute("position");
  const [from, to] = (typeof color === "string" ? [color, color] : color).map((value) => new Color(value));
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const colors = new Float32Array(position.count * 3), mix = new Color();
  for (let i = 0; i < position.count; i++) mix.lerpColors(from, to, (position.getY(i) - min.y) / (max.y - min.y || 1)).toArray(colors, i * 3);
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  return geometry;
}

export type Place = { at?: P; turn?: P; size?: number | P; surface?: Surface };
export function add(group: Group, geometry: BufferGeometry, color: Paint, { at = [0, 0, 0], turn = [0, 0, 0], size = 1, surface = "clay" }: Place = {}) {
  const mesh = new Mesh(paint(geometry, color), SURFACES[surface]);
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  if (typeof size === "number") mesh.scale.setScalar(size); else mesh.scale.set(...size);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export const ball = (rx: number, ry = rx, rz = rx, detail = 40) => new SphereGeometry(1, detail, Math.round(detail * 0.7)).scale(rx, ry, rz);

/** A limb, a horn, a neck: a line with its own thickness at every point, closed softly at both ends. */
export function tube(points: P[], thick: (t: number) => number, segments = 36, around = 14) {
  const geometry = new BufferGeometry();
  const count = (segments + 1) * (around + 1);
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(count * 3), 3));
  const index: number[] = [];
  for (let i = 0; i < segments; i++) for (let j = 0; j < around; j++) {
    const a = i * (around + 1) + j, b = a + around + 1;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  geometry.setIndex(index);
  shapeTube(geometry, points.map((point) => new Vector3(...point)), thick, segments, around);
  return geometry;
}
const X = new Vector3(), Y = new Vector3(), T = new Vector3(), C = new Vector3(), N = new Vector3();
/** Moves an existing tube to a new line. Cheap enough for every frame. */
export function shapeTube(geometry: BufferGeometry, points: Vector3[], thick: (t: number) => number, segments = 36, around = 14) {
  const curve = new CatmullRomCurve3(points, false, "centripetal");
  const position = geometry.getAttribute("position") as BufferAttribute, normal = geometry.getAttribute("normal") as BufferAttribute;
  X.set(0, 0, 1);
  for (let i = 0; i <= segments; i++) {
    // Rings gather towards the ends, where the cap is.
    const t = (1 - Math.cos((i / segments) * Math.PI)) / 2;
    curve.getPoint(t, C);
    curve.getTangent(t, T);
    X.addScaledVector(T, -X.dot(T));
    if (X.lengthSq() < 1e-6) X.set(1, 0, 0).addScaledVector(T, -T.x);
    X.normalize();
    Y.crossVectors(T, X);
    const cap = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, 1 - Math.min(t, 1 - t) / 0.05), 2)));
    const radius = thick(t) * cap;
    for (let j = 0; j <= around; j++) {
      const angle = (j / around) * Math.PI * 2;
      N.copy(X).multiplyScalar(Math.cos(angle)).addScaledVector(Y, Math.sin(angle));
      const at = i * (around + 1) + j;
      position.setXYZ(at, C.x + N.x * radius, C.y + N.y * radius, C.z + N.z * radius);
      const lean = cap < 1 ? (t < 0.5 ? -1 : 1) * Math.sqrt(1 - cap * cap) : 0;
      N.multiplyScalar(Math.max(cap, 0.001)).addScaledVector(T, lean).normalize();
      normal.setXYZ(at, N.x, N.y, N.z);
    }
  }
  position.needsUpdate = normal.needsUpdate = true;
  geometry.boundingSphere = null;
}

/** A soft box with enough points in it to be bent. */
export function pillow(w: number, h: number, d: number, radius: number, nx = 28, ny = 36, nz = 6, bend?: (point: Vector3) => void) {
  const geometry = mergeVertices(new BoxGeometry(w, h, d, nx, ny, nz).deleteAttribute("uv").deleteAttribute("normal"), 1e-4);
  const position = geometry.getAttribute("position"), point = new Vector3(), inner = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    inner.set(Math.max(-w / 2 + radius, Math.min(w / 2 - radius, point.x)), Math.max(-h / 2 + radius, Math.min(h / 2 - radius, point.y)), Math.max(-d / 2 + radius, Math.min(d / 2 - radius, point.z)));
    point.sub(inner);
    if (point.lengthSq() > 0) point.setLength(radius);
    point.add(inner);
    bend?.(point);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function lathe(profile: [number, number][], around = 56) {
  const curve = new CatmullRomCurve3(profile.map(([x, y]) => new Vector3(x, y, 0)), false, "centripetal").getPoints(profile.length * 8);
  return new LatheGeometry(curve.map(({ x, y }) => new Vector2(Math.max(0, x), y)), around);
}
/** The same with sharp corners where the points say so. */
export const turned = (profile: [number, number][], around = 72) => new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), around);

/** Flat clay pressed onto a curved front: mouths, bellies, spots. `line` is a closed outline seen from the front, `front` gives the depth under a point. */
export function press(line: [number, number][], front: (x: number, y: number) => number, lift = 0.03, smooth = true) {
  const flat = line.map(([x, y]) => new Vector3(x, y, 0));
  const edge = smooth ? new CatmullRomCurve3(flat, true, "centripetal").getSpacedPoints(64).slice(0, -1) : flat;
  const cx = edge.reduce((sum, { x }) => sum + x, 0) / edge.length, cy = edge.reduce((sum, { y }) => sum + y, 0) / edge.length;
  const rings = 8, count = edge.length, values: number[] = [cx, cy, front(cx, cy) + lift], index: number[] = [];
  for (let r = 1; r <= rings + 1; r++) for (const { x, y } of edge) {
    const k = Math.min(r, rings) / rings, px = cx + (x - cx) * k, py = cy + (y - cy) * k;
    // The last ring goes down into the body, so the edge looks round and not cut out of paper.
    values.push(px, py, front(px, py) + (r > rings ? -0.06 : lift * Math.sqrt(1 - Math.pow(k, 6) * 0.75)));
  }
  for (let j = 0; j < count; j++) {
    const next = (j + 1) % count;
    index.push(0, 1 + j, 1 + next);
    for (let r = 0; r < rings; r++) { const a = 1 + r * count + j, b = 1 + r * count + next; index.push(a, a + count, b, b, a + count, b + count); }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(values, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Outlines may be drawn either way round: the front always looks at the viewer.
  if (geometry.getAttribute("normal").getZ(0) < 0) { geometry.setIndex(index.map((_, i) => index[i - (i % 3) + 2 - (i % 3)])); geometry.computeVertexNormals(); }
  return geometry;
}
export const onBall = (rx: number, ry: number, rz: number, [cx, cy, cz]: P = [0, 0, 0]) => (x: number, y: number) => cz + rz * Math.sqrt(Math.max(0.02, 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2));

export type Look = { x?: number; y?: number; lid?: number; tilt?: number; skin?: Paint; white?: string; pupil?: number; mood?: "calm" | "hurt" | "happy" };
/** An eye that catches the light. `lid` from 0 (wide open) to 1 (nearly shut), `tilt` makes it cross. */
export function eye(group: Group, at: P, r: number, { x = 0, y = 0, lid = 0, tilt = 0, skin = "#fff", white = "#ffffff", pupil = 0.56, mood = "calm" }: Look = {}) {
  const [ex, ey, ez] = at;
  if (mood !== "calm") {
    const s = r * 1.05, side = Math.sign(ex) || 1;
    const line: P[] = mood === "hurt" ? [[side * s, s * 0.8, 0], [-side * s * 0.75, 0, s * 0.25], [side * s, -s * 0.8, 0]] : [[-s, -s * 0.3, 0], [0, s * 0.62, s * 0.25], [s, -s * 0.3, 0]];
    add(group, tube(mood === "hurt" ? [line[0], [line[0][0] * 0.4, line[0][1] * 0.58, s * 0.12], line[1], [line[2][0] * 0.4, line[2][1] * 0.58, s * 0.12], line[2]] : line, () => r * 0.24, 30, 10), INK, { at: [ex, ey, ez + r * 0.55], surface: "gloss" });
    return;
  }
  add(group, ball(r, r * 1.08, r * 0.9, 32), white, { at, surface: "gloss" });
  const px = ex + x * r * 0.42, py = ey + y * r * 0.42;
  add(group, ball(r * pupil, r * pupil * 1.12, r * 0.4, 28), INK, { at: [px, py, ez + r * 0.62], surface: "gloss" });
  add(group, ball(r * 0.17, r * 0.17, r * 0.09, 14), "#ffffff", { at: [px + r * 0.17, py + r * 0.24, ez + r * 0.99], surface: "gloss" });
  if (lid > 0) add(group, new SphereGeometry(r * 1.12, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.08, 1), skin, { at, turn: [-0.55 + lid * 1.15, 0, tilt] });
}
export const INK = "#17131f";

export const horn = (group: Group, points: P[], r: number, color: Paint, tip = 0.12) => add(group, tube(points, (t) => r * (1 - t * (1 - tip)), 24, 12), color);
export const limb = (group: Group, points: P[], r: number, color: Paint) => add(group, tube(points, () => r, 24, 12), color);

/** A row of teeth along a line, each one pointing the given way. */
export function teeth(group: Group, points: P[], size: number, down: 1 | -1 = 1, color = "#fffdf5") {
  for (const point of points) add(group, tube([[0, size * 0.25, 0], [0, -size * 0.35, size * 0.05], [0, -size, 0]], (t) => size * 0.46 * (1 - t * 0.72), 12, 10), color, { at: point, turn: [0, 0, down === 1 ? 0 : Math.PI], surface: "gloss" });
}

const matrix = new Matrix4(), inverse = new Matrix4();
/** One mesh for each surface instead of dozens. Parts named with `keep` stay apart, so they can still move. */
export function bake(source: Group): Group {
  source.updateMatrixWorld(true);
  inverse.copy(source.matrixWorld).invert();
  const piles: Record<Surface, BufferGeometry[]> = { clay: [], gloss: [], metal: [] };
  source.traverse((item) => {
    if (!(item instanceof Mesh)) return;
    const surface = (Object.keys(SURFACES) as Surface[]).find((key) => SURFACES[key] === item.material)!;
    let geometry = item.geometry.clone() as BufferGeometry;
    for (const name of Object.keys(geometry.attributes)) if (!["position", "normal", "color"].includes(name)) geometry.deleteAttribute(name);
    geometry = geometry.index ? geometry.toNonIndexed() : geometry;
    piles[surface].push(geometry.applyMatrix4(matrix.multiplyMatrices(inverse, item.matrixWorld)));
  });
  const baked = new Group();
  for (const surface of Object.keys(piles) as Surface[]) {
    if (!piles[surface].length) continue;
    const mesh = new Mesh(mergeVertices(mergeGeometries(piles[surface]), 1e-4), SURFACES[surface]);
    mesh.castShadow = mesh.receiveShadow = true;
    baked.add(mesh);
  }
  return baked;
}

export const turnTo = (x: number, y: number, z: number) => new Quaternion().setFromEuler(new Euler(x, y, z));
