import {
  Box2,
  BufferGeometry,
  CanvasTexture,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  HalfFloatType,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  type Object3D,
  PMREMGenerator,
  PerspectiveCamera,
  Plane,
  Raycaster,
  SRGBColorSpace,
  Scene,
  Shape,
  ShapeGeometry,
  Spherical,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BRASS_FILL, MM } from '../graphics/graphics-context.ts';

/**
 * A face viewed head-on. The target uses page coordinates with the pivot at (306, 396). Measure depth in points from
 * the back of the mater.
 */
export interface FaceView {
  isBack: boolean;
  x: number;
  y: number;
  depth: number;
}

/** A 3D part built from the printed pages. */
export interface ModelPart {
  /** An SVG page with the solid areas of the part filled in. */
  shape: string;
  /** Front engraving, if visible. */
  face?: string;
  /** Reverse face as seen from behind. Filled regions mark solid material. */
  backFace?: string;
  /** Distance along the axis from the back of the mater to the base, in points. */
  base: number;
  /** Layer in the exploded view. The mater is at zero, with negative layers behind and positive layers in front. */
  layer?: number;
  /** The part's thickness, in points. */
  thickness: number;
  /** Face the part towards the back of the astrolabe. */
  facesBack?: boolean;
  /** Use transparent film for the modern rete. */
  isFilm?: boolean;
  /**
   * Page x coordinate of the fold. Draw the part flat on the pivot side of this line, then rotate it 90° to stand it
   * upright.
   */
  standsAt?: number;
  /**
   * Base height for a part lying on its side. Rotate the pin 90° about the noon line so its axis points right along
   * the sheet.
   */
  liesAt?: number;
  /** Horizontal offset from the first page, in points. */
  offset?: number;
}

/** Saved camera target in points and direction from the target, both in [x, y, z] order. */
export interface CameraView {
  target: number[];
  direction: number[];
}

const BRASS = 0xc9a14a;
/** Minimum line width in points, groove slope and shading. */
const ENGRAVING = { width: 0.25, depth: 1, shade: 0.5 };
/** Resolution of the full face in pixels per point. Redraw the visible area at screen resolution when zoomed in. */
const PIXELS_PER_POINT = 4;
/** The longest side of a face's texture, in pixels. */
const TEXTURE_SIZE = 4096;
/** Samples per curve on the outline. */
const CURVE_SEGMENTS = 64;
/** Front view. */
const FRONT = new Vector3(0, 0, 1);
/** Rear view. */
const BEHIND = new Vector3(0, 0, -1);
/** Tilt a head-on view to reveal the separated layers, 27° up and 46° to the right. */
const LAYERS = new Vector3().setFromSphericalCoords(1, ((90 - 27) * Math.PI) / 180, (46 * Math.PI) / 180);
/** Gap between adjacent layers in the exploded view. */
const LAYER_GAP = 20 * MM;
/** Duration of a rotation or layer transition in milliseconds. */
const MOTION_TIME = 500;

const brass = new MeshStandardMaterial({ color: BRASS, metalness: 1, roughness: 0.35 });
const film = new MeshStandardMaterial({ metalness: 0, roughness: 0.1, transparent: true, opacity: 0.2 });
const loader = new SVGLoader();

/** Full-face texture and an optional high-resolution patch for the visible area. */
interface Face {
  mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  page: string;
  isFilm: boolean;
  /** Bounds in page coordinates. */
  box: Box2;
  /** Full-face resolution in pixels per point. */
  scale: number;
  /** Visible area at higher resolution, with its page bounds and scale. */
  detail?: { mesh: Mesh; box: Box2; scale: number };
}

/** A built model part and its rendered faces. */
interface BuiltPart {
  part: ModelPart;
  placed: Group;
  faces: Face[];
}

interface Viewer {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  controls: OrbitControls;
  resize: ResizeObserver;
  render: () => void;
  /** Resize the renderer and camera in CSS pixels. Skip empty containers. */
  fit: (width: number, height: number) => void;
  model?: Group;
  parts: BuiltPart[];
  /** CSS pixels per point at the target. This sets the camera distance. */
  scale: number;
}

let viewer: Viewer | undefined;
/** Discard results from earlier model requests. */
let requests = 0;
/** Discard detail renders superseded by a newer request. */
let detailRequests = 0;
let detailTimer: ReturnType<typeof setTimeout> | undefined;
/** The active animation: its requested frame and completion callback. */
let motion: { frame: number; onEnd?: () => void } | undefined;
/** Restore this orientation when switching back from the pages. */
let turnBeforePages: Vector3 | undefined;
/** Initial camera from the saved view. */
let savedCamera: CameraView | undefined;
/** Save the camera when it stops moving. */
let saveCamera: (() => void) | undefined;

/** Set up pointer controls and room lighting for reflections on the metal. */
function createViewer(): Viewer {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.toneMapping = NeutralToneMapping;
  renderer.localClippingEnabled = true;
  // Release GPU memory on reload without waiting for garbage collection.
  addEventListener('pagehide', (event) => {
    if (!event.persisted) renderer.forceContextLoss();
  });
  const scene = new Scene();
  scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new PerspectiveCamera(30, 1, 10, 10000);
  const controls = new OrbitControls(camera, renderer.domElement);
  // Default to a head-on view of the pivot. Zoom determines camera distance.
  controls.target.fromArray(savedCamera?.target ?? [0, 0, 0]);
  camera.position
    .fromArray(savedCamera?.direction ?? FRONT.toArray())
    .multiplyScalar(1300)
    .add(controls.target);
  controls.enableZoom = false;
  // Adjacent parts block some of the room light.
  const composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
  // Only the second target receives the scene. The first handles full-screen passes and needs neither depth nor
  // multisampling.
  Object.assign(composer.renderTarget1, { samples: 0, depthBuffer: false });
  composer.addPass(new RenderPass(scene, camera));
  const occlusion = new GTAOPass(scene, camera);
  occlusion.updateGtaoMaterial({ radius: 12, thickness: 10, scale: 3 });
  composer.addPass(occlusion);
  composer.addPass(new OutputPass());
  const render = () => composer.render();
  controls.addEventListener('change', () => {
    // The animation already draws each frame.
    if (motion) return;
    render();
    scheduleDetails();
  });
  // Stop the animation when the user takes control.
  controls.addEventListener('start', stopMotion);
  controls.addEventListener('end', () => saveCamera?.());
  const fit = (width: number, height: number) => {
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    composer.setPixelRatio(window.devicePixelRatio);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const resize = new ResizeObserver(([{ contentRect }]) => {
    fit(contentRect.width, contentRect.height);
    placeCamera();
    render();
    scheduleDetails();
  });
  return { renderer, scene, camera, controls, resize, render, fit, parts: [], scale: 1 };
}

/**
 * Set camera distance from the requested scale at the target. Keep the point under the pointer fixed in the target
 * plane, or anchor the target itself.
 */
function placeCamera(point?: { clientX: number; clientY: number }): void {
  if (!viewer) return;
  const { renderer, camera, controls, scale } = viewer;
  const canvas = renderer.domElement;
  if (!canvas.clientHeight) return;
  const distance = canvas.clientHeight / (2 * Math.tan((camera.fov * Math.PI) / 360) * scale);
  // Keep the far plane beyond the model at every zoom level.
  camera.far = Math.max(10000, 2 * distance);
  camera.updateProjectionMatrix();
  const anchor = controls.target.clone();
  if (point) {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const raycaster = new Raycaster();
    raycaster.setFromCamera(
      new Vector2(((point.clientX - left) / width) * 2 - 1, 1 - ((point.clientY - top) / height) * 2),
      camera,
    );
    const plane = new Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new Vector3()), controls.target);
    raycaster.ray.intersectPlane(plane, anchor);
  }
  const ratio = distance / camera.position.distanceTo(controls.target);
  camera.position.sub(anchor).multiplyScalar(ratio).add(anchor);
  controls.target.sub(anchor).multiplyScalar(ratio).add(anchor);
  controls.update();
}

/** Zoom around the pointer or, by default, the camera target. Scale is in CSS pixels per point at the target. */
export function scaleModel(scale: number, point?: { clientX: number; clientY: number }): void {
  if (!viewer) return;
  viewer.scale = scale;
  placeCamera(point);
}

/** Animate the return to the front view without changing the target or distance. Save the camera at the end. */
export function resetRotation(): void {
  if (!viewer) return;
  const step = turnStep(FRONT);
  if (step) animate([step]);
}

/** Change the viewing direction while keeping the target and distance fixed. */
function turnTo(direction: Vector3): void {
  if (!viewer) return;
  const { camera, controls } = viewer;
  const distance = camera.position.distanceTo(controls.target);
  camera.position.copy(direction).multiplyScalar(distance).add(controls.target);
  controls.update();
}

/** Map the camera target to the page facing the camera. Return nothing until a model is visible. */
export function faceView(): FaceView | undefined {
  if (!viewer) return undefined;
  const { camera, controls } = viewer;
  const isBack = camera.position.z < controls.target.z;
  const { x, y, z } = controls.target;
  return { isBack, x: isBack ? 306 - x : 306 + x, y: 396 - y, depth: z };
}

/** Restore the initial camera and register a callback to save it after each movement. */
export function watchCamera(saved: CameraView | undefined, save: () => void): void {
  savedCamera = saved;
  saveCamera = save;
}

/** Choose an oblique view to reveal the layers only when looking straight at the front or back. */
function layersOf(viewer: Viewer): Vector3 | undefined {
  const direction = directionOf(viewer);
  if (direction.distanceTo(FRONT) < 1e-6) return LAYERS;
  if (direction.distanceTo(BEHIND) < 1e-6) return new Vector3(-LAYERS.x, LAYERS.y, -LAYERS.z);
  return undefined;
}

/**
 * Save the last 3D orientation even after aligning the model to a page. Keep the saved camera if no model has
 * appeared.
 */
export function cameraView(): CameraView | undefined {
  if (!viewer) return savedCamera;
  return { target: viewer.controls.target.toArray(), direction: (turnBeforePages ?? directionOf(viewer)).toArray() };
}

/** Convert a point on a face from page to model coordinates. */
function pointOf({ isBack, x, y, depth }: FaceView): Vector3 {
  return new Vector3(isBack ? 306 - x : x - 306, 396 - y, depth);
}

/** Look straight at the face and centre the camera on the given page point. Zoom is exact at that depth. */
function showFace(view: FaceView): void {
  if (!viewer) return;
  viewer.controls.target.copy(pointOf(view));
  turnTo(view.isBack ? BEHIND : FRONT);
}

/** Direction from the target to the camera. */
function directionOf({ camera, controls }: Viewer): Vector3 {
  return camera.position.clone().sub(controls.target).normalize();
}

/**
 * Rotate towards the requested view by the shorter turn around the vertical axis. Skip the animation if already
 * aligned.
 */
function turnStep(direction: Vector3): ((fraction: number) => void) | undefined {
  const from = directionOf(viewer!);
  if (from.distanceTo(direction) < 1e-6) return undefined;
  const [start, end] = [from, direction].map((it) => new Spherical().setFromVector3(it));
  // Shortest turn about the vertical axis, in radians.
  const round = MathUtils.euclideanModulo(end.theta - start.theta + Math.PI, 2 * Math.PI) - Math.PI;
  return (fraction) => {
    const phi = MathUtils.lerp(start.phi, end.phi, fraction);
    turnTo(new Vector3().setFromSphericalCoords(1, phi, start.theta + round * fraction));
  };
}

/** Move the camera and target together to centre the given page point. Ignore shifts under half a pixel. */
function moveStep(view: FaceView): ((fraction: number) => void) | undefined {
  const { camera, controls, scale } = viewer!;
  const from = controls.target.clone();
  const to = pointOf(view);
  if (from.distanceTo(to) * scale < 0.5) return undefined;
  return (fraction) => {
    const target = from.clone().lerp(to, fraction);
    camera.position.add(target).sub(controls.target);
    controls.target.copy(target);
  };
}

/**
 * Keep the mater fixed. Offset each layer to leave LAYER_GAP between adjacent surfaces, allowing for different
 * thicknesses. Use the thickness of upright parts because the sight tops already account for their height.
 */
function layerOffsets(parts: ModelPart[]): Map<number, number> {
  // Axial extent of each layer.
  const spans = new Map<number, { back: number; front: number }>();
  for (const { base, thickness, layer = 0, facesBack } of parts) {
    const back = facesBack ? base - thickness : base;
    const span = spans.get(layer) ?? { back: Infinity, front: -Infinity };
    spans.set(layer, { back: Math.min(span.back, back), front: Math.max(span.front, back + thickness) });
  }
  const offsets = new Map([[0, 0]]);
  const layers = [...spans.keys()].sort((a, b) => a - b);
  let { back, front } = spans.get(0)!;
  for (const layer of layers.filter((layer) => layer > 0)) {
    const span = spans.get(layer)!;
    offsets.set(layer, front + LAYER_GAP - span.back);
    front = span.front + offsets.get(layer)!;
  }
  for (const layer of layers.filter((layer) => layer < 0).reverse()) {
    const span = spans.get(layer)!;
    offsets.set(layer, back - LAYER_GAP - span.front);
    back = span.back + offsets.get(layer)!;
  }
  return offsets;
}

/** Axial position of the base after applying any layer offset. */
function baseOf(part: ModelPart, offsets?: Map<number, number>): number {
  return part.base + (offsets?.get(part.layer ?? 0) ?? 0);
}

/** Animate the parts into position. Skip parts already there. */
function partsStep({ parts }: Viewer, isExploded: boolean): ((fraction: number) => void) | undefined {
  const offsets = isExploded ? layerOffsets(parts.map(({ part }) => part)) : undefined;
  const moves = parts.map(({ part, placed }) => ({ placed, from: placed.position.z, to: baseOf(part, offsets) }));
  if (moves.every(({ from, to }) => from === to)) return undefined;
  // Set the exact final position so the next animation detects no residual movement.
  return (fraction) => {
    for (const { placed, from, to } of moves) placed.position.z = MathUtils.lerp(from, to, fraction);
  };
}

/**
 * Redraw after each step over MOTION_TIME. Pass eased progress from 0 to 1, then call onEnd. Replacing an animation
 * stops it without calling its callback.
 */
function animate(steps: ((fraction: number) => void)[], onEnd?: () => void): void {
  if (motion) cancelAnimationFrame(motion.frame);
  const start = performance.now();
  const frame = (now: number) => {
    const time = Math.min((now - start) / MOTION_TIME, 1);
    const fraction = time < 0.5 ? 4 * time ** 3 : 1 - (2 - 2 * time) ** 3 / 2;
    for (const step of steps) step(fraction);
    viewer!.render();
    if (time < 1) {
      motion!.frame = requestAnimationFrame(frame);
      return;
    }
    motion = undefined;
    scheduleDetails();
    saveCamera?.();
    onEnd?.();
  };
  motion = { frame: requestAnimationFrame(frame), onEnd };
}

/** Let the pointer take over at the current position and run the completion callback. */
function stopMotion(): void {
  if (!motion) return;
  const { frame, onEnd } = motion;
  cancelAnimationFrame(frame);
  motion = undefined;
  onEnd?.();
}

/**
 * Align the assembled model with the page and centre the camera on the requested point. Call onEnd after the
 * animation. Return false without calling it if the model is absent or already aligned.
 */
export function straighten(view: FaceView, onEnd: () => void): boolean {
  if (!viewer?.model) return false;
  const face = view.isBack ? BEHIND : FRONT;
  const steps = [partsStep(viewer, false), turnStep(face), moveStep(view)].filter((step) => step !== undefined);
  if (!steps.length) return false;
  turnBeforePages = directionOf(viewer);
  animate(steps, onEnd);
  return true;
}

/** Project the model bounds relative to the camera target, in points at the target depth. */
function projectedBounds(): Box2 | undefined {
  if (!viewer?.model) return undefined;
  const { camera, controls, model } = viewer;
  camera.updateMatrixWorld();
  model.updateMatrixWorld();
  const distance = camera.position.distanceTo(controls.target);
  const extent = new Box2();
  const point = new Vector3();
  const projectedPoint = new Vector2();
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const positions = object.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      extent.expandByPoint(projectedPoint.set((point.x * distance) / -point.z, (point.y * distance) / -point.z));
    }
  });
  return extent;
}

/** Projected width and height in points at the target depth. */
export function modelSize(): { width: number; height: number } | undefined {
  const size = projectedBounds()?.getSize(new Vector2());
  return size && { width: size.x, height: size.y };
}

/** Centre the model below the toolbar. The vertical offset is in CSS pixels from the centre of the canvas. */
export function centreModel(offsetY: number): void {
  const extent = projectedBounds();
  if (!viewer || !extent) return;
  const { camera, controls, scale } = viewer;
  const { x, y } = extent.getCenter(new Vector2());
  const offset = new Vector3()
    .setFromMatrixColumn(camera.matrixWorld, 0)
    .multiplyScalar(x)
    .add(new Vector3().setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(y + offsetY / scale));
  camera.position.add(offset);
  controls.target.add(offset);
  controls.update();
}

/**
 * Render the page region at the requested pixels per point. Keep strokes at least one pixel wide and no thinner than
 * the finest engraving. Expose the metal through white and brass fills. Leave unprinted film transparent.
 */
async function pageTexture(
  svg: string,
  box: Box2,
  scale: number,
  isFilm: boolean,
  renderer: WebGLRenderer,
): Promise<CanvasTexture> {
  const { x, y } = box.min;
  const { x: width, y: height } = box.getSize(new Vector2());
  const [pixelWidth, pixelHeight] = [Math.ceil(width * scale), Math.ceil(height * scale)];
  const page = svg
    .replace(
      /^<svg [^>]*>/,
      `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelWidth}" height="${pixelHeight}"` +
        ` viewBox="${x} ${y} ${pixelWidth / scale} ${pixelHeight / scale}">`,
    )
    .replace(
      /stroke-width="([^"]*)"/g,
      (_, lineWidth: string) => `stroke-width="${Math.max(Number(lineWidth), ENGRAVING.width, 1 / scale)}"`,
    )
    .replaceAll(isFilm ? 'fill="#ffffff"' : `fill="${BRASS_FILL}"`, isFilm ? 'fill="none"' : 'fill="#ffffff"');
  const image = new Image();
  image.src = URL.createObjectURL(new Blob([page], { type: 'image/svg+xml' }));
  try {
    await image.decode();
  } finally {
    URL.revokeObjectURL(image.src);
  }
  const canvas = Object.assign(document.createElement('canvas'), { width: pixelWidth, height: pixelHeight });
  const context = canvas.getContext('2d')!;
  if (!isFilm) {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, pixelWidth, pixelHeight);
  }
  context.drawImage(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  if (isFilm) texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  texture.repeat.set(scale / pixelWidth, scale / pixelHeight);
  texture.offset.set((-x * scale) / pixelWidth, (-y * scale) / pixelHeight);
  return texture;
}

/** Create a material from the page texture. */
function faceMaterial(page: CanvasTexture, isFilm: boolean): MeshStandardMaterial {
  // Draw the face over the solid.
  const decalOffset = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };
  return isFilm
    ? new MeshStandardMaterial({ map: page, transparent: true, metalness: 0, roughness: 0.5, ...decalOffset })
    : new MeshStandardMaterial({
        color: BRASS,
        metalness: 1,
        roughness: 0.35,
        // Shade engraved lines as grooves in the brass.
        bumpMap: page,
        bumpScale: ENGRAVING.depth,
        aoMap: page,
        aoMapIntensity: ENGRAVING.shade,
        ...decalOffset,
      });
}

/** Release the material and its textures. */
function disposeMaterial(material: MeshStandardMaterial): void {
  (material.map ?? material.bumpMap)?.dispose();
  material.dispose();
}

/**
 * Extrude the outline to the sheet thickness and apply the visible page textures. Slope the bevels towards their
 * edges and round the hook blades and their engraved surfaces.
 */
async function buildPart(part: ModelPart, renderer: WebGLRenderer): Promise<BuiltPart> {
  const { solids, bevels, needles } = filledShapes(part.shape);
  const strips = bevels.map(({ shape }) => shape);
  const edges = bevels.map(({ edge }) => edge);
  // Leave 0.5 mm at the bevelled edge, or half the sheet thickness for thin material.
  const depth = part.thickness - Math.min(0.5 * MM, part.thickness / 2);
  const isFilm = Boolean(part.isFilm);
  const extrude = (of: Shape[]) =>
    new ExtrudeGeometry(of, { depth: part.thickness, bevelEnabled: false, curveSegments: CURVE_SEGMENTS });
  const geometries: BufferGeometry[] = [extrude(solids)];
  if (strips.length) geometries.push(slopeBevel(extrude(strips), edges, part.thickness, depth));
  geometries.push(...needles.map((needle) => halfNeedle(needle, 0, part.thickness, true)));
  const flat = onPage(...geometries.map((geometry) => new Mesh(geometry, isFilm ? film : brass)));
  const placed = new Group().add(part.standsAt === undefined ? flat : standing(flat, part.standsAt));
  const faces: Face[] = [];
  if (part.face) {
    const faceGeometries = [
      new ShapeGeometry(solids, CURVE_SEGMENTS),
      ...(strips.length ? [slopeBevel(new ShapeGeometry(strips, CURVE_SEGMENTS), edges, 0, depth)] : []),
      // Keep the rounded blades below the face of the part.
      ...needles.map((needle) => halfNeedle(needle, -part.thickness, part.thickness, false)),
    ];
    const geometry = faceGeometries.length > 1 ? mergeGeometries(faceGeometries)! : faceGeometries[0];
    const face = await buildFace(geometry, part.face, isFilm, renderer);
    face.mesh.position.z = part.thickness;
    flat.add(face.mesh);
    faces.push(face);
  }
  if (part.backFace) {
    // Rotate the back around the page centre. Account for the difference from Letter width, where the centre is at x
    // = 306.
    const { solids, bevels, needles } = filledShapes(part.backFace);
    const shapes = [...solids, ...[...bevels, ...needles].map(({ shape }) => shape)];
    const geometry = new ShapeGeometry(shapes, CURVE_SEGMENTS);
    const back = await buildFace(geometry, part.backFace, isFilm, renderer);
    const turned = new Group().add(onPage(back.mesh));
    turned.rotation.y = Math.PI;
    turned.position.x = 2 * pageShift(part.backFace);
    placed.add(turned);
    faces.push(back);
  }
  if (part.liesAt === undefined) {
    if (part.facesBack) placed.rotation.y = Math.PI;
    placed.position.set(part.offset ?? 0, 0, part.base);
    return { part, placed, faces };
  }
  // Rotate about the line through the pivot at the page centre.
  const axis = pageShift(part.shape);
  flat.position.x -= axis;
  if (part.facesBack) placed.rotation.y = Math.PI;
  placed.position.z = part.liesAt;
  const turned = new Group().add(placed);
  turned.rotation.y = Math.PI / 2;
  const positionedGroup = new Group().add(turned);
  positionedGroup.position.set((part.offset ?? 0) + axis, 0, part.base);
  return { part, placed: positionedGroup, faces };
}

/** Horizontal shift from the centre of a Letter page, half the difference in widths. */
function pageShift(page: string): number {
  return (Number(/viewBox="0 0 ([\d.]+)/.exec(page)?.[1] ?? 612) - 612) / 2;
}

/** Compare the page artwork and position before reusing a part. */
function isSamePart(a: ModelPart, b: ModelPart): boolean {
  return (Object.keys({ ...a, ...b }) as (keyof ModelPart)[]).every((key) => a[key] === b[key]);
}

/**
 * The bevel slopes towards the outline between its start and first corner. This is the outer edge of a ring or the
 * first side of a straight strip.
 */
interface Bevel {
  shape: Shape;
  edge: Vector2[];
}

/** A hook blade outline runs from the root to the tip and back. Points on opposite sides form pairs. */
interface HalfNeedle {
  shape: Shape;
  outline: Vector2[];
}

/**
 * Join each pair of points with a half ellipse. Scale its height with the blade width, from the sheet thickness at
 * the root to zero at the tip. Keep the underside flat.
 */
function halfNeedle({ outline }: HalfNeedle, height: number, thickness: number, hasUnderside: boolean): BufferGeometry {
  const [sections, steps] = [Math.floor(outline.length / 2), 8];
  const widthAt = (i: number) => outline[i].distanceTo(outline[outline.length - 1 - i]);
  const area = outline.reduce((sum, { x, y }, i) => {
    const next = outline[(i + 1) % outline.length];
    return sum + x * next.y - next.x * y;
  }, 0);
  const positions: number[] = [];
  const indices: number[] = [];
  // Add a triangle facing towards or away from the page.
  const triangle = (a: number, b: number, c: number, isUp: boolean) =>
    indices.push(...(area > 0 === isUp ? [a, b, c] : [a, c, b]));
  // Store each cross-section in order, then the underside edges.
  for (let i = 0; i < sections; i++) {
    const [left, right] = [outline[i], outline[outline.length - 1 - i]];
    // Keep the blade just below the face so it does not flicker through the bulb at the root.
    const top = 0.98 * thickness * Math.min(1, widthAt(i) / widthAt(0));
    for (let k = 0; k <= steps; k++) {
      const angle = (Math.PI * k) / steps;
      const across = (1 - Math.cos(angle)) / 2;
      const [x, y] = [left.x + (right.x - left.x) * across, left.y + (right.y - left.y) * across];
      positions.push(x, y, height + top * Math.sin(angle));
    }
  }
  const round = (i: number, k: number) => i * (steps + 1) + k;
  const flat = (i: number, isRight: number) => sections * (steps + 1) + 2 * i + isRight;
  if (hasUnderside) {
    for (let i = 0; i < sections; i++) {
      const [left, right] = [outline[i], outline[outline.length - 1 - i]];
      positions.push(left.x, left.y, height, right.x, right.y, height);
    }
  }
  for (let i = 0; i + 1 < sections; i++) {
    for (let k = 0; k < steps; k++) {
      triangle(round(i, k), round(i + 1, k), round(i, k + 1), true);
      triangle(round(i + 1, k), round(i + 1, k + 1), round(i, k + 1), true);
    }
    if (hasUnderside) {
      triangle(flat(i, 0), flat(i + 1, 0), flat(i, 1), false);
      triangle(flat(i + 1, 0), flat(i + 1, 1), flat(i, 1), false);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  // Use page coordinates to map the texture onto the blade.
  const uvs = positions.flatMap((value, i) => (i % 3 === 2 ? [] : [value]));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Follow the outline to the first turn greater than 45°. */
function firstEdge(points: Vector2[]): Vector2[] {
  const edge = points.slice(0, 2);
  for (const point of points.slice(2)) {
    const [before, last] = edge.slice(-2);
    if (last.clone().sub(before).angleTo(point.clone().sub(last)) > Math.PI / 4) break;
    edge.push(point);
  }
  return edge;
}

/**
 * Returns the solid areas, bevels and hook blades drawn on the page. White and brass fills mark the material.
 * Registration marks and side views are omitted.
 */
function filledShapes(page: string): { solids: Shape[]; bevels: Bevel[]; needles: HalfNeedle[] } {
  // Skip lines, text and registration marks before parsing. They account for most of the SVG.
  const solid = page
    .replace(/<g class="registration-marks">[^]*?<\/g>/, '')
    .replace(/<path [^>]*>/g, (path) =>
      path.includes(' fill="#ffffff"') || path.includes(` fill="${BRASS_FILL}"`) ? path : '',
    );
  const solids: Shape[] = [];
  const bevels: Bevel[] = [];
  const needles: HalfNeedle[] = [];
  for (const path of loader.parse(solid).paths) {
    const node = path.userData?.node as Element | undefined;
    if (node?.closest('.side-view')) continue;
    if (node?.closest('.bevel')) {
      // Sample each curve as often as the mesh does so their edge vertices coincide.
      const edge = firstEdge(path.subPaths[0].getPoints(CURVE_SEGMENTS));
      bevels.push(...path.toShapes().map((shape): Bevel => ({ shape, edge })));
    } else if (node?.closest('.half-needle')) {
      // Curve endpoints without the duplicate closing point.
      const points = path.subPaths[0].getPoints(1);
      const outline = points.length > 1 && points.at(-1)!.equals(points[0]) ? points.slice(0, -1) : points;
      needles.push({ shape: new Shape(outline), outline });
    } else {
      solids.push(...path.toShapes());
    }
  }
  return { solids, bevels, needles };
}

/** Lower the vertices along the selected edges to form a bevel. */
function slopeBevel<T extends BufferGeometry>(geometry: T, edges: Bevel['edge'][], height: number, depth: number): T {
  const position = geometry.getAttribute('position');
  const sides = edges.flatMap((edge) =>
    edge.slice(1).map((to, i) => ({ from: edge[i], dx: to.x - edge[i].x, dy: to.y - edge[i].y })),
  );
  for (let i = 0; i < position.count; i++) {
    // Compare to 0.01 point because the mesh stores 32-bit floats.
    if (Math.abs(position.getZ(i) - height) >= 0.01) continue;
    const [x, y] = [position.getX(i), position.getY(i)];
    const isOnEdge = sides.some(({ from, dx, dy }) => {
      const fraction = MathUtils.clamp(((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy), 0, 1);
      return Math.hypot(x - from.x - fraction * dx, y - from.y - fraction * dy) < 0.01;
    });
    if (isOnEdge) position.setZ(i, height - depth);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Map the full page onto the face using page coordinates. */
async function buildFace(
  geometry: BufferGeometry,
  page: string,
  isFilm: boolean,
  renderer: WebGLRenderer,
): Promise<Face> {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const box = new Box2(new Vector2(min.x, min.y), new Vector2(max.x, max.y)).expandByScalar(2);
  const size = box.getSize(new Vector2());
  const largest = Math.min(TEXTURE_SIZE, renderer.capabilities.maxTextureSize);
  const scale = Math.min(PIXELS_PER_POINT, largest / Math.max(size.x, size.y));
  const texture = await pageTexture(page, box, scale, isFilm, renderer);
  return { mesh: new Mesh(geometry, faceMaterial(texture, isFilm)), page, isFilm, box, scale };
}

/** Convert from page coordinates (y down, pivot at 306, 396) to model coordinates (y up, pivot at the origin). */
function onPage(...objects: Object3D[]): Group {
  const group = new Group().add(...objects);
  group.position.set(-306, 396, 0);
  group.scale.y = -1;
  return group;
}

/** Stand the flat part upright by rotating it 90° around the line at the given x coordinate. */
function standing(flat: Group, standsAt: number): Group {
  const line = standsAt - 306;
  flat.position.x -= line;
  const group = new Group().add(flat);
  group.position.x = line;
  group.rotation.y = (Math.sign(line) * Math.PI) / 2;
  return group;
}

/**
 * Find the visible page region and the resolution needed at its nearest point. Skip faces turned away from the
 * camera.
 */
function viewOf(face: Face, camera: PerspectiveCamera, screenHeight: number): { box: Box2; scale: number } | undefined {
  const plane = new Plane(new Vector3(0, 0, 1), 0).applyMatrix4(face.mesh.matrixWorld);
  const distance = plane.distanceToPoint(camera.position);
  if (distance <= 0) return undefined;
  const scale = screenHeight / (2 * distance * Math.tan((camera.fov * Math.PI) / 360));
  const box = new Box2();
  const raycaster = new Raycaster();
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    raycaster.setFromCamera(new Vector2(x, y), camera);
    const point = raycaster.ray.intersectPlane(plane, new Vector3());
    // If a corner ray misses the plane, include the whole face.
    if (!point) return { box: face.box.clone(), scale };
    const onPage = face.mesh.worldToLocal(point);
    box.expandByPoint(new Vector2(onPage.x, onPage.y));
  }
  box.intersect(face.box);
  return box.isEmpty() ? undefined : { box, scale };
}

/** Use the higher-resolution patch where available and the full texture elsewhere. */
function setDetail(face: Face, detail?: { page: CanvasTexture; box: Box2; scale: number }): void {
  if (face.detail) {
    face.mesh.remove(face.detail.mesh);
    disposeMaterial(face.detail.mesh.material as MeshStandardMaterial);
    face.detail = undefined;
    face.mesh.material.clippingPlanes = null;
  }
  if (!detail) return;
  const { min, max } = detail.box;
  // Inward-facing clipping planes around the visible region.
  const planes = [
    new Plane(new Vector3(1, 0, 0), -min.x),
    new Plane(new Vector3(-1, 0, 0), max.x),
    new Plane(new Vector3(0, 1, 0), -min.y),
    new Plane(new Vector3(0, -1, 0), max.y),
  ].map((plane) => plane.applyMatrix4(face.mesh.matrixWorld));
  const material = faceMaterial(detail.page, face.isFilm);
  material.clippingPlanes = planes;
  face.mesh.material.clippingPlanes = planes.map((plane) => plane.clone().negate());
  face.mesh.material.clipIntersection = true;
  const mesh = new Mesh(face.mesh.geometry, material);
  face.mesh.add(mesh);
  face.detail = { mesh, box: detail.box, scale: detail.scale };
}

/** Redraw visible regions where the full texture lacks detail. Restore the full texture alone when it suffices. */
async function showDetails(): Promise<void> {
  if (!viewer) return;
  const { renderer, camera, parts, render } = viewer;
  const faces = parts.flatMap((part) => part.faces);
  const request = ++detailRequests;
  const largest = Math.min(TEXTURE_SIZE, renderer.capabilities.maxTextureSize);
  await Promise.all(
    faces.map(async (face) => {
      const view = viewOf(face, camera, renderer.domElement.height);
      const size = view?.box.getSize(new Vector2());
      const scale = view && size ? Math.min(view.scale, largest / Math.max(size.x, size.y)) : 0;
      if (!view || scale < face.scale * 1.25) return setDetail(face);
      const { detail } = face;
      if (detail && detail.box.containsBox(view.box) && detail.scale >= scale && detail.scale < scale * 1.5) return;
      const page = await pageTexture(face.page, view.box, scale, face.isFilm, renderer);
      if (request !== detailRequests) return page.dispose();
      setDetail(face, { page, box: view.box, scale });
    }),
  );
  if (request === detailRequests) render();
}

/** Wait for the view to settle before redrawing fine detail. */
function scheduleDetails(): void {
  clearTimeout(detailTimer);
  detailTimer = setTimeout(() => void showDetails(), 300);
}

/** Free the model geometry and face textures. */
function dispose(model: Group): void {
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    if (object.material !== brass && object.material !== film) disposeMaterial(object.material);
  });
}

export function clearModel(): void {
  // Discard pending model builds.
  requests++;
  if (!viewer?.model) return;
  // Cancel the animation without running its completion callback.
  if (motion) cancelAnimationFrame(motion.frame);
  motion = undefined;
  viewer.scene.remove(viewer.model);
  dispose(viewer.model);
  viewer.model = undefined;
  viewer.parts = [];
  // Ignore unfinished texture renders.
  detailRequests++;
}

/**
 * Reuse unchanged parts and build the rest before calling place, so the old view remains visible. If isCurrent fails,
 * discard only the newly built parts.
 *
 * When switching from a page, start aligned with it and rotate back to the saved view. Tilt a head-on view to reveal
 * the layers as they separate. Wait until the parts stop moving before fitting the model.
 */
export async function showModel(
  container: HTMLElement,
  parts: ModelPart[],
  scale: number,
  isExploded: boolean,
  view?: FaceView,
  place?: () => void,
  isCurrent?: () => boolean,
  fit?: () => void,
): Promise<void> {
  const request = ++requests;
  // Use the saved orientation for the first model, if available.
  const isFirst = !viewer && !savedCamera;
  viewer ??= createViewer();
  viewer.scale = scale;
  const { renderer, scene, resize, render } = viewer;
  container.append(renderer.domElement);
  resize.disconnect();
  resize.observe(container);
  const shown = viewer.parts;
  const built = await Promise.all(
    parts.map((part) => shown.find((old) => isSamePart(old.part, part)) ?? buildPart(part, renderer)),
  );
  if (request !== requests || isCurrent?.() === false) {
    for (const part of built) if (!shown.includes(part)) dispose(part.placed);
    return;
  }
  // Move reused parts to the new model before disposing of the old one.
  const model = new Group().add(...built.map(({ placed }) => placed));
  clearModel();
  Object.assign(viewer, { model, parts: built });
  scene.add(model);
  // Position replacement parts immediately. Animate the separation only for a new model.
  if (shown.length) {
    const offsets = isExploded ? layerOffsets(parts) : undefined;
    for (const { part, placed } of built.filter((part) => !shown.includes(part))) {
      placed.position.z = baseOf(part, offsets);
    }
  }
  place?.();
  viewer.fit(container.clientWidth, container.clientHeight);
  // Start aligned with the page and return to the last 3D orientation.
  const lastDirection = turnBeforePages ?? directionOf(viewer);
  turnBeforePages = undefined;
  if (view) showFace(view);
  placeCamera();
  render();
  const moving = partsStep(viewer, isExploded);
  let turn = view && !isFirst ? lastDirection : undefined;
  // Tilt a head-on view to show the layers. Preserve any other orientation.
  if (!view && shown.length && isExploded && moving) turn = layersOf(viewer);
  const steps = [moving, turn && turnStep(turn)].filter((step) => step !== undefined);
  if (steps.length) animate(steps, fit);
  else {
    fit?.();
    scheduleDetails();
  }
}
