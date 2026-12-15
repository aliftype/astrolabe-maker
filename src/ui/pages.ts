import { Astrolabe, type MaterialLayer } from '../astrolabe.ts';
import * as BackPrintEngine from '../pages/back-print-engine.ts';
import * as FrontPrintEngine from '../pages/front-print-engine.ts';
import * as RetePrintEngine from '../pages/rete-print-engine.ts';
import * as RulePrintEngine from '../pages/rule-print-engine.ts';
import * as AdvancedHoraryQuadrant from '../pages/advanced-horary-quadrant.ts';
import * as BasicHoraryQuadrant from '../pages/basic-horary-quadrant.ts';
import * as EqualHours from '../pages/equal-hours.ts';
import * as SineQuadrant from '../pages/sine-quadrant.ts';
import * as UniversalPrintEngine from '../pages/universal-print-engine.ts';
import type { FontFaceSet } from '../graphics/font.ts';
import { type GraphicsContext, MM } from '../graphics/graphics-context.ts';
import {
  ASTROLABE_CONTROLS,
  BACK_CONTROLS,
  type Control,
  FRONT_CONTROLS,
  PLATES_CONTROLS,
  QUADRANT_CONTROLS,
  RETE_CONTROLS,
  RULERS_CONTROLS,
  VARIATIONS_CONTROLS,
  withinLimits,
} from './controls.ts';
import type { MessageId } from './messages.ts';
import type { ModelPart } from './model.ts';
import astrolabeIcon from '../../assets/icons/astrolabe.svg?raw';
import frontIcon from '../../assets/icons/front.svg?raw';
import backIcon from '../../assets/icons/back.svg?raw';
import plateIcon from '../../assets/icons/plate.svg?raw';
import reteIcon from '../../assets/icons/rete.svg?raw';
import rulersIcon from '../../assets/icons/rule.svg?raw';
import variationsIcon from '../../assets/icons/universal.svg?raw';
import quadrantsIcon from '../../assets/icons/quadrant.svg?raw';

type RenderPage = (drawing: GraphicsContext, drawShape?: () => GraphicsContext, layer?: string) => string;
// Show the translucent sheet in the preview. Print only the markings on it.
const renderSvg: RenderPage = (drawing, _, layer) => (layer === 'film' ? '' : drawing.toSVG());

/** Keep centre marks visible and shade the rete on its own page and over the plate. */
export function previewSvg(
  drawing: GraphicsContext,
  { layer, film, foreground = 'currentColor' }: { layer?: string; film?: GraphicsContext; foreground?: string } = {},
): string {
  const unfilledFilm = 'light-dark(#eee7, #3337)';
  let partFill;
  if (layer === 'rete') partFill = drawing.fillsShapes ? '#ae9c6e' : '#c7c7c7';
  if (layer === 'film') partFill = drawing.fillsShapes ? '#fff7' : unfilledFilm;
  const svg = drawing.toSVG(undefined, { partFill, currentColor: foreground });
  if (!film) return svg;
  // On white paper the film needs a little grey to show up.
  const tint = drawing.fillsShapes ? 'light-dark(#eee7, #fff7)' : unfilledFilm;
  return `<div class="assembly">${film.toSVG(undefined, { partFill: tint })}${svg}</div>`;
}

/** Only printable pages can be saved or printed. The 3D model is for preview. */
export type Page = {
  file: string;
  included?: () => boolean;
  /** Show the back face from behind in 3D. */
  isBack?: boolean;
  /** Position along the model's axis for an assembled face. */
  depth?: number;
  /** Which sheet determines the thickness of this page's part. */
  material?: MaterialLayer;
  /** Extra geometry for the 3D model of a part. */
  part?: () => Partial<ModelPart>;
  /** A page that shows several parts at different thicknesses. */
  parts?: () => ModelPart[];
  /** Filename of the matching front page for a two-sided part. */
  backOf?: string;
} & (
  { createPage: (render?: RenderPage) => string; drawPage?: () => GraphicsContext } | { createModel: () => ModelPart[] }
);

export interface Tab {
  /** Message ID for the tab name, also used as the panel heading. */
  name: MessageId;
  /** Message ID for the tab button's title and aria-label. */
  button: MessageId;
  /** The SVG markup of the tab's icon. */
  icon: string;
  controls: Control[];
  pages: Page[];
}

/** A printable page and the drawing used for laser export. */
function printablePage(drawPage: () => GraphicsContext, drawShape?: () => GraphicsContext) {
  return { drawPage, createPage: (render = renderSvg) => render(drawPage(), drawShape) };
}

/** Draw one page per plate side. In a set, label the sides a and b under the same plate number. */
function platePages(fonts: FontFaceSet, astrolabe: Astrolabe): Page[] {
  const fileOf = (i: number) =>
    astrolabe.plateMode === 'one' ? 'AstrolabePlate.svg' : `AstrolabePlate${Math.floor(i / 2) + 1}${'ab'[i % 2]}.svg`;
  return FrontPrintEngine.plateSides(astrolabe).map((side, i) => ({
    file: fileOf(i),
    material: 'plate',
    ...printablePage(() => FrontPrintEngine.drawPlatePage(fonts, side)),
    backOf: i % 2 === 1 ? fileOf(i - 1) : undefined,
  }));
}

/**
 * Draw one rete per hemisphere, starting with the main location's hemisphere. Use the first matching plate side and
 * include the hemisphere in the filename when both are present.
 */
function retePages(fonts: FontFaceSet, astrolabe: Astrolabe): Page[] {
  const isSouthern = ({ location }: Astrolabe): boolean => location.latHemisphere === 'S';
  const sides = FrontPrintEngine.plateSides(astrolabe);
  const retes = sides.filter((side, i) => sides.findIndex((other) => isSouthern(other) === isSouthern(side)) === i);
  return retes.map((rete) => ({
    file: retes.length > 1 ? `AstrolabeRete${isSouthern(rete) ? 'Southern' : 'Northern'}.svg` : 'AstrolabeRete.svg',
    material: 'rete',
    ...printablePage(
      () => RetePrintEngine.drawRetePage(fonts, rete),
      rete.reteForm === 'modern' ? () => RetePrintEngine.drawFilmShapePage(fonts, rete) : undefined,
    ),
    // The modern rete prints on clear film.
    part: () =>
      rete.reteForm === 'modern' ? { shape: RetePrintEngine.createFilmShape(fonts, rete), isFilm: true } : {},
  }));
}

type Layer = [name: string, drawing: GraphicsContext];

/** Draw the assembled front from the mater up to the pin, without registration marks. */
export function* assembledFront(fonts: FontFaceSet, astrolabe: Astrolabe): Generator<Layer> {
  const a = astrolabe.withSettings({ showRegistrationMarks: false });
  yield ['mater', FrontPrintEngine.drawAssembledMaterPage(fonts, a)];
  if (a.hasSeparatePlate) yield ['plate', FrontPrintEngine.drawPlatePage(fonts, FrontPrintEngine.plateSides(a)[0])];
  if (a.reteForm === 'modern') yield ['film', RetePrintEngine.drawFilmShapePage(fonts, a)];
  yield ['rete', RetePrintEngine.drawRetePage(fonts, a)];
  if (a.hasRule) yield ['rule', RulePrintEngine.drawRulePage(fonts, a)];
  yield ['pin', RulePrintEngine.drawAssembledPinFrontPage(fonts, a)];
}

function* assembledBack(fonts: FontFaceSet, astrolabe: Astrolabe): Generator<Layer> {
  const a = astrolabe.withSettings({ showRegistrationMarks: false });
  yield ['mater', BackPrintEngine.drawBackPage(fonts, a)];
  yield ['alidade', RulePrintEngine.drawAlidadePage(fonts, a)];
  yield ['sights', RulePrintEngine.drawAssembledSightsPage(fonts, a)];
  yield ['pin', RulePrintEngine.drawAssembledPinBackPage(fonts, a)];
}

function assembly(layers: Iterable<Layer>, render = renderSvg): string {
  const pages = Array.from(layers, ([name, drawing]) => render(drawing, undefined, name));
  return `<div class="assembly">${pages.join('')}</div>`;
}

/** A thin layer on top of each sight keeps its outline visible from directly behind. */
const SIGHT_TOP = 0.01 * MM;

/**
 * The pin head faces the back. Split the shaft into three sections, with the slot in the middle section. Omit the
 * internal faces where the sections meet.
 */
function pinModelParts(
  { pin, head, shaft, slottedShaft, slotLength }: ReturnType<typeof RulePrintEngine.createPinParts>,
  neck: number,
  layer?: number,
): ModelPart[] {
  const slotEnd = pin.slotStart + slotLength;
  return [
    { shape: head, face: head, base: neck, layer, thickness: pin.headHeight, facesBack: true },
    { shape: shaft, base: neck, layer, thickness: pin.slotStart },
    { shape: slottedShaft, base: neck + pin.slotStart, layer, thickness: slotLength },
    { shape: shaft, face: shaft, base: neck + slotEnd, layer, thickness: pin.length - slotEnd },
  ];
}

/** In the exploded view the ring stays on the mater and the first plate lifts out. */
function plateLayer(fonts: FontFaceSet, part: Astrolabe): ModelPart[] {
  if (!part.hasSeparatePlate) return [];
  const base = part.thicknessOf('mater');
  const thickness = part.thicknessOf('plate');
  const ring = FrontPrintEngine.createRing(fonts, part);
  const [sideA, sideB] = FrontPrintEngine.plateSides(part);
  const plate = FrontPrintEngine.createPlate(fonts, sideA);
  return [
    { shape: ring, face: ring, base, thickness },
    {
      shape: plate,
      face: plate,
      backFace: sideB && FrontPrintEngine.createPlate(fonts, sideB),
      base,
      layer: 1,
      thickness,
    },
  ];
}

/** Centre each part on the pivot and measure its position from the back of the mater. */
function modelParts(fonts: FontFaceSet, astrolabe: Astrolabe): ModelPart[] {
  const part = astrolabe.withSettings({ showRegistrationMarks: false, paperSize: 'letter', fitPaper: false });
  const mater = FrontPrintEngine.createMater(fonts, part);
  const back = BackPrintEngine.createBack(fonts, part);
  const alidade = RulePrintEngine.createAlidade(fonts, part);
  const limb = part.hasSeparateLimb && {
    shape: FrontPrintEngine.createLimbShape(fonts, part),
    face: FrontPrintEngine.createLimb(fonts, part),
    base: part.reteBase,
    thickness: part.thicknessOf('rete'),
  };
  const rete = RetePrintEngine.createRete(fonts, part);
  const rule = part.hasRule && RulePrintEngine.createRule(fonts, part);
  const pinParts = RulePrintEngine.createPinParts(fonts, part);
  const { washer, wedge, wedgeHeight } = pinParts;
  const sightTops = RulePrintEngine.createAssembledSights(fonts, part);
  const isFilm = part.reteForm === 'modern';
  const onAlidade = -part.thicknessOf('alidade');
  const wedgeBase = onAlidade + pinParts.pin.slotStart;
  const sightHeight = RulePrintEngine.sightOf(part, RulePrintEngine.isCounterChanged(part)).size * part.drawingScale;
  return [
    ...pinModelParts(pinParts, onAlidade, -2),
    { shape: mater, face: mater, backFace: back, base: 0, thickness: part.thicknessOf('mater') },
    { shape: alidade, face: alidade, base: 0, layer: -1, thickness: part.thicknessOf('alidade'), facesBack: true },
    ...RulePrintEngine.createSightParts(fonts, part).map(({ page, standsAt }) => ({
      shape: page,
      face: page,
      base: onAlidade,
      layer: -1,
      thickness: part.thicknessOf('alidade'),
      facesBack: true,
      standsAt,
    })),
    {
      shape: sightTops,
      face: sightTops,
      base: onAlidade - sightHeight,
      layer: -1,
      thickness: SIGHT_TOP,
      facesBack: true,
    },
    ...plateLayer(fonts, part),
    ...(limb ? [limb] : []),
    {
      shape: isFilm ? RetePrintEngine.createFilmShape(fonts, part) : rete,
      face: rete,
      base: part.reteBase,
      layer: 2,
      thickness: part.thicknessOf('rete'),
      isFilm,
    },
    ...(rule
      ? [{ shape: rule, face: rule, base: part.frontDepth, layer: 3, thickness: part.thicknessOf('rule') }]
      : []),
    {
      shape: washer,
      face: washer,
      base: wedgeBase - part.thicknessOf('washer'),
      layer: 4,
      thickness: part.thicknessOf('washer'),
    },
    { shape: wedge, face: wedge, base: wedgeBase, layer: 5, thickness: wedgeHeight },
  ];
}

export function createTabs(fonts: FontFaceSet, astrolabe: Astrolabe): Tab[] {
  const mater: Page = {
    file: 'AstrolabeMater.svg',
    material: 'mater',
    ...printablePage(() => FrontPrintEngine.drawMaterPage(fonts, astrolabe)),
    part: () => ({ backFace: BackPrintEngine.createBack(fonts, astrolabe) }),
  };
  return [
    {
      name: 'tab-astrolabe',
      button: 'tab-astrolabe-button',
      icon: astrolabeIcon,
      controls: ASTROLABE_CONTROLS,
      pages: [
        {
          file: 'AstrolabeAssembledFront.svg',
          get depth() {
            return astrolabe.frontDepth;
          },
          createPage: (render) => assembly(assembledFront(fonts, astrolabe), render),
          included: () => !astrolabe.showIn3D,
        },
        {
          file: 'AstrolabeAssembledBack.svg',
          isBack: true,
          depth: 0,
          createPage: (render) => assembly(assembledBack(fonts, astrolabe), render),
          included: () => !astrolabe.showIn3D,
        },
        {
          file: 'AstrolabeModel',
          createModel: () => modelParts(fonts, astrolabe),
          included: () => astrolabe.showIn3D,
        },
      ],
    },
    {
      name: 'tab-front',
      button: 'tab-front-button',
      icon: frontIcon,
      controls: FRONT_CONTROLS,
      pages: [
        mater,
        {
          file: 'AstrolabeRing.svg',
          material: 'plate',
          included: () => astrolabe.hasSeparatePlate,
          ...printablePage(() => FrontPrintEngine.drawRingPage(fonts, astrolabe)),
        },
        {
          file: 'AstrolabeLimb.svg',
          material: 'rete',
          included: () => astrolabe.hasSeparateLimb,
          ...printablePage(() => FrontPrintEngine.drawLimbPage(fonts, astrolabe)),
          part: () => ({ shape: FrontPrintEngine.createLimbShape(fonts, astrolabe) }),
        },
      ],
    },
    {
      name: 'tab-back',
      button: 'tab-back-button',
      icon: backIcon,
      controls: BACK_CONTROLS,
      pages: [
        {
          file: 'AstrolabeBack.svg',
          material: 'mater',
          ...printablePage(() => BackPrintEngine.drawBackPage(fonts, astrolabe)),
          // Turn the back plate over to show the womb.
          part: () => ({ backFace: FrontPrintEngine.createMater(fonts, astrolabe) }),
          backOf: mater.file,
        },
      ],
    },
    {
      name: 'tab-plates',
      button: 'tab-plates-button',
      icon: plateIcon,
      controls: PLATES_CONTROLS,
      get pages(): Page[] {
        if (!astrolabe.hasSeparatePlate) return [mater];
        return [
          ...platePages(fonts, astrolabe),
          {
            file: 'AstrolabeHorizonPlate.svg',
            material: 'plate',
            ...printablePage(() => FrontPrintEngine.drawPlatePage(fonts, astrolabe, true)),
            included: () => astrolabe.showHorizonPlate,
          },
        ];
      },
    },
    {
      name: 'tab-rete',
      button: 'tab-rete-button',
      icon: reteIcon,
      controls: RETE_CONTROLS,
      get pages() {
        return retePages(fonts, astrolabe);
      },
    },
    {
      name: 'tab-rulers',
      button: 'tab-rulers-button',
      icon: rulersIcon,
      controls: RULERS_CONTROLS,
      pages: [
        {
          file: 'AstrolabeRules.svg',
          material: 'alidade',
          ...printablePage(() => RulePrintEngine.drawCombinedSheetPage(fonts, astrolabe)),
          // Lay the pin on its side with the head aligned to the start of the drawing.
          parts: () => {
            const pinParts = RulePrintEngine.createPinParts(fonts, astrolabe, true);
            const { pin } = pinParts;
            const flat = RulePrintEngine.rulerSheetParts(fonts, astrolabe).map(({ page, thickness }) => ({
              shape: page,
              face: page,
              base: 0,
              thickness,
            }));
            const side = pinModelParts(pinParts, pin.headHeight).map((part) => ({
              ...part,
              liesAt: part.base,
              base: pin.headWidth / 2,
              offset: pinParts.rowStart,
            }));
            return [...flat, ...side];
          },
        },
      ],
    },
    {
      name: 'tab-variations',
      button: 'tab-variations-button',
      icon: variationsIcon,
      controls: VARIATIONS_CONTROLS,
      pages: [
        {
          file: 'UniversalPlate.svg',
          material: 'plate',
          ...printablePage(() => UniversalPrintEngine.drawPlatePage(fonts, astrolabe)),
          included: () => astrolabe.printUniversalAstrolabe,
        },
        {
          file: 'UniversalPlateRete.svg',
          material: 'rete',
          ...printablePage(() => UniversalPrintEngine.drawRetePage(fonts, astrolabe)),
          included: () => astrolabe.printUniversalAstrolabe,
        },
        {
          file: 'UniversalPlateRegula.svg',
          material: 'rule',
          ...printablePage(() => UniversalPrintEngine.drawRegulaPage(fonts, astrolabe)),
          included: () => astrolabe.printUniversalAstrolabe,
        },
      ],
    },
    {
      name: 'tab-quadrants',
      button: 'tab-quadrants-button',
      icon: quadrantsIcon,
      controls: QUADRANT_CONTROLS,
      pages: [
        {
          file: 'BasicHoraryQuadrant.svg',
          ...printablePage(() => BasicHoraryQuadrant.drawQuadrantPage(fonts, astrolabe)),
          included: () => astrolabe.printBasicHoraryQuadrant,
        },
        {
          file: 'AdvancedHoraryQuadrant.svg',
          ...printablePage(() => AdvancedHoraryQuadrant.drawQuadrantPage(fonts, astrolabe)),
          included: () => astrolabe.printAdvancedHoraryQuadrant && withinLimits(astrolabe),
        },
        {
          file: 'SineQuadrant.svg',
          ...printablePage(() => SineQuadrant.drawQuadrantPage(fonts, astrolabe, false)),
          included: () => astrolabe.printSineQuadrant,
        },
        {
          file: 'ColorSineQuadrant.svg',
          ...printablePage(() => SineQuadrant.drawQuadrantPage(fonts, astrolabe, true)),
          included: () => astrolabe.printColorSineQuadrant,
        },
        {
          file: 'VernierSineQuadrant.svg',
          ...printablePage(() => SineQuadrant.drawVernierQuadrantPage(fonts, astrolabe)),
          included: () => astrolabe.printAdvancedSineQuadrant,
        },
        {
          file: 'EqualHoursQuadrantBack.svg',
          ...printablePage(() => EqualHours.drawQuadrantBackPage(fonts, astrolabe, false, false)),
          included: () => astrolabe.printEqualHoursHoraryQuadrant && withinLimits(astrolabe),
        },
        {
          file: 'EqualHoursQuadrantFront.svg',
          ...printablePage(() => EqualHours.drawQuadrantFrontPage(fonts, astrolabe, true, false)),
          included: () => astrolabe.printEqualHoursHoraryQuadrant && withinLimits(astrolabe),
        },
      ],
    },
  ];
}

/** Tabs included in "all pages", in export order. */
const ALL: MessageId[] = [
  'tab-front',
  'tab-back',
  'tab-plates',
  'tab-rete',
  'tab-rulers',
  'tab-variations',
  'tab-quadrants',
];

export function includedPages(tabs: Tab[]): Page[] {
  return tabs.flatMap((tab) => tab.pages.filter((page) => !page.included || page.included()));
}

export function allPages(tabs: Tab[]): Page[] {
  // Front and Plates share the mater page when the plate is engraved on it.
  const pages = includedPages(ALL.map((name) => tabs.find((tab) => tab.name === name)!));
  return [...new Set(pages)];
}

/**
 * Place the parts at their page offsets in the preview. Use the sheet thickness for depth. If the next page shows the
 * reverse, apply it to the back of the same part.
 */
export function pageParts(pages: Page[], offsets: number[], astrolabe: Astrolabe): ModelPart[] {
  return pages.flatMap((page, i) => {
    if (!('createPage' in page) || (page.backOf && page.backOf === pages[i - 1]?.file)) return [];
    if (page.parts) return page.parts().map((part) => ({ ...part, offset: offsets[i] + (part.offset ?? 0) }));
    const next = pages[i + 1];
    const otherSide = next?.backOf === page.file && 'createPage' in next ? { backFace: next.createPage() } : {};
    const part = page.part?.() ?? {};
    const face = part.face ?? page.createPage();
    return [
      {
        shape: face,
        thickness: astrolabe.thicknessOf(page.material),
        ...otherSide,
        ...part,
        face,
        base: 0,
        offset: offsets[i],
      },
    ];
  });
}
