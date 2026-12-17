import initBidi from 'bidi';
import initKashida from 'raqim-kashida';

import { Astrolabe, type InscriptionLanguage } from '../astrolabe.ts';
import { INSCRIPTION_FEATURES, INSCRIPTION_NUMBER_FEATURES, setInscriptionFonts } from '../inscriptions.ts';
import { Location } from '../location.ts';
import type { DrawnPage, ExportRequest } from '../graphics/export.ts';
import {
  DEFAULT_FEATURES,
  FontFace,
  type FontFaceInit,
  FontFaceSet,
  familyName,
  findFace,
  replaceFamily,
} from '../graphics/font.ts';
import type { LaserPage } from '../graphics/graphics-context.ts';
import { previewOutline } from '../graphics/laser.ts';
import { drawSignature, maxSignatureFontSize } from '../pages/back-print-engine.ts';
import { ALIDADE_LAYER, RULE_LAYER, THRONE_LAYER, readPartDrawing, readReteDrawing } from '../pages/drawing.ts';
import { createThroneTemplate } from '../pages/front-print-engine.ts';
import { createReteTemplate } from '../pages/rete-print-engine.ts';
import { createAlidadeTemplate, createRuleTemplate } from '../pages/rule-print-engine.ts';
import {
  type City,
  type CitySearch,
  type Suggestion,
  createCitySearch,
  defaultCityName,
  nameAfterCoordinateChange,
  nameAfterLanguageChange,
} from './cities.ts';
import {
  type CheckboxControl,
  DRAWING_CONTROLS,
  type DrawingControl,
  type DrawingPart,
  FONT_CONTROLS,
  type InputControl,
  LAYER_CONTROLS,
  type NumberControl,
  NUMERALS_CONTROLS,
  PAGES_CONTROLS,
  PARTS_CONTROLS,
  type PlacesControl,
  SIGNATURE_CONTROLS,
  SIGNATURE_LAYOUT_CONTROLS,
} from './controls.ts';
import {
  formatCoordinates,
  formatMessage,
  interfaceLanguage,
  isMessageId,
  l10n,
  localize,
  readCoordinates,
  setLanguage,
} from './l10n.ts';
import { setupLanguageMenu } from './languages.ts';
import type { MessageId } from './messages.ts';
import { exportFiles } from './export.ts';
import type { CameraView, FaceView, ModelPart } from './model.ts';
import { type Page, type Tab, allPages, createTabs, includedPages, pageParts, previewSvg } from './pages.ts';
import { PRESET_IDS, type Preset, type PresetId, presetFileName } from './presets.ts';
import {
  type SettingsFile,
  applySavedSettings,
  applySettings,
  collectSavedSettings,
  collectSettings,
  loadPreset,
  prefixedName,
  readSettingsFile,
  savedPresetId,
  withPrefix,
} from './settings.ts';
import { version } from '../../package.json';
import romanFontUrl from '../../assets/fonts/urw-base35/NimbusRoman-Regular.otf?url';
import symbolsFontUrl from '../../assets/fonts/noto/NotoSansSymbols-Regular.ttf?url';
import arabicFontUrl from '../../assets/fonts/astrolabe/Astrolabe.ttf?url';
import singleLineFontUrl from '../../assets/fonts/astrolabe/AstrolabeSingleLine.ttf?url';
import bidiUrl from 'bidi/bidi_bg.wasm?url';
import pathopsUrl from 'pathops/pathops_bg.wasm?url';
import kashidaUrl from 'raqim-kashida/kashida_bg.wasm?url';
import citiesUrl from '../../assets/data/cities.json?url';
import partsIcon from '@tabler/icons/outline/settings.svg?raw';
import inscriptionsIcon from '@tabler/icons/outline/align-center.svg?raw';
import signatureIcon from '@tabler/icons/outline/signature.svg?raw';
import pagesIcon from '@tabler/icons/outline/file.svg?raw';
import screenIcon from '@tabler/icons/outline/device-desktop.svg?raw';
import fontFeaturesIcon from '@tabler/icons/outline/settings.svg?raw';
import saveIcon from '@tabler/icons/outline/device-floppy.svg?raw';
import downloadIcon from '@tabler/icons/outline/download.svg?raw';
import deleteIcon from '@tabler/icons/outline/trash.svg?raw';
import printIcon from '@tabler/icons/outline/printer.svg?raw';
import zoomInIcon from '@tabler/icons/outline/plus.svg?raw';
import zoomOutIcon from '@tabler/icons/outline/minus.svg?raw';
import zoomToFitIcon from '@tabler/icons/outline/focus-2.svg?raw';
import resetRotationIcon from '@tabler/icons/outline/restore.svg?raw';
import fullScreenIcon from '@tabler/icons/outline/maximize.svg?raw';
import exitFullScreenIcon from '@tabler/icons/outline/minimize.svg?raw';
import addIcon from '@tabler/icons/outline/plus.svg?raw';
import removeIcon from '@tabler/icons/outline/x.svg?raw';
import languageIcon from '@tabler/icons/outline/world.svg?raw';
import automaticThemeIcon from '@tabler/icons/filled/contrast.svg?raw';
import lightThemeIcon from '@tabler/icons/outline/sun.svg?raw';
import darkThemeIcon from '@tabler/icons/outline/moon.svg?raw';
import modelIcon from '@tabler/icons/outline/cube.svg?raw';
import noModelIcon from '@tabler/icons/outline/cube-off.svg?raw';
import dropDownIcon from '@tabler/icons/outline/chevron-down.svg?raw';
import stepUpIcon from '@tabler/icons/outline/chevron-up.svg?raw';
import stepDownIcon from '@tabler/icons/outline/chevron-down.svg?raw';

async function loadFont(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  return response.arrayBuffer();
}

const [arabicFont, singleLineFont, romanFont, symbolsFont] = await Promise.all([
  loadFont(arabicFontUrl),
  loadFont(singleLineFontUrl),
  loadFont(romanFontUrl),
  loadFont(symbolsFontUrl),
  initBidi({ module_or_path: bidiUrl }),
  initKashida({ module_or_path: kashidaUrl }),
]);
const fonts = new FontFaceSet([
  new FontFace('Astrolabe', arabicFont),
  new FontFace('Astrolabe Single Line', singleLineFont, { isSingleLine: true }),
  new FontFace('Nimbus Roman', romanFont),
  new FontFace('Noto Sans Symbols', symbolsFont),
]);

const database = await new Promise<IDBDatabase | undefined>((resolve) => {
  try {
    const majorVersion = Number(version.split('.')[0]);
    const request = indexedDB.open('astrolabe-maker', majorVersion);
    request.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion !== 0) return;
      request.result.createObjectStore('fonts', { keyPath: 'family' });
      request.result.createObjectStore('drawings', { keyPath: ['part', 'name'] });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(undefined);
  } catch {
    resolve(undefined);
  }
});

/** Font data by family, for embedding in settings files. */
const loadedFonts = new Map<string, ArrayBuffer>();
const failedFontNames: string[] = [];

if (database) {
  const request = database.transaction('fonts').objectStore('fonts').getAll();
  const storedFonts = await new Promise<{ family: string; data: ArrayBuffer }[]>((resolve) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve([]);
  });
  for (const { family, data } of storedFonts) {
    try {
      replaceFamily(fonts, new FontFace(family, data));
      loadedFonts.set(family, data);
    } catch (error) {
      console.error(family, error);
      failedFontNames.push(family);
    }
  }
}
const STORAGE_KEY = 'astrolabe-maker';
const VIEW_KEY = 'astrolabe-maker-view';

/** Return null if the browser has no saved settings. */
function loadSavedSettings(): unknown {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    return null;
  }
}

/** Restore the panels, selected tabs, zoom, visible area and 3D view from browser storage. */
function loadSavedView(): {
  tab?: unknown;
  settingsTab?: unknown;
  optionsOpen?: unknown;
  settingsOpen?: unknown;
  manualZoom?: unknown;
  zoomCorrection?: unknown;
  x?: unknown;
  y?: unknown;
  showIn3D?: unknown;
  showExploded?: unknown;
  camera?: { target?: unknown; direction?: unknown };
} | null {
  try {
    return JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}');
  } catch {
    return {};
  }
}
const savedView = loadSavedView();
/** A saved point or direction must have three finite components. */
const isPoint = (value: unknown) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
const savedCamera =
  isPoint(savedView?.camera?.target) && isPoint(savedView?.camera?.direction)
    ? (savedView!.camera as CameraView)
    : undefined;

const astrolabe = new Astrolabe();
const savedSettings = loadSavedSettings();
let activePreset = await loadPreset(savedPresetId(savedSettings));
applySavedSettings(astrolabe, savedSettings, activePreset);
// Save these flags with the view preferences.
for (const key of ['showIn3D', 'showExploded'] as const) {
  const value = savedView?.[key];
  if (typeof value === 'boolean') astrolabe[key] = value;
}
/** Include the extra faces used for drawing, but keep them out of the font selector. */
const pageFonts = new FontFaceSet(fonts);
setInscriptionFonts(pageFonts, astrolabe);
const TABS = createTabs(pageFonts, astrolabe);

const tabs = document.querySelector<HTMLElement>('#tabs')!;
const preview = document.querySelector<HTMLDivElement>('#preview')!;
const zoomLevel = document.querySelector<HTMLSelectElement>('#zoomLevel')!;
const ruler = document.querySelector<SVGSVGElement>('#ruler')!;
const zoomCorrectionField = document.querySelector<HTMLInputElement>('#zoomCorrection')!;
const options = document.querySelector<HTMLFormElement>('#options')!;
const settingsTabs = document.querySelector<HTMLElement>('#settingsTabs')!;
const settingsPanel = document.querySelector<HTMLElement>('#settingsPanel')!;
const userName = document.querySelector<HTMLInputElement>('#userName')!;
const signatureTemplate = document.querySelector<HTMLTextAreaElement>('#signatureTemplate')!;
const hijriAdjustment = document.querySelector<HTMLInputElement>('#hijriAdjustment')!;
const modelButton = document.querySelector<HTMLButtonElement>('#modelButton')!;
const placeTemplate = document.querySelector<HTMLTemplateElement>('#place')!;
const inscriptionLanguage = document.querySelector<HTMLSelectElement>('#inscriptionLanguage')!;
const fontFaceTemplate = document.querySelector<HTMLTemplateElement>('#fontFace')!;
const fontFile = document.querySelector<HTMLInputElement>('#fontFile')!;
const signatureFonts = document.querySelector<HTMLFieldSetElement>('#signatureFonts')!;
const signatureNumberFonts = document.querySelector<HTMLFieldSetElement>('#signatureNumberFonts')!;
/** Let the signature use the text font. */
const signatureFontsText = localize(
  Object.assign(document.createElement('input'), { type: 'checkbox' }),
  'signature-fonts-text',
);
const cityList = document.querySelector<HTMLDataListElement>('#cities')!;
const presets = document.querySelector<HTMLSelectElement>('#presets')!;
const settingsFile = document.querySelector<HTMLInputElement>('#settingsFile')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const printArea = document.querySelector<HTMLDivElement>('#print')!;
const resetRotationButton = document.querySelector<HTMLButtonElement>('#resetRotation')!;

/** Restore the saved tab after setup. */
let activeTab = TABS[0];
/** Selected tab ID for each panel, keyed by its name in the saved view. */
const selectedTabs: { tab?: string; settingsTab?: string } = {};

/** Load pathops for laser export and custom retes. */
async function loadPathops(): Promise<void> {
  const { default: initPathops } = await import('pathops');
  await initPathops({ module_or_path: pathopsUrl });
}

function download(file: string, data: Blob): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(data);
  link.download = file;
  link.click();
  URL.revokeObjectURL(link.href);
}

let pagesShown = 0;

const systemDark = matchMedia('(prefers-color-scheme: dark)');
const pendingOutlines = new Map<SVGElement, LaserPage[]>();

/** Draw each perimeter once, when the page is first shown against dark paper. */
async function showPreviewOutlines(): Promise<void> {
  const scheme = document.documentElement.dataset.colorScheme;
  if (!pendingOutlines.size || !(scheme === 'dark' || (scheme !== 'light' && systemDark.matches))) return;
  try {
    await loadPathops();
  } catch (error) {
    console.error(error);
    return;
  }
  for (const [group, layers] of pendingOutlines) {
    pendingOutlines.delete(group);
    try {
      const data = previewOutline(layers);
      if (!data) continue;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('class', 'part-outline');
      path.setAttribute('d', data);
      group.append(path);
    } catch (error) {
      console.error(error);
    }
  }
}

/** Each page starts at clip0. Prefix IDs to avoid collisions between pages. */
function uniqueIds(container: Element): void {
  for (const svg of container.querySelectorAll('svg')) {
    const prefix = `page${pagesShown++}-`;
    for (const element of svg.querySelectorAll('[id]')) element.id = prefix + element.id;
    for (const element of svg.querySelectorAll('[clip-path]')) {
      element.setAttribute('clip-path', element.getAttribute('clip-path')!.replace('url(#', `url(#${prefix}`));
    }
  }
}

/** Previously shown tab and pages, used to identify newly added pages. */
let shownTab: Tab | undefined;
let shownPages: Page[] = [];
/** Ignore pending 3D updates after a redraw. */
let renderRequest = 0;
/** Load the model and three.js on the first switch to 3D. */
let modelView: typeof import('./model.ts') | undefined;
/** Delay in milliseconds before rebuilding the model after an edit. */
const MODEL_PAUSE = 150;
let modelTimer: ReturnType<typeof setTimeout> | undefined;
/** Delay in milliseconds before redrawing pages after typing. */
const TYPING_PAUSE = 150;
let typingTimer: ReturnType<typeof setTimeout> | undefined;
/** Keep the pages visible until the 3D model is ready. */
let modelFigure: HTMLElement | undefined;

function showPageError(figure: HTMLElement, error: unknown): void {
  const message = document.createElement('p');
  message.className = 'error';
  reportError(message, 'page-error', error);
  figure.append(message);
}

/**
 * Aim the camera at the selected point on the page. Draw a new model immediately, but wait for typing to pause before
 * updating an existing one.
 */
function showModelPage(figure: HTMLElement, createModel: () => ModelPart[], view?: FaceView): void {
  const request = renderRequest;
  const isCurrent = () => request === renderRequest;
  const place = () => {
    if (isCurrent() && !figure.isConnected) preview.replaceChildren(figure);
  };
  modelTimer = setTimeout(
    async () => {
      if (!isCurrent()) return;
      figure.querySelector('.error')?.remove();
      try {
        const parts = createModel();
        if (!modelView) {
          const loaded = await import('./model.ts');
          if (!isCurrent()) return;
          modelView = loaded;
          modelView.watchCamera(savedCamera, saveView);
        }
        const scale = CSS_PIXELS_PER_POINT * zoom * zoomCorrection;
        const fit = () => {
          if (isCurrent() && manualZoom === undefined) zoomToFit();
        };
        await modelView.showModel(figure, parts, scale, astrolabe.showExploded, view, place, isCurrent, fit);
      } catch (error) {
        if (!isCurrent()) return;
        place();
        showPageError(figure, error);
      }
    },
    figure.isConnected ? MODEL_PAUSE : 0,
  );
}

/** Use the first layer for an assembled view. */
function pageAt(index: number): SVGSVGElement | null | undefined {
  return preview.children[index]?.querySelector('svg');
}

/**
 * Horizontal page offsets in points, measured from the first page. Include the gap at the current zoom. Offsets are
 * negative in a right-to-left layout.
 */
function pageOffsets(pages: Page[]): number[] {
  const style = getComputedStyle(preview);
  const gap = parseFloat(style.columnGap) / (CSS_PIXELS_PER_POINT * zoom * zoomCorrection);
  const step = (style.direction === 'rtl' ? -1 : 1) * (astrolabe.paper.width + gap);
  return pages.map((_, i) => i * step);
}

/**
 * Map a page to a model face and convert horizontal coordinates in both directions. Parts keep their position in the
 * row. For a second side, reflect the preceding page about its centre, allowing for the paper size.
 */
function placeInModel(
  pages: Page[],
  offsets: number[],
  index: number,
): { isBack: boolean; depth: number; toView: (x: number) => number; fromView: (x: number) => number } {
  const page = pages[index];
  const [shift, isBack, depth] =
    page.depth !== undefined
      ? [0, Boolean(page.isBack), page.depth]
      : page.backOf && page.backOf === pages[index - 1]?.file
        ? [612 - astrolabe.paper.width - offsets[index - 1], true, 0]
        : [offsets[index], false, astrolabe.thicknessOf(page.material)];
  return { isBack, depth, toView: (x) => x + shift, fromView: (x) => x - shift };
}

/** Find the page nearest the preview centre and the centre’s horizontal offset from its left edge. */
function pageInMiddle(): { svg: SVGSVGElement; index: number; offsetX: number; x: number; y: number } | undefined {
  const { left, top, width, height } = preview.getBoundingClientRect();
  const [x, y] = [left + width / 2, top + height / 2];
  let nearest: { distance: number; svg: SVGSVGElement; index: number; offsetX: number } | undefined;
  shownPages.forEach((_, i) => {
    const svg = pageAt(i);
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const distance = Math.hypot(Math.max(rect.left - x, 0, x - rect.right), Math.max(rect.top - y, 0, y - rect.bottom));
    if (nearest && nearest.distance <= distance) return;
    nearest = { distance, svg, index: i, offsetX: x - rect.left };
  });
  return nearest && { ...nearest, x, y };
}

/** Find the point on the model face under the centre of the preview. */
function faceInMiddle(): FaceView | undefined {
  const page = pageInMiddle();
  if (!page) return;
  const point = new DOMPoint(page.x, page.y).matrixTransform(pageMatrix(page.svg).inverse());
  const { isBack, depth, toView } = placeInModel(shownPages, pageOffsets(shownPages), page.index);
  return { isBack, x: toView(point.x), y: point.y, depth };
}

/**
 * Scroll the requested point into the centre of the preview. If scrolling stops at an edge, return the point actually
 * shown there.
 */
function scrollToFace({ isBack, x, y }: FaceView): FaceView | undefined {
  const width = astrolabe.paper.width;
  const offsets = pageOffsets(shownPages);
  const places = shownPages.map((_, i) => placeInModel(shownPages, offsets, i));
  // Horizontal distance outside the page.
  const distanceTo = (i: number) => Math.max(-places[i].fromView(x), 0, places[i].fromView(x) - width);
  let index = -1;
  places.forEach((place, i) => {
    if (place.isBack !== isBack || !pageAt(i)) return;
    if (index < 0 || distanceTo(i) < distanceTo(index)) index = i;
  });
  const svg = pageAt(index);
  if (!svg) return undefined;
  const { depth, toView, fromView } = places[index];
  const point = new DOMPoint(fromView(x), y).matrixTransform(pageMatrix(svg));
  const { left, top, width: shownWidth, height } = preview.getBoundingClientRect();
  preview.scrollBy(point.x - left - shownWidth / 2, point.y - top - height / 2);
  const middle = new DOMPoint(left + shownWidth / 2, top + height / 2).matrixTransform(pageMatrix(svg).inverse());
  return { isBack, x: toView(middle.x), y: middle.y, depth };
}

/**
 * Keep the zoom and centre point when switching between pages and 3D. Remember the model's orientation. On return,
 * show the face nearest the camera and align the model with the pages before removing it. Keep the old view visible
 * until the new one is ready.
 */
function render(): void {
  refreshSignatureSize();
  pendingOutlines.clear();
  const request = ++renderRequest;
  const pages = includedPages([activeTab]);
  const added =
    activeTab === shownTab ? pages.find((page) => !shownPages.some(({ file }) => file === page.file)) : undefined;
  const hadModel = shownPages.some((page) => 'createModel' in page);
  // For tabs without a dedicated model, show the parts in their positions on the page.
  const modelPage: Page | undefined =
    pages.find((page) => 'createModel' in page) ??
    (astrolabe.showIn3D && pages.length
      ? { file: 'PageParts', createModel: () => pageParts(pages, pageOffsets(pages), astrolabe) }
      : undefined);
  const hasModel = modelPage !== undefined;
  const viewChanged = activeTab === shownTab && hasModel !== hadModel;
  clearTimeout(modelTimer);
  // Keep the model visible until it lines up with the pages underneath.
  const outgoingModel = viewChanged && !hasModel && modelFigure?.isConnected ? modelFigure : undefined;
  let view: FaceView | undefined;
  if (viewChanged && hasModel) view = faceInMiddle();
  // Keep the current page view if the model has not been drawn yet.
  else if (outgoingModel) view = modelView?.faceView();
  [shownTab, shownPages] = [activeTab, modelPage ? [modelPage] : pages];
  resetRotationButton.disabled = !hasModel;
  if (modelPage && 'createModel' in modelPage) {
    if (!hadModel) modelFigure = Object.assign(document.createElement('figure'), { className: 'model' });
    showModelPage(modelFigure!, modelPage.createModel, view);
    return;
  }
  if (outgoingModel) {
    // Overlay the model without moving the pages underneath.
    const { left, top, width, height } = preview.getBoundingClientRect();
    Object.assign(outgoingModel.style, {
      position: 'fixed',
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
  } else {
    preview.replaceChildren();
    modelView?.clearModel();
  }
  for (const page of pages) {
    const figure = document.createElement('figure');
    try {
      if ('createPage' in page) {
        const layers: LaserPage[] = [];
        figure.innerHTML = page.createPage((drawing, drawShape, layer) => {
          const film = drawShape?.();
          if (drawing.fillsShapes) {
            figure.style.setProperty('--part-outline-width', String(drawing.lineWidth));
            layers.push((film ?? drawing).toLaserPage({ partsOnly: true }));
          }
          return previewSvg(drawing, { layer, film });
        });
        uniqueIds(figure);
        if (layers.length) {
          const top = Array.from(figure.querySelectorAll<SVGGElement>('svg > g')).at(-1);
          if (top) pendingOutlines.set(top, layers);
        } else {
          figure.className = 'unfilled';
        }
      }
    } catch (error) {
      showPageError(figure, error);
    }
    preview.insertBefore(figure, outgoingModel ?? null);
  }
  void showPreviewOutlines();
  if (!pages.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    localize(empty, 'no-pages');
    preview.append(empty);
  }
  if (added) preview.children[pages.indexOf(added)].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const shownView = view && scrollToFace(view);
  if (outgoingModel) {
    const leave = () => {
      outgoingModel.remove();
      if (request === renderRequest) modelView?.clearModel();
    };
    if (!shownView || !modelView?.straighten(shownView, leave)) leave();
  }
  if (hadModel) saveView();
}

/** Screen calibration factor from the 5 cm ruler. */
let zoomCorrection =
  typeof savedView?.zoomCorrection === 'number' ? Math.min(Math.max(savedView.zoomCorrection, 0.25), 4) : 1;
/** Only remember a scale the user chose. Fit depends on the current preview size. */
let manualZoom = typeof savedView?.manualZoom === 'number' ? limitZoom(savedView.manualZoom) : undefined;
/** A zoom of 1 shows the calibrated physical size. */
let zoom = manualZoom ?? 1;
/** CSS pixels per point. */
const CSS_PIXELS_PER_POINT = 96 / 72;

type ScreenPoint = { clientX: number; clientY: number };

/** Use the zoom levels from Firefox's PDF viewer. */
const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
// The hidden option displays zoom values between presets.
zoomLevel.append(
  Object.assign(document.createElement('option'), { hidden: true, disabled: true }),
  ...ZOOM_LEVELS.map((level) => localize(new Option('', String(level)), 'toolbar-zoom-level', { zoom: level })),
);
zoomLevel.addEventListener('change', () => {
  zoomAtMiddle(Number(zoomLevel.value));
  showZoom();
});
showZoom();

/**
 * Apply the calibrated zoom to the pages and model. Keep the point under the pointer fixed and update the toolbar
 * percentage.
 */
function showZoom(point?: ScreenPoint): void {
  preview.style.setProperty('--zoom', String(zoom * zoomCorrection));
  modelView?.scaleModel(CSS_PIXELS_PER_POINT * zoom * zoomCorrection, point);
  localize(zoomLevel.options[0], 'toolbar-zoom-level', { zoom });
  zoomLevel.value = String(zoom);
  if (zoomLevel.selectedIndex < 0) zoomLevel.selectedIndex = 0;
}

/**
 * Map page coordinates to screen coordinates. Use the page bounds because getScreenCTM omits CSS zoom. The pivot is
 * at (306, 396).
 */
function pageMatrix(svg: SVGSVGElement): DOMMatrix {
  const box = svg.getBoundingClientRect();
  const { x, y, width, height } = svg.viewBox.baseVal;
  const drawing = svg.querySelector<SVGGElement>(':scope > g')!;
  return new DOMMatrix()
    .translate(box.left, box.top)
    .scale(box.width / width, box.height / height)
    .translate(-x, -y)
    .multiply(drawing.transform.baseVal.consolidate()?.matrix ?? new DOMMatrix());
}

/** Limit zoom to 10–2500%. */
function limitZoom(value: number): number {
  return Math.min(Math.max(value, 0.1), 25);
}

/** Keep the model anchored at the given screen point. */
function setZoom(newZoom: number, point?: ScreenPoint): void {
  zoom = manualZoom = limitZoom(newZoom);
  showZoom(point);
  saveView();
}

function pagePoint(svg: SVGSVGElement, { clientX, clientY }: ScreenPoint): DOMPoint {
  return new DOMPoint(clientX, clientY).matrixTransform(pageMatrix(svg).inverse());
}

/** Keep the same point on the page under the pointer or between the fingers as they move. */
function zoomAt(svg: SVGSVGElement, at: ScreenPoint, newZoom: number, point = pagePoint(svg, at)): void {
  if (newZoom !== zoom) setZoom(newZoom);
  const { x, y } = point.matrixTransform(pageMatrix(svg));
  preview.scrollBy(x - at.clientX, y - at.clientY);
}

function touchCentre(touches: TouchList): ScreenPoint & { distance: number } {
  const a = touches[0];
  const b = touches[1] ?? a;
  return {
    clientX: (a.clientX + b.clientX) / 2,
    clientY: (a.clientY + b.clientY) / 2,
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1,
  };
}

let pinch: { zoom: number; distance: number; svg?: SVGSVGElement; point?: DOMPoint } | undefined;

/** Let the browser scroll with one finger, except when continuing a pinch after lifting the other finger. */
function startPinch(event: TouchEvent): void {
  const { touches } = event;
  const dragging = touches.length === 1 && pinch?.svg && event.cancelable;
  pinch = undefined;
  if (touches.length !== 2 && !dragging) return;
  if (event.cancelable) event.preventDefault();
  const centre = touchCentre(touches);
  const svg =
    document.elementFromPoint(centre.clientX, centre.clientY)?.closest<SVGSVGElement>('#preview svg') ??
    pageInMiddle()?.svg;
  pinch = { zoom, distance: centre.distance, svg, point: svg && pagePoint(svg, centre) };
}

preview.addEventListener('touchstart', startPinch);
preview.addEventListener('touchend', startPinch);
preview.addEventListener('touchcancel', () => {
  pinch = undefined;
});
preview.addEventListener('touchmove', (event) => {
  if (!pinch) return;
  if (event.cancelable) event.preventDefault();
  const centre = touchCentre(event.touches);
  const newZoom = pinch.zoom * (centre.distance / pinch.distance);
  if (pinch.svg) zoomAt(pinch.svg, centre, newZoom, pinch.point);
  // OrbitControls already pans the model with two fingers.
  else if (newZoom !== zoom && preview.querySelector('.model')) setZoom(newZoom, centre);
});

// Handle Ctrl+wheel and pinch anywhere in the window. Zoom around the pointer over a page or model, and around the
// preview centre elsewhere.
document.addEventListener(
  'wheel',
  (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    // A pinch reports −100 times the change in scale as deltaY.
    const newZoom = zoom * Math.exp(-event.deltaY / 100);
    const svg = (event.target as Element).closest<SVGSVGElement>('#preview svg');
    if (svg) zoomAt(svg, event, newZoom);
    else if ((event.target as Element).closest('#preview .model')) setZoom(newZoom, event);
    else zoomAtMiddle(newZoom);
  },
  { passive: false },
);

/** Measure the part without the registration marks or clipped lines and labels. */
function drawingRect(svg: SVGSVGElement): DOMRect {
  svg.classList.add('measuring');
  const rect = svg.querySelector(':scope > g')!.getBoundingClientRect();
  svg.classList.remove('measuring');
  return rect;
}

/** Returns the zoom at which the first drawing or the 3D model fits below the toolbar. */
function fitZoom(): number {
  const svg = preview.querySelector('svg');
  const model = svg ? undefined : modelView?.modelSize();
  if (!svg && !model) return zoom;
  const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(preview);
  const height = preview.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
  const width = preview.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
  if (model) return Math.min(height / model.height, width / model.width) / CSS_PIXELS_PER_POINT / zoomCorrection;
  const rect = drawingRect(svg!);
  return zoom * Math.min(height / rect.height, width / rect.width);
}

/** Fit the drawing below the toolbar. Measure twice to account for scrollbars and changes in perspective. */
function zoomToFit(): void {
  manualZoom = undefined;
  const hasModel = Boolean(preview.querySelector('.model'));
  const { paddingTop, paddingBottom } = getComputedStyle(preview);
  const offsetY = (parseFloat(paddingTop) - parseFloat(paddingBottom)) / 2;
  for (let i = 0; i < 2; i++) {
    zoom = limitZoom(fitZoom());
    showZoom();
    if (hasModel) modelView?.centreModel(offsetY);
    const svg = preview.querySelector('svg');
    if (!svg) continue;
    const rect = drawingRect(svg);
    const { left, top } = preview.getBoundingClientRect();
    const x = left + preview.clientLeft + preview.clientWidth / 2;
    const y = top + preview.clientHeight / 2 + offsetY;
    preview.scrollBy(rect.x + rect.width / 2 - x, rect.y + rect.height / 2 - y);
  }
  saveView();
}

// Fit on first display and whenever the preview changes size.
new ResizeObserver(() => {
  if (manualZoom === undefined && preview.clientWidth) zoomToFit();
}).observe(preview, { box: 'border-box' });

// Double-click to zoom in or fit the page or model again.
preview.addEventListener('dblclick', (event) => {
  const svg = (event.target as Element).closest('svg');
  const isOnModel = Boolean((event.target as Element).closest('.model'));
  if (!svg && !isOnModel) return;
  if (zoom > fitZoom()) zoomToFit();
  else if (svg) zoomAt(svg, event, zoom * 4);
  else setZoom(zoom * 4, event);
});

/** Zoom step for keyboard shortcuts and buttons. */
const ZOOM_STEP = 1.25;

/** Zoom around the centre of the preview. */
function zoomAtMiddle(newZoom: number): void {
  const { left, top, width, height } = preview.getBoundingClientRect();
  const middle = { clientX: left + width / 2, clientY: top + height / 2 };
  const svg =
    document.elementFromPoint(middle.clientX, middle.clientY)?.closest<SVGSVGElement>('#preview svg') ??
    preview.querySelector('svg');
  if (svg && newZoom !== zoom) zoomAt(svg, middle, newZoom);
  else setZoom(newZoom, middle);
}

function toggleFullScreen(): void {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
}

preview.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'touch' && event.buttons === 1 && (event.target as Element).closest('svg')) {
    preview.scrollBy(-event.movementX, -event.movementY);
  }
});

const inputs = new Map<InputControl, HTMLSelectElement | HTMLInputElement>();
const defaultCheckboxes = new Map<NumberControl, HTMLInputElement>();

/** The main location and the button to add another place. */
const locationFields = createPlaceFields(astrolabe.location, addIcon, 'plates-places-add', () => {
  const place = Location.at(astrolabe.location.getDisplayString(), astrolabe.location.locationName);
  astrolabe.platePlaces.unshift(place);
  platePlaces.prepend(createPlatePlaceFields(place));
});
const addPlace = locationFields.querySelector('button')!;
const platePlaces = document.createElement('fieldset');
let placesControl: PlacesControl | undefined;

/** Each additional place has a remove button. */
function createPlatePlaceFields(place: Location): HTMLDivElement {
  const fields = createPlaceFields(place, removeIcon, 'plates-places-remove', () => {
    astrolabe.platePlaces.splice(astrolabe.platePlaces.indexOf(place), 1);
    fields.remove();
  });
  showPlace(fields, place);
  return fields;
}

interface StoredDrawing {
  part: DrawingPart;
  name: string;
  svg: string;
}

/** Each part has built-in shapes, a downloadable template and a collection of SVG files keyed by filename. */
const DRAWING_PARTS: Record<
  DrawingPart,
  {
    use: (drawing?: Document, target?: Astrolabe) => void;
    template: () => string;
    file: string;
    messages: Record<'addFile' | 'download' | 'delete' | 'error', MessageId>;
    drawings: Map<string, string>;
  }
> = {
  rete: {
    use: (drawing, target = astrolabe) =>
      (target.reteDrawing = drawing && readReteDrawing(drawing, target.plateRadius)),
    template: () => createReteTemplate(pageFonts, astrolabe),
    file: 'rete-template.svg',
    messages: {
      addFile: 'rete-drawing-file',
      download: 'rete-drawing-download',
      delete: 'rete-drawing-delete',
      error: 'rete-drawing-error',
    },
    drawings: new Map(),
  },
  throne: {
    use: (drawing, target = astrolabe) =>
      (target.throneDrawing = drawing && readPartDrawing(drawing, THRONE_LAYER, target.materRadius)),
    template: () => createThroneTemplate(pageFonts, astrolabe),
    file: 'throne-template.svg',
    messages: {
      addFile: 'front-throne-drawing-file',
      download: 'front-throne-drawing-download',
      delete: 'front-throne-drawing-delete',
      error: 'front-throne-drawing-error',
    },
    drawings: new Map(),
  },
  alidade: {
    use: (drawing, target = astrolabe) =>
      (target.alidadeDrawing = drawing && readPartDrawing(drawing, ALIDADE_LAYER, target.materRadius)),
    template: () => createAlidadeTemplate(astrolabe),
    file: 'alidade-template.svg',
    messages: {
      addFile: 'rulers-alidade-drawing-file',
      download: 'rulers-alidade-drawing-download',
      delete: 'rulers-alidade-drawing-delete',
      error: 'rulers-alidade-drawing-error',
    },
    drawings: new Map(),
  },
  rule: {
    use: (drawing, target = astrolabe) =>
      (target.ruleDrawing = drawing && readPartDrawing(drawing, RULE_LAYER, target.materRadius)),
    template: () => createRuleTemplate(astrolabe),
    file: 'rule-template.svg',
    messages: {
      addFile: 'rulers-rule-drawing-file',
      download: 'rulers-rule-drawing-download',
      delete: 'rulers-rule-drawing-delete',
      error: 'rulers-rule-drawing-error',
    },
    drawings: new Map(),
  },
};

/** Try the new SVG before replacing the part. Report failures in the status line. */
async function useDrawing(part: DrawingPart, svg: string, name: string): Promise<boolean> {
  try {
    await loadPathops();
    DRAWING_PARTS[part].use(new DOMParser().parseFromString(svg, 'image/svg+xml'));
  } catch (error) {
    reportError(status, DRAWING_PARTS[part].messages.error, error, name);
    return false;
  }
  showMessage(status, null);
  return true;
}

/** Restore saved drawings. If a file is missing or invalid, clear its selection and use the built-in shape. */
async function useSelectedDrawings(): Promise<void> {
  for (const control of DRAWING_CONTROLS) {
    const { use, drawings } = DRAWING_PARTS[control.part];
    const name = control.get(astrolabe);
    const svg = drawings.get(name);
    if (svg && (await useDrawing(control.part, svg, name))) continue;
    use();
    control.set(astrolabe, '');
  }
}

if (database) {
  const request = database.transaction('drawings').objectStore('drawings').getAll();
  const stored = await new Promise<StoredDrawing[]>((resolve) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve([]);
  });
  for (const { part, name, svg } of stored) {
    if (part in DRAWING_PARTS) DRAWING_PARTS[part].drawings.set(name, svg);
  }
}
await useSelectedDrawings();

/** Keep the selectors so the app can refresh them after importing files. */
const drawingFields: {
  fields: HTMLFieldSetElement;
  control: DrawingControl;
  show: () => void;
  showEntries: () => void;
}[] = [];

/** Build a selector with download and delete buttons. A built-in shape downloads as an SVG template. */
function createDrawingFields(control: DrawingControl): HTMLFieldSetElement {
  const { part, forms: builtIns } = control;
  const { use, template, file, messages, drawings } = DRAWING_PARTS[part];
  const fields = document.createElement('fieldset');
  const select = document.createElement('select');
  const fileInput = Object.assign(document.createElement('input'), { type: 'file', accept: '.svg', hidden: true });
  const downloadButton = createIconButton(downloadIcon, messages.download);
  const deleteButton = createIconButton(deleteIcon, messages.delete);
  const label = localize(document.createElement('label'), control.title);
  label.append(localize(document.createElement('span'), control.label), select);
  const row = Object.assign(document.createElement('div'), { className: 'place drawing' });
  row.append(label, downloadButton, deleteButton);
  fields.append(row, fileInput);
  const showEntries = () => {
    select.replaceChildren(
      ...builtIns.map(([, message]) => localize(new Option(), message)),
      ...[...drawings.keys()].map((name) => new Option(name)),
      localize(new Option(), messages.addFile),
    );
  };
  // Only saved files can be deleted.
  const show = () => {
    const name = control.get(astrolabe);
    deleteButton.disabled = !name;
    if (name) select.selectedIndex = builtIns.length + [...drawings.keys()].indexOf(name);
    else select.selectedIndex = builtIns.findIndex(([value]) => value === control.getForm(astrolabe));
  };
  showEntries();
  show();
  select.addEventListener('change', async () => {
    const names = [...drawings.keys()];
    const index = select.selectedIndex - builtIns.length;
    if (index < 0) {
      control.set(astrolabe, '');
      control.setForm?.(astrolabe, builtIns[select.selectedIndex][0]);
      use();
    } else if (index < names.length) {
      const name = names[index];
      if (await useDrawing(part, drawings.get(name)!, name)) control.set(astrolabe, name);
    } else {
      // Keep the current selection until the file loads.
      show();
      fileInput.click();
      return;
    }
    changed();
  });
  fileInput.addEventListener('change', async () => {
    const chosen = fileInput.files?.[0];
    if (!chosen) return;
    fileInput.value = '';
    try {
      const svg = await chosen.text();
      if (!(await useDrawing(part, svg, chosen.name))) return;
      drawings.set(chosen.name, svg);
      const stored: StoredDrawing = { part, name: chosen.name, svg };
      database?.transaction('drawings', 'readwrite').objectStore('drawings').put(stored);
      control.set(astrolabe, chosen.name);
      showEntries();
      changed();
    } catch (error) {
      reportError(status, messages.error, error, chosen.name);
    }
  });
  downloadButton.addEventListener('click', async () => {
    const name = control.get(astrolabe);
    const svg = drawings.get(name);
    // Use the same outline for the template and the printed part.
    try {
      if (svg === undefined) await loadPathops();
      download(svg === undefined ? file : name, new Blob([svg ?? template()], { type: 'image/svg+xml' }));
    } catch (error) {
      reportError(status, 'app-error', error);
    }
  });
  // Delete the file from storage and switch back to the built-in shape.
  deleteButton.addEventListener('click', () => {
    const name = control.get(astrolabe);
    drawings.delete(name);
    database?.transaction('drawings', 'readwrite').objectStore('drawings').delete([part, name]);
    control.set(astrolabe, '');
    use();
    showEntries();
    changed();
  });
  drawingFields.push({ fields, control, show, showEntries });
  return fields;
}

function showPlatePlaces(): void {
  platePlaces.replaceChildren(...astrolabe.platePlaces.map(createPlatePlaceFields));
}

/** Check the defaults when loading settings. A field should stay editable while the user types. */
function showDefaultCheckboxes(): void {
  for (const [control, checkbox] of defaultCheckboxes) {
    checkbox.checked = control.get(astrolabe) === control.defaultValue?.(astrolabe);
  }
}

function refresh(): void {
  localize(reteThicknessLabel, astrolabe.hasSeparateLimb ? 'parts-rete' : 'tab-rete');
  for (const [control, input] of inputs) {
    if (control.kind === 'select') {
      const select = input as HTMLSelectElement;
      select.selectedIndex = control.options.findIndex(([value]) => value === control.get(astrolabe));
      if (control.optionEnabled) {
        for (const [i, [value]] of control.options.entries()) {
          select.options[i].disabled = !control.optionEnabled(astrolabe, value);
        }
        // Show the default while the saved choice is unavailable.
        if (select.selectedOptions[0]?.disabled) select.selectedIndex = 0;
      }
    } else if (control.kind === 'number') {
      const raw = control.get(astrolabe);
      const value = control.takesTenths ? Math.round(raw * 10) / 10 : raw;
      if ((input as HTMLInputElement).valueAsNumber !== value) input.value = String(value);
    } else {
      (input as HTMLInputElement).checked = control.get(astrolabe);
    }
    input.disabled =
      (control.kind === 'number' && defaultCheckboxes.get(control)?.checked) || control.enabled?.(astrolabe) === false;
    // Use the tooltip as the accessible name when there is no visible label.
    const tooltipTarget = control.label ? input.closest('label')! : input;
    const title = input.disabled && control.disabledTitle ? control.disabledTitle : control.title;
    if (title) {
      localize(tooltipTarget, title);
    } else {
      // Remove the disabled-state tooltip when the control has no tooltip of its own.
      tooltipTarget.removeAttribute('data-l10n-id');
      tooltipTarget.removeAttribute('title');
    }
  }
  if (placesControl) platePlaces.disabled = addPlace.disabled = !placesControl.enabled(astrolabe);
  for (const { fields, control, show } of drawingFields) {
    fields.disabled = !control.enabled(astrolabe);
    show();
  }
  signatureTemplate.value = astrolabe.signatureTemplates[astrolabe.inscriptionLanguage];
  hijriAdjustment.disabled = astrolabe.calendar === 'gregory';
  // Show the cube while 3D is active.
  modelButton.innerHTML = astrolabe.showIn3D ? modelIcon : noModelIcon;
  modelButton.ariaPressed = String(astrolabe.showIn3D);
}

function saveSettings(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(collectSavedSettings(astrolabe, activePreset)));
  } catch {
    // Keep changes in memory if browser storage is unavailable.
  }
}

/** Save the centre of the visible area as fractions of the page width and height so it survives zoom changes. */
function saveView(): void {
  const x = (preview.scrollLeft + preview.clientWidth / 2) / preview.scrollWidth;
  const y = (preview.scrollTop + preview.clientHeight / 2) / preview.scrollHeight;
  const { showIn3D, showExploded } = astrolabe;
  const panelState = { ...selectedTabs, optionsOpen: !options.hidden, settingsOpen: !settingsPanel.hidden };
  try {
    const camera = modelView?.cameraView() ?? savedCamera;
    localStorage.setItem(
      VIEW_KEY,
      JSON.stringify({ ...panelState, manualZoom, zoomCorrection, x, y, showIn3D, showExploded, camera }),
    );
  } catch {
    // The view still works without persistent storage.
  }
}
preview.addEventListener('scrollend', saveView);

/** Update the controls and fonts, redraw the pages and save the settings and view. */
function changed(): void {
  refresh();
  setInscriptionFonts(pageFonts, astrolabe);
  render();
  saveSettings();
  saveView();
}

/** Wait for a pause in typing before redrawing and saving. */
function typed(): void {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    render();
    saveSettings();
  }, TYPING_PAUSE);
}

function createCheckbox(control: CheckboxControl): HTMLInputElement {
  const checkbox = Object.assign(document.createElement('input'), { type: 'checkbox' });
  checkbox.addEventListener('change', () => {
    control.set(astrolabe, checkbox.checked);
    changed();
  });
  inputs.set(control, checkbox);
  return checkbox;
}

/** Put the default checkbox between the label and the number field. */
function createControl(control: InputControl): HTMLElement {
  const label = document.createElement('label');
  const text = control.label ? localize(document.createElement('span'), control.label) : '';
  if (control.kind === 'select') {
    const select = document.createElement('select');
    for (const [, label] of control.options) select.append(localize(document.createElement('option'), label));
    select.addEventListener('change', () => {
      control.set(astrolabe, control.options[select.selectedIndex][0]);
      changed();
    });
    label.append(text, select);
    inputs.set(control, select);
  } else if (control.kind === 'number') {
    const field = Object.assign(document.createElement('input'), {
      type: 'number',
      min: String(control.min),
      max: control.max?.toString() ?? '',
      step: control.takesTenths ? '0.1' : '1',
    });
    const updateNumber = () => {
      if (!Number.isFinite(field.valueAsNumber)) return;
      const value = control.takesTenths ? Math.round(field.valueAsNumber * 10) / 10 : Math.trunc(field.valueAsNumber);
      const max = field.max === '' ? Infinity : Number(field.max);
      const clamped = Math.min(Math.max(value, control.min), max);
      control.set(astrolabe, clamped);
      if (SIGNATURE_LAYOUT_CONTROLS.includes(control)) {
        if (field.valueAsNumber !== clamped) field.value = String(clamped);
        updateSignature(control);
        saveSettings();
      } else changed();
    };
    field.addEventListener('input', () => {
      // Let the user type the leading zero of a fraction before enforcing the minimum.
      if (field.valueAsNumber === 0 && control.min > 0 && control.min < 1) return;
      updateNumber();
    });
    field.addEventListener('change', () => {
      if (field.validity.rangeUnderflow) updateNumber();
    });
    label.append(text, field);
    inputs.set(control, field);
    let checkbox: HTMLInputElement | undefined;
    if (control.sameAs) {
      checkbox = createCheckbox(control.sameAs);
    } else if (control.defaultValue) {
      const defaultValue = control.defaultValue;
      const reset = localize(Object.assign(document.createElement('input'), { type: 'checkbox' }), 'parts-use-default');
      reset.addEventListener('change', () => {
        if (!reset.checked) {
          field.disabled = control.enabled?.(astrolabe) === false;
          return;
        }
        control.set(astrolabe, defaultValue(astrolabe));
        changed();
      });
      defaultCheckboxes.set(control, reset);
      checkbox = reset;
    }
    if (checkbox) {
      const place = Object.assign(document.createElement('div'), { className: 'place' });
      label.id = `${control.key}Label`;
      checkbox.setAttribute('aria-describedby', label.id);
      place.append(label, checkbox);
      return place;
    }
  } else {
    label.append(text, createCheckbox(control));
  }
  return label;
}

options.hidden = savedView?.optionsOpen !== true;
settingsPanel.hidden = savedView?.settingsOpen !== true;

// Keep the options panel if both were open on a wider screen.
const compact = matchMedia('(max-width: 1199px)');
function fitPanels(): void {
  if (compact.matches && !options.hidden) settingsPanel.hidden = true;
}
fitPanels();
compact.addEventListener('change', fitPanels);

function createTabButton(message: MessageId, icon: string): HTMLButtonElement {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'tab' });
  button.setAttribute('role', 'tab');
  localize(button, message);
  button.innerHTML = icon;
  return button;
}

/** Restore the selected tab even when the panel is closed. Clicking the active tab toggles the panel. */
function createTabList(
  list: HTMLElement,
  side: HTMLElement,
  key: keyof typeof selectedTabs,
  panelTabs: { id: string; message: MessageId; icon: string; panel: HTMLElement }[],
  onSelect?: (index: number) => void,
): { select: (index: number) => void; saved: number } {
  const buttons = panelTabs.map(({ id, message, icon }, index) => {
    const button = createTabButton(message, icon);
    button.addEventListener('click', () => {
      const isSelected = id === selectedTabs[key];
      if (compact.matches) (side === options ? settingsPanel : options).hidden = true;
      side.hidden = isSelected && !side.hidden;
      if (!isSelected) select(index);
      saveView();
    });
    list.append(button);
    return button;
  });
  const select = (index: number) => {
    selectedTabs[key] = panelTabs[index].id;
    panelTabs.forEach(({ panel }, i) => {
      buttons[i].setAttribute('aria-selected', String(i === index));
      panel.hidden = i !== index;
    });
    onSelect?.(index);
  };
  const saved = panelTabs.findIndex(({ id }) => id === savedView?.[key]);
  return { select, saved: Math.max(saved, 0) };
}

const panels = TABS.map((tab) => {
  const panel = document.createElement('div');
  panel.setAttribute('role', 'tabpanel');
  panel.append(localize(document.createElement('h2'), tab.name));
  for (const control of tab.controls) {
    if (control.kind === 'separator') {
      panel.append(document.createElement('hr'));
    } else if (control.kind === 'caption') {
      const caption = localize(document.createElement('p'), control.label);
      caption.className = 'caption';
      panel.append(caption);
    } else if (control.kind === 'places') {
      panel.append(locationFields, platePlaces);
      placesControl = control;
    } else if (control.kind === 'drawing') {
      panel.append(createDrawingFields(control));
    } else if (control.kind === 'row') {
      const row = document.createElement('div');
      row.className = 'row';
      row.append(...control.controls.map(createControl));
      panel.append(row);
    } else {
      panel.append(createControl(control));
    }
  }
  options.append(panel);
  return panel;
});
const pageTabs = createTabList(
  tabs,
  options,
  'tab',
  TABS.map((tab, i) => ({ id: tab.name, message: tab.button, icon: tab.icon, panel: panels[i] })),
  (index) => {
    activeTab = TABS[index];
    render();
    if (manualZoom === undefined && !document.body.hidden && !astrolabe.showIn3D) zoomToFit();
  },
);

signatureTemplate.closest('label')!.after(...SIGNATURE_CONTROLS.map(createControl));
signatureNumberFonts.after(...SIGNATURE_LAYOUT_CONTROLS.map(createControl));
inscriptionLanguage.closest('label')!.after(...NUMERALS_CONTROLS.map(createControl));
document.querySelector('#numberFonts')!.after(...FONT_CONTROLS.map(createControl));
document.querySelector('#partsHeading')!.after(...PARTS_CONTROLS.map(createControl));
document.querySelector('#layerThicknesses')!.append(...LAYER_CONTROLS.map(createControl));
const reteThicknessLabel = document.querySelector<HTMLElement>('#reteLabel span')!;
document.querySelector('#pagesHeading')!.after(...PAGES_CONTROLS.map(createControl));

for (const select of [
  ...document.querySelectorAll('select:not(.menu select)'),
  ...fontFaceTemplate.content.querySelectorAll('select'),
])
  select.insertAdjacentHTML('afterend', dropDownIcon);
for (const summary of document.querySelectorAll('summary')) summary.insertAdjacentHTML('afterbegin', dropDownIcon);
document.querySelector('#languageMenu')!.insertAdjacentHTML('beforebegin', languageIcon);
for (const field of document.querySelectorAll<HTMLInputElement>('input[type=number]')) {
  field.after(createStepper(field));
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    stepField(field, event.key === 'ArrowUp' ? 1 : -1, event);
  });
}

/** Keep the step buttons out of the tab order. The field already handles the arrow keys. */
function createStepper(field: HTMLInputElement): HTMLSpanElement {
  const stepper = Object.assign(document.createElement('span'), { className: 'stepper' });
  for (const [icon, direction] of [
    [stepUpIcon, 1],
    [stepDownIcon, -1],
  ] as const) {
    const button = Object.assign(document.createElement('button'), { type: 'button', tabIndex: -1, innerHTML: icon });
    button.setAttribute('aria-hidden', 'true');
    button.addEventListener('click', (event) => stepField(field, direction, event));
    stepper.append(button);
  }
  return stepper;
}

/** Step by 1, by 10 with Shift or by the field's smallest increment with Alt. Stay within the field limits. */
function stepField(field: HTMLInputElement, direction: 1 | -1, { altKey, shiftKey }: MouseEvent | KeyboardEvent): void {
  if (field.disabled) return;
  const amount = altKey ? Number(field.step) || 1 : shiftKey ? 10 : 1;
  const min = field.min === '' ? -Infinity : Number(field.min);
  const max = field.max === '' ? Infinity : Number(field.max);
  const value = (Number.isFinite(field.valueAsNumber) ? field.valueAsNumber : Math.max(min, 0)) + direction * amount;
  // Round to tenths to remove floating-point error from the addition.
  field.value = String(Number(Math.min(Math.max(value, min), max).toFixed(1)));
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Message, icon and panel ID for each settings tab. */
const SETTINGS_TABS: [message: MessageId, icon: string, panel: string][] = [
  ['inscriptions-button', inscriptionsIcon, '#inscriptionsPanel'],
  ['signature-button', signatureIcon, '#signaturePanel'],
  ['parts-button', partsIcon, '#partsPanel'],
  ['pages-button', pagesIcon, '#pagesPanel'],
  ['screen-button', screenIcon, '#screenPanel'],
];

const settingsTabList = createTabList(
  settingsTabs,
  settingsPanel,
  'settingsTab',
  SETTINGS_TABS.map(([message, icon, panel]) => ({
    id: message,
    message,
    icon,
    panel: document.querySelector<HTMLElement>(panel)!,
  })),
);
settingsTabList.select(settingsTabList.saved);

const LOCATION_EXAMPLE = { coordinates: '453025N 1204013W' };

/** Show the name and coordinates in the interface language. */
function showPlace(fields: HTMLElement, place: Location): void {
  const name = fields.querySelector('input')!;
  // Show the inscription language until city names load.
  name.value = place.locationName;
  showCityName(name, place);
  showCoordinates(fields, place);
}

/** Display localised coordinates and clear any validation error. */
function showCoordinates(fields: HTMLElement, place: Location): void {
  const coordinates = fields.querySelectorAll('input')[1];
  coordinates.value = formatCoordinates(place.getDisplayString());
  coordinates.setAttribute('aria-invalid', 'false');
  showMessage(fields.querySelector('p')!, null);
}

/** The size and offset affect only the signature. Keep the rest of the 2D preview and its clip paths. */
function updateSignature(control: InputControl): void {
  if (astrolabe.showIn3D) {
    render();
    return;
  }
  if (control.key === 'signatureOffsetPercent') refreshSignatureSize();
  const group = preview.querySelector('g.signature');
  if (!group) return;
  try {
    const template = document.createElement('template');
    template.innerHTML = previewSvg(drawSignature(pageFonts, astrolabe));
    const signature = template.content.querySelector('g.signature');
    group.replaceChildren(...(signature?.children ?? []));
  } catch {
    // The full render reports drawing errors in place of the page.
    render();
  }
}

/** Keep the requested size so it can be restored if the signature gets shorter. */
function refreshSignatureSize(): void {
  const field = inputs.get(SIGNATURE_LAYOUT_CONTROLS[0]) as HTMLInputElement;
  const max = maxSignatureFontSize(pageFonts, astrolabe);
  field.max = Number.isFinite(max) ? String(max) : '';
  const size = Math.min(astrolabe.signatureFontSize, max);
  if (field.valueAsNumber !== size) field.value = String(size);
}

function showSignatureFields(): void {
  userName.value = astrolabe.userName;
  hijriAdjustment.value = String(astrolabe.hijriAdjustment);
}
showSignatureFields();

userName.addEventListener('input', () => {
  astrolabe.userName = userName.value;
  typed();
});

signatureTemplate.addEventListener('input', () => {
  astrolabe.signatureTemplates[astrolabe.inscriptionLanguage] = signatureTemplate.value;
  typed();
});

hijriAdjustment.addEventListener('input', () => {
  astrolabe.hijriAdjustment = Math.trunc(hijriAdjustment.valueAsNumber) || 0;
  render();
  saveSettings();
});

// Mark millimetres, with longer ticks at 5 mm and the longest at 1 cm.
const ticks = Array.from({ length: 51 }, (_, mm) => `M${mm} 0v${mm % 10 === 0 ? 4 : mm % 5 === 0 ? 2.5 : 1.5}`);
ruler.innerHTML = `<path d="M0 0H50${ticks.join('')}" stroke="currentColor" vector-effect="non-scaling-stroke"/>`;

/** Draw the 5 cm ruler at the calibrated scale. */
function showRuler(): void {
  ruler.style.width = `${5 * zoomCorrection}cm`;
}
zoomCorrectionField.value = String(Math.round(zoomCorrection * 100));
showRuler();
zoomCorrectionField.addEventListener('input', () => {
  if (!Number.isFinite(zoomCorrectionField.valueAsNumber)) return;
  zoomCorrection = Math.min(Math.max(zoomCorrectionField.valueAsNumber / 100, 0.25), 4);
  showRuler();
  showZoom();
  saveView();
});

// Clear and reassign the value so the browser reformats the digits after typing.
document.addEventListener('change', (event) => {
  const field = event.target;
  if (field instanceof HTMLInputElement && field.type === 'number' && Number.isFinite(field.valueAsNumber)) {
    const value = String(field.valueAsNumber);
    field.value = '';
    field.value = value;
  }
});

/** Fields, labels and default features for each font family. */
const FONT_LISTS = [
  {
    family: 'serif',
    fields: document.querySelector<HTMLFieldSetElement>('#inscriptionFonts')!,
    label: 'inscriptions-font',
    tooltip: 'inscriptions-font-tooltip',
    features: INSCRIPTION_FEATURES,
  },
  {
    family: 'numbers',
    fields: document.querySelector<HTMLFieldSetElement>('#numberFonts')!,
    label: 'inscriptions-number-font',
    tooltip: 'inscriptions-number-font-tooltip',
    features: INSCRIPTION_NUMBER_FEATURES,
  },
  {
    family: 'signature',
    fields: signatureFonts,
    label: 'signature-font',
    tooltip: 'signature-font-tooltip',
    features: INSCRIPTION_FEATURES,
  },
  {
    family: 'signature-numbers',
    fields: signatureNumberFonts,
    label: 'inscriptions-number-font',
    tooltip: undefined,
    features: INSCRIPTION_NUMBER_FEATURES,
  },
] as const;
type FontList = (typeof FONT_LISTS)[number];

/** The face to replace once the file loads. */
let fontFileTarget: { face: FontFaceInit; list: FontList } | undefined;

/** When the signature shares the text font, show that font and disable the selector. */
function showInscriptionFonts(): void {
  const table = astrolabe.inscriptionFonts[astrolabe.inscriptionLanguage];
  const facesOf = (family: string) => table.filter((face) => face.family === family);
  for (const list of FONT_LISTS) {
    const faces = facesOf(list.family);
    const shown = faces.length ? faces : facesOf('serif').slice(0, 1);
    list.fields.replaceChildren(...shown.map((face, i) => createFontFields(face, list, i === 0)));
  }
  const useTextFonts = facesOf('signature').length === 0;
  signatureFontsText.checked = useTextFonts;
  signatureFonts.querySelector('button')!.before(signatureFontsText);
  if (useTextFonts) {
    for (const control of signatureFonts.querySelectorAll<HTMLSelectElement | HTMLButtonElement>('select, button')) {
      control.disabled = true;
    }
  }
}

/** Label only the main font. Its button adds a fallback. Each fallback has a remove button. */
function createFontFields(face: FontFaceInit, list: FontList, isMain: boolean): HTMLDivElement {
  const fields = fontFaceTemplate.content.firstElementChild!.cloneNode(true) as HTMLDivElement;
  const label = fields.querySelector('label')!;
  const select = label.querySelector('select')!;
  if (isMain) {
    if (list.tooltip) localize(label, list.tooltip);
    localize(label.querySelector('span')!, list.label);
  } else {
    localize(select, 'inscriptions-fallback-font');
  }
  // An empty value marks the option for loading a font file. The Single-line fonts checkbox selects variants that
  // are omitted from this list.
  const addFontOption = localize(new Option('', ''), 'inscriptions-font-file');
  const listed = [...fonts].filter(({ isSingleLine }) => !isSingleLine);
  select.replaceChildren(addFontOption, ...listed.map(({ family }) => new Option(family, family)));
  select.value = face.source;
  select.addEventListener('change', () => {
    if (select.value) {
      setFontSource(face, list, select.value);
      return;
    }
    // Keep showing the current font until the file loads.
    select.value = face.source;
    fontFileTarget = { face, list };
    fontFile.click();
  });
  const features = fields.querySelector<HTMLDivElement>('[popover]')!;
  const availableFeatures = fontFeatures(face.source);
  features.replaceChildren(...featureCheckboxes(availableFeatures, face.featureSettings));
  features.addEventListener('change', () => {
    face.featureSettings = checkedFeatures(features);
    changed();
  });
  const featuresButton = createIconButton(fontFeaturesIcon, 'inscriptions-font-features');
  featuresButton.popoverTargetElement = features;
  featuresButton.disabled = availableFeatures.length === 0;
  label.after(
    createChangeButton(
      isMain ? addIcon : removeIcon,
      isMain ? 'inscriptions-fallback-font-add' : 'inscriptions-fallback-font-remove',
      () => {
        const table = astrolabe.inscriptionFonts[astrolabe.inscriptionLanguage];
        if (isMain) table.push({ ...face });
        else table.splice(table.indexOf(face), 1);
        showInscriptionFonts();
      },
    ),
    featuresButton,
  );
  return fields;
}

/** Reset the features to the new font's defaults. */
function setFontSource(face: FontFaceInit, list: FontList, source: string): void {
  face.source = source;
  face.featureSettings = list.features[source] ?? 'normal';
  showInscriptionFonts();
  changed();
}

/** Returns the features that HarfBuzz does not enable by default. */
function fontFeatures(source: string): { tag: string; name?: string }[] {
  const features = findFace(fonts, source)?.features(interfaceLanguage()) ?? [];
  return features.filter(({ tag }) => !DEFAULT_FEATURES.has(tag));
}

/** Encode checked features as a CSS font-feature-settings value. */
function checkedFeatures(list: HTMLElement): string {
  const tags = [...list.querySelectorAll<HTMLInputElement>('input:checked')].map(({ value }) => `'${value}'`);
  return tags.join(', ') || 'normal';
}

/** Check each feature enabled in font-feature-settings. */
function featureCheckboxes(features: { tag: string; name?: string }[], featureSettings: string): HTMLLabelElement[] {
  return features.map(({ tag, name }) => {
    const checkbox = Object.assign(document.createElement('input'), { type: 'checkbox', value: tag, title: tag });
    checkbox.checked = featureSettings.includes(`'${tag}'`);
    const text = setFeatureName(Object.assign(document.createElement('span'), { dir: 'auto' }), tag, name);
    const label = document.createElement('label');
    label.append(text, ' ', checkbox);
    return label;
  });
}

/** Prefer the font's own name, then a numbered variant or registered name. Fall back to the tag. */
function setFeatureName(element: HTMLElement, tag: string, fontName: string | undefined): HTMLElement {
  const numbered = /^(ss|cv)(\d\d)$/.exec(tag);
  const id = `feature-${tag}`;
  if (fontName) element.textContent = fontName;
  else if (numbered) {
    const kind = numbered[1] === 'ss' ? 'feature-stylistic-set' : 'feature-character-variant';
    localize(element, kind, { number: Number(numbered[2]) });
  } else if (isMessageId(id)) localize(element, id);
  else element.textContent = tag;
  return element;
}

/** Refresh the fonts and pages. Use the previous language to recognise city names that need translating. */
function showInscriptionLanguage(previousLanguage: InscriptionLanguage): void {
  inscriptionLanguage.value = astrolabe.inscriptionLanguage;
  showInscriptionFonts();
  changed();
  if (astrolabe.inscriptionLanguage !== previousLanguage) translateCityNames(previousLanguage);
}

inscriptionLanguage.value = astrolabe.inscriptionLanguage;
showInscriptionFonts();
inscriptionLanguage.addEventListener('change', () => {
  const previousLanguage = astrolabe.inscriptionLanguage;
  astrolabe.inscriptionLanguage = inscriptionLanguage.value as InscriptionLanguage;
  showInscriptionLanguage(previousLanguage);
});
// Start a separate signature font list with the main text font.
signatureFontsText.addEventListener('change', () => {
  const language = astrolabe.inscriptionLanguage;
  const table = astrolabe.inscriptionFonts[language].filter(({ family }) => family !== 'signature');
  if (!signatureFontsText.checked)
    table.push({ ...table.find(({ family }) => family === 'serif')!, family: 'signature' });
  astrolabe.inscriptionFonts[language] = table;
  showInscriptionFonts();
  changed();
});
/** Register the font and store it for the next visit. */
function addFont(family: string, data: ArrayBuffer): void {
  const loaded = new FontFace(family, data);
  replaceFamily(fonts, loaded);
  replaceFamily(pageFonts, loaded);
  loadedFonts.set(family, data);
  database?.transaction('fonts', 'readwrite').objectStore('fonts').put({ family, data });
}
fontFile.addEventListener('change', async () => {
  const file = fontFile.files?.[0];
  const target = fontFileTarget;
  if (!file || !target) return;
  try {
    const data = await file.arrayBuffer();
    const family = familyName(data) || file.name;
    addFont(family, data);
    setFontSource(target.face, target.list, family);
    showMessage(status, null);
  } catch (error) {
    reportError(status, 'inscriptions-font-error', error, file.name);
  } finally {
    fontFile.value = '';
  }
});
let cityDataPromise: Promise<City[]> | undefined;
const citySearches = new Map<string, Promise<CitySearch | undefined>>();

/** Load the city data once. Default to the interface language and return undefined if loading fails. */
function loadCities(language = interfaceLanguage()): Promise<CitySearch | undefined> {
  cityDataPromise ??= fetch(citiesUrl).then((response) => response.json());
  let searchPromise = citySearches.get(language);
  if (!searchPromise) {
    searchPromise = cityDataPromise
      .then((cities) => createCitySearch(cities, language, formatMessage(language, 'place-separator')))
      .catch(() => undefined);
    citySearches.set(language, searchPromise);
  }
  return searchPromise;
}

function loadInscriptionCities(): Promise<CitySearch | undefined> {
  return loadCities(astrolabe.inscriptionLanguage);
}

let suggestions: Suggestion[] = [];

function showCitySuggestions(found: Suggestion[]): void {
  suggestions = found;
  cityList.replaceChildren(...found.map(({ value }) => Object.assign(document.createElement('option'), { value })));
}

/** Preload both sets of city names on focus. */
function preloadCities(): void {
  loadCities();
  loadInscriptionCities();
}

/** Suggest cities in the interface language and return the selected city's name in the inscription language. */
async function pickCity(input: HTMLInputElement): Promise<Location | undefined> {
  const picked = suggestions.find(({ value }) => value === input.value);
  if (!picked) {
    const typed = input.value;
    loadCities().then((search) => {
      // Only update suggestions if the input has not changed.
      if (input.value === typed) showCitySuggestions(search?.search(typed) ?? []);
    });
    return undefined;
  }
  input.value = picked.label;
  showCitySuggestions([]);
  return Location.at(picked.location, (await loadInscriptionCities())?.labelAt(picked.location) ?? picked.label);
}

function createIconButton(icon: string, id: MessageId): HTMLButtonElement {
  return localize(Object.assign(document.createElement('button'), { type: 'button', innerHTML: icon }), id);
}

function createChangeButton(icon: string, id: MessageId, change: () => void): HTMLButtonElement {
  const button = createIconButton(icon, id);
  button.addEventListener('click', () => {
    change();
    changed();
  });
  return button;
}

function createPlaceFields(place: Location, icon: string, id: MessageId, change: () => void): HTMLDivElement {
  const fields = placeTemplate.content.firstElementChild!.cloneNode(true) as HTMLDivElement;
  const [name, coordinates] = fields.querySelectorAll('input');
  const error = fields.querySelector('p')!;
  fields.append(createChangeButton(icon, id, change));
  for (const input of [name, coordinates]) input.addEventListener('focus', preloadCities);
  name.addEventListener('input', async () => {
    // Selecting a city fills in its coordinates and stores its name in the inscription language.
    const city = await pickCity(name);
    if (city) {
      place.locationName = city.locationName;
      place.setLocation(city.getDisplayString());
      showCoordinates(fields, place);
      changed();
      return;
    }
    place.locationName = name.value;
    typed();
  });
  coordinates.addEventListener('input', () => {
    const value = readCoordinates(coordinates.value);
    const valid = Location.isValidLocation(value);
    coordinates.setAttribute('aria-invalid', String(!valid));
    showMessage(error, valid ? null : 'location-error', LOCATION_EXAMPLE);
    if (valid) {
      const from = place.getDisplayString();
      place.setLocation(value);
      changed();
      updateLocationName(name, place, from);
    }
  });
  return fields;
}

/** Update automatic names after a coordinate change. Clear the name if no city matches. */
async function updateLocationName(input: HTMLInputElement, place: Location, from: string): Promise<void> {
  const to = place.getDisplayString();
  const name = place.locationName;
  const search = await loadInscriptionCities();
  // Ignore the result if the name or coordinates changed while the city data was loading.
  if (place.getDisplayString() !== to || place.locationName !== name) return;
  const newName = nameAfterCoordinateChange(name, from, to, (at) => search?.labelAt(at));
  if (newName === name) return;
  place.locationName = newName;
  showCityName(input, place);
  render();
  saveSettings();
}

/** Translate automatic location names on the plates when the inscription language changes. */
async function translateCityNames(previousLanguage: InscriptionLanguage): Promise<void> {
  const { location } = astrolabe;
  const name = location.locationName;
  const coordinates = location.getDisplayString();
  const [fromSearch, toSearch] = await Promise.all([loadCities(previousLanguage), loadInscriptionCities()]);
  let renamedAnyPlace = false;
  const rename = (place: Location): void => {
    const newName = nameAfterLanguageChange(
      place.locationName,
      place.getDisplayString(),
      (at) => fromSearch?.labelAt(at),
      (at) => toSearch?.labelAt(at),
    );
    if (newName === place.locationName) return;
    place.locationName = newName;
    if (place === location) showCityName(locationFields.querySelector('input')!, place);
    renamedAnyPlace = true;
  };
  for (const place of astrolabe.platePlaces) rename(place);
  // Keep any edits made while the city data was loading.
  if (location.locationName === name && location.getDisplayString() === coordinates) rename(location);
  if (!renamedAnyPlace) return;
  showPlatePlaces();
  render();
  saveSettings();
}

/** Translate automatic city names for display. Leave names entered by hand alone. */
async function showCityName(input: HTMLInputElement, city: Location): Promise<void> {
  const name = city.locationName;
  const coordinates = city.getDisplayString();
  const translated = defaultCityName(city, interfaceLanguage());
  if (translated || interfaceLanguage() === astrolabe.inscriptionLanguage) {
    input.value = translated ?? name;
    return;
  }
  const [inscriptionSearch, interfaceSearch] = await Promise.all([loadInscriptionCities(), loadCities()]);
  // Ignore the result if the name or coordinates changed while the city data was loading.
  if (city.locationName !== name || city.getDisplayString() !== coordinates) return;
  input.value = nameAfterLanguageChange(
    name,
    coordinates,
    (at) => inscriptionSearch?.labelAt(at),
    (at) => interfaceSearch?.labelAt(at),
  );
}

/** Logs the exception and shows only the localized message and, when available, the filename. */
function reportError(element: HTMLElement, id: MessageId, error: unknown, file?: string): void {
  console.error(file ?? id, error);
  showMessage(element, id, file === undefined ? undefined : { file });
}

/** Shows a message in a status line, or clears it. */
function showMessage(element: HTMLElement, id: MessageId | null, args?: Record<string, string>): void {
  if (id) {
    localize(element, id, args);
  } else {
    element.removeAttribute('data-l10n-id');
    element.removeAttribute('data-l10n-args');
    element.replaceChildren();
  }
}

type PageRenderer<T> = (page: Extract<Page, { createPage: () => string }>) => T | undefined;

/** Validate all locations before saving or printing. Skip 3D models. */
function createPages<T>(pages: Page[], render: PageRenderer<T>): DrawnPage<T>[] | null {
  showMessage(status, null);
  const invalid = options.querySelector<HTMLInputElement>('.place [aria-invalid="true"]:enabled');
  if (invalid) {
    showMessage(status, 'location-error', LOCATION_EXAMPLE);
    invalid.focus();
    return null;
  }
  const drawn: DrawnPage<T>[] = [];
  for (const page of pages) {
    if (!('createPage' in page)) continue;
    try {
      const drawing = render(page);
      if (drawing !== undefined) drawn.push({ file: page.file, drawing, backOf: page.backOf });
    } catch (error) {
      reportError(status, 'save-error', error, page.file);
      return null;
    }
  }
  return drawn;
}

/**
 * Exports pages as separate files in a ZIP archive, or as one combined SVG or DXF file for laser cutting. Laser exports
 * omit pages without parts.
 */
async function exportPages(isForLaser: boolean, isDxf: boolean, isOneFile: boolean): Promise<void> {
  if (exportController) return;
  const controller = new AbortController();
  exportController = controller;
  setExportBusy(true);
  try {
    const { pages, sheetWidth } = createExportSnapshot();
    const save = async <T>(render: PageRenderer<T>, request: (pages: DrawnPage<T>[]) => ExportRequest) => {
      const drawn: DrawnPage<T>[] = [];
      for (const page of pages) {
        // Let the dialog paint and handle Cancel between page draws.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        if (controller.signal.aborted) return null;
        const next = createPages([page], render);
        if (!next) return null;
        drawn.push(...next);
      }
      return exportFiles(request(drawn), controller.signal);
    };
    const format = { isDxf, isOneFile, sheetWidth };
    const result = isForLaser
      ? await save(
          (page) => page.drawPage?.().toLaserPage({ name: page.file.replace(/\.svg$/, '') }),
          (pages) => ({ ...format, isForLaser: true, pages }),
        )
      : await save(
          (page) => page.createPage((ctx) => ctx.toSVG(page.file.replace(/\.svg$/, ''))),
          (pages) => ({ ...format, isForLaser: false, pages }),
        );
    if (result && !controller.signal.aborted) download(result.file, result.data);
  } catch (error) {
    if (!controller.signal.aborted) {
      const extension = isForLaser && isOneFile ? (isDxf ? 'dxf' : 'svg') : 'zip';
      reportError(status, 'save-error', error, `${isForLaser ? 'astrolabe-laser' : 'astrolabe'}.${extension}`);
    }
  } finally {
    // A cancelled job may finish after the user has started another export.
    if (exportController === controller) {
      exportController = undefined;
      setExportBusy(false);
      exportDialog.close();
      options.querySelector<HTMLInputElement>('.place [aria-invalid="true"]:enabled')?.focus();
    }
  }
}

/** Snapshot fonts and settings so edits between pages cannot change an export in progress. */
function createExportSnapshot(): { pages: Page[]; sheetWidth: number } {
  const copy = new Astrolabe();
  applySettings(copy, collectSettings(astrolabe).settings);
  copy.epochYear = astrolabe.epochYear;
  copy.throneDrawing = astrolabe.throneDrawing;
  copy.reteDrawing = astrolabe.reteDrawing;
  copy.ruleDrawing = astrolabe.ruleDrawing;
  copy.alidadeDrawing = astrolabe.alidadeDrawing;
  const exportFonts = new FontFaceSet(fonts);
  setInscriptionFonts(exportFonts, copy);
  return { pages: allPages(createTabs(exportFonts, copy)), sheetWidth: copy.sheetWidth };
}

/** Keep Cancel available while preparing the pages. */
const exportDialog = document.querySelector<HTMLDialogElement>('#export')!;
const [exportForLaser, exportAsDxf, exportOneFile] = ['#exportForLaser', '#exportAsDxf', '#exportOneFile'].map((id) =>
  exportDialog.querySelector<HTMLInputElement>(id)!,
);
const exportButton = exportDialog.querySelector<HTMLButtonElement>('[value="export"]')!;
const exportProgress = exportDialog.querySelector<HTMLProgressElement>('progress')!;
let exportController: AbortController | undefined;

function setExportBusy(busy: boolean): void {
  exportForLaser.disabled = exportButton.disabled = busy;
  exportAsDxf.disabled = busy || !exportForLaser.checked;
  exportOneFile.disabled = exportAsDxf.disabled;
  exportProgress.hidden = !busy;
  exportDialog.setAttribute('aria-busy', String(busy));
}

function cancelExport(): void {
  const controller = exportController;
  exportController = undefined;
  controller?.abort();
  setExportBusy(false);
}

// Only laser exports support DXF and combined files.
exportDialog.addEventListener('change', () => {
  setExportBusy(Boolean(exportController));
});
exportDialog.addEventListener('submit', (event) => {
  if ((event.submitter as HTMLButtonElement | null)?.value === 'export') {
    event.preventDefault();
    void exportPages(exportForLaser.checked, exportAsDxf.checked, exportOneFile.checked);
  } else {
    cancelExport();
  }
});
exportDialog.addEventListener('cancel', cancelExport);

const pageStyle = document.head.appendChild(document.createElement('style'));

function print(pages: Page[]): void {
  const drawn = createPages(pages, (page) => page.createPage());
  if (!drawn?.length) return;
  pageStyle.textContent = `@page { size: ${astrolabe.paper.page}; }`;
  printArea.innerHTML = drawn.map(({ drawing }) => `<div class="page">${drawing}</div>`).join('');
  uniqueIds(printArea);
  window.print();
}
window.addEventListener('afterprint', () => printArea.replaceChildren());

const ACTIONS: Record<string, () => void> = {
  open: () => settingsFile.click(),
  save: () => void saveSettingsFile(),
  export: () => {
    // Escape closes the dialog and keeps its last return value.
    exportDialog.returnValue = '';
    exportDialog.showModal();
  },
  'print-all': () => print(allPages(TABS)),
  'print-current': () => print(includedPages([activeTab])),
  'zoom-out': () => zoomAtMiddle(zoom / ZOOM_STEP),
  'zoom-in': () => zoomAtMiddle(zoom * ZOOM_STEP),
  'zoom-to-fit': zoomToFit,
  'reset-rotation': () => modelView?.resetRotation(),
  'actual-size': () => zoomAtMiddle(1),
  'full-screen': toggleFullScreen,
};
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-action]')) {
  button.addEventListener('click', () => ACTIONS[button.dataset.action!]());
}

// Use Ctrl on Windows and Linux and Cmd on Mac. Override browser shortcuts for zoom and file operations, but leave
// Shift combinations to the browser.
const isMac = navigator.userAgent.includes('Mac');
const SHORTCUT_KEYS = new Map([
  ['+', 'zoom-in'],
  ['=', 'zoom-in'],
  ['-', 'zoom-out'],
  ['0', 'actual-size'],
  ['O', 'open'],
  ['S', 'save'],
  ['E', 'export'],
]);
document.addEventListener('keydown', (event) => {
  // Use physical key codes so letter and digit shortcuts stay the same across keyboard layouts.
  const isLetter = event.code.startsWith('Key');
  const key = isLetter || event.code.startsWith('Digit') ? event.code.slice(-1) : event.key;
  const action = isLetter && event.shiftKey ? undefined : SHORTCUT_KEYS.get(key);
  if (!(isMac ? event.metaKey : event.ctrlKey) || !action) return;
  event.preventDefault();
  ACTIONS[action]();
});
// Show File menu shortcuts after the item names, using ⌘ on a Mac.
for (const [key, action] of SHORTCUT_KEYS) {
  const option = document.querySelector(`#fileMenu option[value='${action}']`);
  option?.append(' ', Object.assign(document.createElement('kbd'), { textContent: isMac ? `⌘${key}` : `Ctrl+${key}` }));
}

// Hide the button if the browser lacks full screen support.
const fullScreenButton = document.querySelector<HTMLButtonElement>('#toolbar [data-action=full-screen]')!;
if (!document.fullscreenEnabled) fullScreenButton.remove();
document.addEventListener('fullscreenchange', () => {
  const isFullScreen = Boolean(document.fullscreenElement);
  fullScreenButton.innerHTML = isFullScreen ? exitFullScreenIcon : fullScreenIcon;
  fullScreenButton.setAttribute('aria-pressed', String(isFullScreen));
});

presets.options[0].after(...PRESET_IDS.map((id) => localize(new Option('', id), id)));

/** Reset the menu after each choice so the same item can be selected again. */
function onMenuChoice(menu: HTMLSelectElement, run: (item: string) => void): void {
  menu.addEventListener('change', () => {
    run(menu.value);
    menu.selectedIndex = 0;
  });
}
onMenuChoice(document.querySelector('#fileMenu')!, (action) => ACTIONS[action]());

function dataUrl(data: BlobPart, type: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([data], { type }));
  });
}

/** Collects the settings and embeds the custom fonts and drawings they use. */
async function collectSettingsFile() {
  const saved = collectSettings(astrolabe);
  const sources = new Set(
    Object.values(astrolabe.inscriptionFonts).flatMap((faces) => faces.map(({ source }) => source)),
  );
  const fontFiles = [...sources].flatMap((name) => {
    const data = loadedFonts.get(name);
    return data ? [{ name, data, type: 'application/octet-stream' }] : [];
  });
  const drawingFiles = DRAWING_CONTROLS.flatMap(({ part, get }) => {
    const key = get(astrolabe);
    const data = DRAWING_PARTS[part].drawings.get(key);
    if (!key || !data) return [];
    // Only browser storage needs the prefix. A settings file has at most one drawing per part.
    const name = key.slice(key.lastIndexOf('/') + 1);
    saved.settings[part] = name;
    return [{ name, part, data, type: 'image/svg+xml' }];
  });
  const files = await Promise.all(
    [...fontFiles, ...drawingFiles].map(async ({ data, type, ...file }) => ({
      ...file,
      data: await dataUrl(data, type),
    })),
  );
  return { ...saved, files: files.length ? files : undefined };
}

let settingsImport = Promise.resolve();

/** Imports settings in order, keeping the controls unchanged until each import finishes. */
function useSettings(
  settings: Preset['settings'],
  files: SettingsFile[] = [],
  prefix = '',
  preset?: Preset,
): Promise<void> {
  const pending = settingsImport.then(async () => {
    const previous = [options.inert, settingsPanel.inert, presets.disabled, settingsFile.disabled];
    options.inert = settingsPanel.inert = presets.disabled = settingsFile.disabled = true;
    try {
      await importSettings(settings, files, prefix, preset);
    } finally {
      [options.inert, settingsPanel.inert, presets.disabled, settingsFile.disabled] = previous;
    }
  });
  // A failed import must not prevent the next one from running.
  settingsImport = pending.catch(() => {});
  return pending;
}

/** Checks and stores an import before changing the current settings or file lists. */
async function importSettings(
  settings: Preset['settings'],
  files: SettingsFile[] = [],
  prefix = '',
  preset?: Preset,
): Promise<void> {
  const fontFiles: { family: string; data: ArrayBuffer; face: FontFace }[] = [];
  const drawingFiles: StoredDrawing[] = [];
  for (const { name, part, data } of files) {
    const response = await fetch(data);
    if (!response.ok) throw new Error(`${name} could not be read (${response.status})`);
    const prefixed = prefixedName(prefix, name);
    if (part) {
      drawingFiles.push({ part, name: prefixed, svg: await response.text() });
    } else {
      const data = await response.arrayBuffer();
      try {
        fontFiles.push({ family: prefixed, data, face: new FontFace(prefixed, data) });
      } catch (error) {
        throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
      }
    }
  }

  // Settings can change places and font tables in place, so validate on an independent astrolabe.
  const candidate = new Astrolabe();
  applySettings(candidate, collectSettings(astrolabe).settings);
  applySettings(candidate, settings);
  if (drawingFiles.length || DRAWING_CONTROLS.some((control) => control.get(candidate))) await loadPathops();
  const readDrawing = (part: DrawingPart, name: string, svg: string) => {
    try {
      DRAWING_PARTS[part].use(new DOMParser().parseFromString(svg, 'image/svg+xml'), candidate);
    } catch (error) {
      throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
  };
  // Check embedded drawings even if the settings do not select them.
  for (const { part, name, svg } of drawingFiles) readDrawing(part, name, svg);
  for (const control of DRAWING_CONTROLS) {
    const name = control.get(candidate);
    if (!name) {
      DRAWING_PARTS[control.part].use(undefined, candidate);
      continue;
    }
    const svg =
      drawingFiles.findLast((file) => file.part === control.part && file.name === name)?.svg ??
      DRAWING_PARTS[control.part].drawings.get(name);
    if (svg === undefined) throw new Error(`The drawing ${name} is missing`);
    readDrawing(control.part, name, svg);
  }
  const checkedFonts = new FontFaceSet(fonts);
  for (const { face } of fontFiles) replaceFamily(checkedFonts, face);
  setInscriptionFonts(checkedFonts, candidate);

  // One transaction keeps a failed write from replacing only some of the stored files.
  if (database && (fontFiles.length || drawingFiles.length)) {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(['fonts', 'drawings'], 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error('Could not store imported files'));
      try {
        for (const { family, data } of fontFiles) transaction.objectStore('fonts').put({ family, data });
        for (const drawing of drawingFiles) transaction.objectStore('drawings').put(drawing);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    });
  }

  for (const { family, data, face } of fontFiles) {
    replaceFamily(fonts, face);
    replaceFamily(pageFonts, face);
    loadedFonts.set(family, data);
  }
  for (const { part, name, svg } of drawingFiles) DRAWING_PARTS[part].drawings.set(name, svg);
  const previousLanguage = astrolabe.inscriptionLanguage;
  applySettings(astrolabe, settings);
  astrolabe.reteDrawing = candidate.reteDrawing;
  astrolabe.throneDrawing = candidate.throneDrawing;
  astrolabe.alidadeDrawing = candidate.alidadeDrawing;
  astrolabe.ruleDrawing = candidate.ruleDrawing;
  if (preset) activePreset = preset;
  for (const { showEntries } of drawingFields) showEntries();
  // A preset or settings file can change any setting, so refresh every field.
  showDefaultCheckboxes();
  showSignatureFields();
  localizeFields();
  showInscriptionLanguage(previousLanguage);
}
async function saveSettingsFile(): Promise<void> {
  try {
    const file = JSON.stringify(await collectSettingsFile(), null, 2);
    download('astrolabe-settings.json', new Blob([file], { type: 'application/json' }));
  } catch (error) {
    reportError(status, 'app-error', error);
  }
}
onMenuChoice(presets, async (id) => {
  try {
    const preset = await loadPreset(id as PresetId);
    await useSettings(preset.settings, preset.files, presetFileName(preset.id), preset);
    showMessage(status, null);
  } catch (error) {
    reportError(status, 'app-error', error);
  }
});
// Opening a settings file keeps the active preset. Save differences relative to that preset.
settingsFile.addEventListener('change', async () => {
  const file = settingsFile.files?.[0];
  settingsFile.value = '';
  if (!file) return;
  try {
    const { settings, files } = readSettingsFile(JSON.parse(await file.text()));
    showMessage(status, null);
    // Prefix embedded filenames with the settings filename.
    const prefix = file.name.replace(/\.json$/i, '');
    await useSettings(withPrefix(settings, files, prefix), files, prefix);
  } catch (error) {
    reportError(status, 'menu-file-open-error', error, file.name);
  }
});
const aboutDialog = document.querySelector<HTMLDialogElement>('#about')!;
localize(aboutDialog.querySelector('[data-l10n-id=dialog-version]')!, 'dialog-version', { version });
const project = aboutDialog.querySelector<HTMLAnchorElement>('[data-l10n-name="project"]')!;
localize(project.parentElement!, 'about-astrolabe-generator', { project: project.outerHTML });
onMenuChoice(document.querySelector('#helpMenu')!, () => aboutDialog.showModal());

const TOOLBAR_ICONS: Record<string, string> = {
  export: saveIcon,
  'print-all': printIcon + printIcon,
  'print-current': printIcon,
  'zoom-out': zoomOutIcon,
  'zoom-in': zoomInIcon,
  'zoom-to-fit': zoomToFitIcon,
  'reset-rotation': resetRotationIcon,
  'full-screen': fullScreenIcon,
};
for (const button of document.querySelectorAll<HTMLButtonElement>('#toolbar [data-action]')) {
  button.innerHTML = TOOLBAR_ICONS[button.dataset.action!];
}

/** Themes in toggle order. */
const THEMES: { scheme: string; icon: string; name: MessageId }[] = [
  { scheme: 'auto', icon: automaticThemeIcon, name: 'menu-theme-auto' },
  { scheme: 'light', icon: lightThemeIcon, name: 'menu-theme-light' },
  { scheme: 'dark', icon: darkThemeIcon, name: 'menu-theme-dark' },
];
const themeButton = document.querySelector<HTMLButtonElement>('#themeButton')!;
let theme = 0;

function showTheme(): void {
  const { scheme, icon, name } = THEMES[theme];
  document.documentElement.dataset.colorScheme = scheme;
  void showPreviewOutlines();
  themeButton.innerHTML = icon;
  localize(themeButton, name);
}
showTheme();
systemDark.addEventListener('change', showPreviewOutlines);
themeButton.addEventListener('click', () => {
  theme = (theme + 1) % THEMES.length;
  showTheme();
});

modelButton.addEventListener('click', () => {
  astrolabe.showIn3D = !astrolabe.showIn3D;
  changed();
});

// On the first visit, wait for the drawing and font controls before loading files from the preset.
if (savedSettings === null && activePreset.files.length) {
  await useSettings(activePreset.settings, activePreset.files, presetFileName(activePreset.id));
}
showDefaultCheckboxes();
refresh();
pageTabs.select(pageTabs.saved);
saveView();
saveSettings();

/** Show feature names, city names and coordinates in the interface language. */
function localizeFields(): void {
  showInscriptionFonts();
  showPlace(locationFields, astrolabe.location);
  showPlatePlaces();
}

setupLanguageMenu(document.querySelector<HTMLSelectElement>('#languageMenu')!, (language) => {
  // Keep the same point in view when the order of the pages reverses.
  const page = pageInMiddle();
  setLanguage(language);
  localizeFields();
  if (page) {
    const { left, width } = preview.getBoundingClientRect();
    preview.scrollBy(page.svg.getBoundingClientRect().left + page.offsetX - (left + width / 2), 0);
  }
});
if (failedFontNames.length) {
  showMessage(status, 'inscriptions-font-error', { file: failedFontNames.join(' · ') });
}

l10n.connectRoot(document.documentElement);
await l10n.translateRoots();
// Show the page after translating its text.
document.body.hidden = false;
// Fit centres the drawing. Restore the scroll position only at a saved zoom.
if (manualZoom !== undefined && typeof savedView?.x === 'number' && typeof savedView.y === 'number') {
  preview.scrollTo(
    savedView.x * preview.scrollWidth - preview.clientWidth / 2,
    savedView.y * preview.scrollHeight - preview.clientHeight / 2,
  );
}

// The development server has no service worker.
if (import.meta.env.PROD) navigator.serviceWorker?.register('sw.js').catch((error) => console.warn(error));
