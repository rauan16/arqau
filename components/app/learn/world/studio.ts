import { AmbientLight, BackSide, Color, DirectionalLight, Mesh, MeshBasicMaterial, NeutralToneMapping, PCFShadowMap, PMREMGenerator, Scene, SphereGeometry, PlaneGeometry, SRGBColorSpace, type Texture, WebGLRenderer } from "three";

/** A photo studio: a large soft box above, two strips at the sides, a warm floor. Reflections of it are what makes the clay look round. */
export function studio(renderer: WebGLRenderer): Texture {
  const room = new Scene();
  room.add(new Mesh(new SphereGeometry(20, 24, 16), new MeshBasicMaterial({ color: new Color("#8f8aa0"), side: BackSide })));
  const box = (w: number, h: number, x: number, y: number, z: number, power: number, color = "#ffffff") => {
    const mesh = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    mesh.position.set(x, y, z); mesh.lookAt(0, 0, 0); room.add(mesh);
  };
  box(11, 8, -4, 11, 7, 7); box(3, 14, 13, 3, 3, 5, "#fff1e0"); box(2.4, 12, -13, 2, 1, 5, "#e8efff"); box(16, 2, 0, 9, -12, 5); box(30, 30, 0, -14, 0, 0.7, "#ffd9c0");
  const pmrem = new PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(room, 0.03);
  pmrem.dispose();
  return texture;
}

export function newRenderer(canvas?: HTMLCanvasElement, keep = false) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: keep });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

export function light(scene: Scene, reach = 6, map = 1024) {
  const sun = new DirectionalLight("#fff4e6", 2.1);
  sun.position.set(-4, 9, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(map, map);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 40 });
  sun.shadow.normalBias = 0.03; sun.shadow.radius = 5; sun.shadow.intensity = 0.55;
  scene.add(sun, sun.target, new AmbientLight("#ffffff", 0.35));
  scene.environmentIntensity = 0.62;
  return sun;
}
