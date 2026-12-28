import { CanvasTexture, Color, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, SphereGeometry, Vector3 } from "three";
import { Body, Plane, Sphere, Vec3, World as Physics } from "cannon-es";
import type { Idea } from "@/lib/learn";
import { bake, gloss, metal, paint } from "./clay";
import { dragon } from "./dragon";
import { coin, leopard, MONSTERS, type Slice } from "./figures";
import { light, newRenderer, studio } from "./studio";

/** What the page tells the world on every frame. `at` counts screens: 0 the dragon, 1 the coin, 2 to 8 the monsters, 9 the pile. `burst` opens the coin. */
export type Moment = { at: number; turn: number; burst: number; pointer: { x: number; y: number; live: boolean } };
export type World = { resize: (width: number, height: number) => void; frame: (now: number, moment: Moment) => void; poke: () => void; dispose: () => void };

const V = 10, FOV = 28, FAR = V / 2 / Math.tan((FOV / 2) * (Math.PI / 180));
const clamp = (value: number, from = 0, to = 1) => Math.min(to, Math.max(from, value));
const ease = (t: number) => t * t * (3 - 2 * t);
const back = (t: number) => 1 + 2.1 * (t - 1) ** 3 + 1.1 * (t - 1) ** 2;

function shade() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext("2d")!, blur = pen.createRadialGradient(64, 64, 4, 64, 64, 64);
  blur.addColorStop(0, "rgba(20,8,30,.5)"); blur.addColorStop(0.55, "rgba(20,8,30,.2)"); blur.addColorStop(1, "rgba(20,8,30,0)");
  pen.fillStyle = blur; pen.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

/** The scene behind the landing page. Everything in it is made in code: no models and no pictures are loaded. */
export function createWorld(canvas: HTMLCanvasElement, order: Idea[], slices: Slice[]): World {
  const phone = window.innerWidth < 768;
  const renderer = newRenderer(canvas);
  let density = Math.min(window.devicePixelRatio || 1, phone ? 2 : 1.75);
  renderer.setPixelRatio(density);
  const scene = new Scene();
  scene.environment = studio(renderer);
  light(scene, 7, phone ? 1024 : 2048);
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 80);
  camera.position.set(0, 0.6, FAR); camera.lookAt(0, 0, 0);

  const soft = new MeshBasicMaterial({ map: shade(), transparent: true, depthWrite: false });
  const shadow = () => { const mesh = new Mesh(new PlaneGeometry(1, 1), soft); mesh.renderOrder = -1; scene.add(mesh); return mesh; };

  const beast = dragon();
  scene.add(beast.group);
  const cub = bake(leopard("calm"));
  scene.add(cub);
  const under = shadow(), underCub = shadow();

  const gold = bake(coin());
  scene.add(gold);
  // The same coin, thick enough to be opened. The first slice lies at the bottom.
  const stack = new Group();
  const total = slices.reduce((sum, { thick }) => sum + thick, 0);
  let level = -total / 2;
  const layers = slices.map((slice) => { const mesh = bake(coin(slice)); mesh.userData.rest = level + slice.thick / 2; level += slice.thick; stack.add(mesh); return mesh; });
  scene.add(stack);

  const figures = order.map((idea) => { const calm = bake(MONSTERS[idea]("calm")), holder = new Group(); holder.add(calm); scene.add(holder); return holder; });
  const underFigure = shadow();

  const dummy = new Object3D();
  const crumbs = new InstancedMesh(paint(new SphereGeometry(1, 14, 10), "#ffffff"), gloss, 60);
  const tints = ["#ffc21a", "#ff9d00", "#ffe27a", "#ff5a1f"].map((value) => new Color(value));
  const way = Array.from({ length: 60 }, (_, i) => { const a = i * 2.39996, up = (i % 9) / 9 - 0.35; crumbs.setColorAt(i, tints[i % 4]); return new Vector3(Math.cos(a) * (0.7 + (i % 5) * 0.16), up * 1.3, Math.sin(a) * 0.9); });
  crumbs.frustumCulled = false;
  scene.add(crumbs);

  const small = gold.children[0] as Mesh;
  const rain = new InstancedMesh(small.geometry, metal, phone ? 9 : 14);
  rain.frustumCulled = false;
  scene.add(rain);

  // ---- The pile. Bodies are made of balls: cheap, and clay rolls anyway. ----
  const physics = new Physics({ gravity: new Vec3(0, -16, 0), allowSleep: true });
  physics.defaultContactMaterial.friction = 0.35; physics.defaultContactMaterial.restitution = 0.28;
  const walls = [new Body({ mass: 0, shape: new Plane() }), new Body({ mass: 0, shape: new Plane() }), new Body({ mass: 0, shape: new Plane() }), new Body({ mass: 0, shape: new Plane() }), new Body({ mass: 0, shape: new Plane() })];
  walls[0].quaternion.setFromEuler(-Math.PI / 2, 0, 0); walls[1].quaternion.setFromEuler(0, Math.PI / 2, 0); walls[2].quaternion.setFromEuler(0, -Math.PI / 2, 0); walls[4].quaternion.setFromEuler(0, Math.PI, 0);
  const finger = new Body({ mass: 0, type: Body.KINEMATIC, shape: new Sphere(0.75) });
  for (const body of [...walls, finger]) physics.addBody(body);
  type Item = { body: Body; view: Group; size: number; shift: number; drop: number };
  const pile: Item[] = [];
  let piled = false, half = 5, left = -5;
  function fill() {
    const count = phone ? 17 : 28, size = phone ? 0.5 : 0.62;
    for (let i = 0; i < count; i++) {
      const money = i % 4 === 3, view = new Group();
      const mesh = money ? gold.clone() : figures[(i - Math.floor(i / 4)) % 7].children[0].clone();
      const k = money ? size * 0.72 : size;
      mesh.scale.setScalar(k);
      if (!money) mesh.position.y = -1.35 * k;
      view.add(mesh); view.visible = false; scene.add(view);
      const body = new Body({ mass: money ? 0.6 : 1.4, linearDamping: 0.08, angularDamping: 0.25, sleepSpeedLimit: 0.25, sleepTimeLimit: 0.8 });
      if (money) body.addShape(new Sphere(k * 0.95));
      else { body.addShape(new Sphere(k * 0.98), new Vec3(0, k * 0.36, 0)); body.addShape(new Sphere(k * 0.98), new Vec3(0, -k * 0.36, 0)); }
      pile.push({ body, view, size: k, shift: ((i * 0.618) % 1) * 2 - 1, drop: i });
    }
  }
  function settle(on: boolean) {
    if (!pile.length) fill();
    piled = on;
    for (const { body, view, shift, drop } of pile) {
      physics.removeBody(body);
      view.visible = on;
      if (!on) continue;
      body.position.set((left + half) / 2 + (shift * (half - left)) / 2.6, 7 + drop * 0.95, (drop % 3) * 0.5 - 0.5);
      body.velocity.set(0, -3, 0); body.angularVelocity.set(Math.sin(drop * 3) * 3, Math.cos(drop * 5) * 3, Math.sin(drop * 7) * 3);
      body.quaternion.setFromEuler(drop, drop * 2, drop * 3);
      body.wakeUp();
      physics.addBody(body);
    }
  }

  let width = 1, height = 1, seen = 5, wide = false;
  const target = new Vector3(), place = new Vector3(0, 3, 2), pull = new Vector3(), spin = new Quaternion();
  let last = 0, slow = 0, frames = 0, poked = 0;

  function resize(w: number, h: number) {
    if (!w || !h) return;
    width = w; height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    seen = (V * w) / h; wide = w / h > 1.05; half = seen / 2;
    // The pile leaves room for the text: beside it on a wide screen, above it on a phone.
    walls[0].position.set(0, wide ? -V / 2 + 0.2 : -1.35, 0); left = wide ? -seen / 2 + (490 / w) * seen : -half; walls[1].position.set(left, 0, 0); walls[2].position.set(half, 0, 0); walls[3].position.set(0, 0, -1.7); walls[4].position.set(0, 0, 1.5);
  }

  function frame(now: number, { at, turn, burst, pointer }: Moment) {
    const time = now / 1000, step = Math.min(0.05, last ? time - last : 0.016);
    last = time;
    // A slow phone gets fewer points rather than fewer frames.
    if (frames++ > 40 && step > 0.03) slow++; else if (slow) slow -= 0.5;
    if (slow > 40 && density > 1) { density = Math.max(1, density - 0.4); renderer.setPixelRatio(density); renderer.setSize(width, height, false); slow = 0; }

    // The coin follows the finger; without one it drifts in front of the heads.
    target.set(pointer.x * seen * 0.5 * 0.86, pointer.y * V * 0.5 * 0.86, 2);
    if (!pointer.live) target.set(Math.sin(time * 0.8) * Math.min(seen * 0.36, 4.4), (wide ? 1.6 : 2.6) + Math.sin(time * 1.3) * 0.8, 2.2);
    pull.copy(target).sub(place);
    place.addScaledVector(pull, 1 - Math.exp(-step * 5));

    // ---- 0: the dragon ----
    const gone = ease(clamp((at - 0.12) / 0.7)), here = at < 0.98;
    beast.group.visible = under.visible = cub.visible = underCub.visible = here;
    if (here) {
      const size = Math.min((seen * 0.97) / 5.5, wide ? 1.62 : 1.5), x = wide ? seen * 0.06 : 0, y = wide ? -4.4 : -1.75;
      beast.group.scale.setScalar(size * (1 - gone * 0.2));
      beast.group.position.set(x, y - gone * 11, -gone * 2);
      beast.group.rotation.y = place.x * 0.035;
      pull.copy(place).sub(beast.group.position).divideScalar(size);
      beast.update(time, pull, Math.max(0, Math.sin(time * 2.2)) * 0.5 + poked);
      under.position.set(x, y - gone * 11, -0.4); under.scale.set(size * 5.4, size * 0.95, 1);
      const cs = wide ? 1.1 : 0.66, cx = wide ? seen * 0.37 : -seen * 0.35, cy = (wide ? -4.55 : -2.3) - gone * 9;
      cub.scale.setScalar(cs * (1 + Math.sin(time * 2.4) * 0.012)); cub.position.set(cx, cy + Math.abs(Math.sin(time * 2.4)) * 0.04, 1.6);
      cub.rotation.set(0, (wide ? -0.4 : 0.35) + place.x * 0.05, 0);
      underCub.position.set(cx, cy + 0.05, 1.2); underCub.scale.set(cs * 2.6, cs * 0.6, 1);
    }
    poked *= 0.94;

    // ---- 0 to 1: the coin flies to the middle and opens ----
    const near = ease(clamp((at - 0.15) / 0.75)), leave = ease(clamp((at - 1.05) / 0.75)), big = wide ? 2.05 : Math.min(1.65, seen * 0.33), cy = wide ? 0.1 : 1.55;
    const open = ease(clamp(burst)) * (1 - leave), whole = at < 0.9;
    gold.visible = whole;
    gold.position.copy(place).lerp(pull.set(0, cy, 0), near);
    gold.scale.setScalar(0.5 + (big - 0.5) * near + poked * 0.12);
    gold.rotation.set(Math.sin(time) * 0.25 - near * 0.95, time * 1.6 * (1 - near) + place.x * 0.2 * (1 - near), Math.sin(time * 0.7) * 0.12 * (1 - near));
    stack.visible = at >= 0.9 && at < 1.85;
    if (stack.visible) {
      const thin = clamp((at - 0.9) / 0.1) * 0.75 + 0.25;
      // The coin ends where all money ends that nobody looked after: in the mouth of the first monster.
      stack.position.set(0, cy - leave * 1.2, leave * 2); stack.scale.set(big * (1 - leave * 0.93), big * (1 - leave * 0.93), big * thin * (1 - leave * 0.93));
      stack.rotation.set(-0.95 - open * 0.17, 0, 0); stack.rotateZ(turn * 1.8 + leave * 5);
      const gap = wide ? 0.62 : 0.78;
      layers.forEach((layer, index) => { layer.position.z = layer.userData.rest + (index - (layers.length - 1) / 2) * gap * open; layer.rotation.z = (index - 1) * open * 0.5; });
    }
    const spray = clamp(burst * 1.5);
    crumbs.visible = spray > 0.02 && spray < 1 && at < 1.5;
    if (crumbs.visible) {
      way.forEach((to, index) => {
        const t = clamp(spray * 1.25 - (index % 5) * 0.05);
        dummy.position.set(to.x * (1 + t * 5.2) * (wide ? 1.15 : 0.62), cy + to.y * (0.6 + t * 4) - t * t * 2.4, to.z * (1 + t * 3));
        dummy.scale.setScalar((0.05 + (index % 4) * 0.025) * Math.sin(Math.PI * clamp(t * 0.98 + 0.02))); dummy.updateMatrix(); crumbs.setMatrixAt(index, dummy.matrix);
      });
      crumbs.instanceMatrix.needsUpdate = true;
    }

    // ---- 2 to 8: one monster for each screen ----
    underFigure.visible = false;
    figures.forEach((figure, index) => {
      const far = at - (index + 2), on = Math.abs(far) < 0.96;
      figure.visible = on;
      if (!on) return;
      const come = clamp(1 + far / 0.62), go = clamp((far - 0.3) / 0.64), size = wide ? 2.55 : Math.min(1.7, seen * 0.305), base = wide ? -4.0 : -1.4, side = index % 2 ? 1 : -1;
      const grown = come < 1 ? back(come) : 1;
      figure.scale.setScalar(Math.max(0.001, size * grown * (1 + go * 0.5)));
      figure.position.set(wide ? side * -seen * 0.02 : 0, base - (1 - come) * 2 - go * go * 13, go * 3 + 0.2);
      figure.rotation.set(-pointer.y * 0.1, (1 - ease(come)) * -side * 5 + (turn - 0.5) * 0.7 * side * (Math.abs(far) < 0.5 ? 1 : 0) + pointer.x * 0.4, Math.sin(time * 1.8) * 0.02 - go * side * 0.4);
      // Clay breathes.
      const breath = Math.sin(time * 2.6) * 0.012; figure.scale.x *= 1 + breath; figure.scale.y *= 1 - breath;
      if (come > 0.5 && go < 0.4) { underFigure.visible = true; underFigure.position.set(figure.position.x, base + 0.05, -0.3); underFigure.scale.set(size * 3 * grown, size * 0.6, 1); }
    });
    const money = clamp(Math.min(at - 1.7, 8.7 - at) * 3);
    rain.visible = money > 0;
    if (rain.visible) {
      for (let i = 0; i < rain.count; i++) {
        // Near the edges, some in front of the monster and some behind it.
        const side = i % 2 ? 1 : -1, depth = (i % 3) * 2.1 - 2.4, lane = side * seen * (0.3 + ((i * 0.37) % 1) * 0.2);
        const y = ((((i * 0.618 + at * 0.45 * (1 + depth * 0.14)) % 1) + 1) % 1) * (V + 4) - (V + 4) / 2;
        dummy.position.set(lane, y, depth); dummy.rotation.set(time * 0.5 + i, time * 0.7 + i * 2 + at * 2, 0); dummy.scale.setScalar((0.2 + (i % 4) * 0.07) * money * (wide ? 1.15 : 0.8)); dummy.updateMatrix(); rain.setMatrixAt(i, dummy.matrix);
      }
      rain.instanceMatrix.needsUpdate = true;
    }

    // ---- 9: everything falls down at once ----
    const last9 = at > 8.35;
    if (last9 !== piled) settle(last9);
    if (piled) {
      finger.position.set(pointer.live ? pointer.x * seen * 0.5 : 0, pointer.live ? pointer.y * V * 0.5 : 60, 0.2);
      if (pointer.live) for (const { body } of pile) body.wakeUp();
      physics.step(1 / 60, step, 3);
      for (const { body, view } of pile) { view.position.set(body.position.x, body.position.y, body.position.z); view.quaternion.copy(spin.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w)); if (body.position.y < -9) body.position.set((left + half) / 2, 7, 0); }
    }
    renderer.render(scene, camera);
  }

  return {
    resize, frame,
    poke: () => { poked = 1; if (piled) for (const { body } of pile) { body.wakeUp(); body.velocity.y += 5 + Math.random() * 5; body.velocity.x += (Math.random() - 0.5) * 5; } },
    dispose: () => { scene.traverse((item) => { if (item instanceof Mesh) item.geometry.dispose(); }); scene.environment?.dispose(); soft.map?.dispose(); soft.dispose(); renderer.dispose(); },
  };
}
