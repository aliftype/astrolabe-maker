import { Astrolabe } from '../astrolabe.ts';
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
import { MM } from '../graphics/graphics-context.ts';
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

/** Only printable pages can be saved or printed. The 3D model is for preview. */
export type Page = {
  file: string;
  included?: () => boolean;
  /** Show the back face from behind in 3D. */
  isBack?: boolean;
  /** Position along the model's axis for an assembled face. */
  depth?: number;
} & ({ createPage: () => string } | { createModel: () => ModelPart[] });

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

/**
 * Returns the pages of the plates: the plate for the location, or a page for each side of the plates of a range, named
 * by the plate's number and the side, a or b.
 */
function platePages(fonts: FontFaceSet, astrolabe: Astrolabe): Page[] {
  return FrontPrintEngine.plateSides(astrolabe).map((side, i) => ({
    file:
      astrolabe.plateMode === 'one' ? 'AstrolabePlate.svg' : `AstrolabePlate${Math.floor(i / 2) + 1}${'ab'[i % 2]}.svg`,
    createPage: () => FrontPrintEngine.createPlate(fonts, side),
  }));
}

/** Returns a copy of an astrolabe with some of its settings changed. */
function withSettings(astrolabe: Astrolabe, settings: Partial<Astrolabe>): Astrolabe {
  return Object.assign(Object.create(Astrolabe.prototype), astrolabe, settings);
}

/**
 * Returns a face of the assembled astrolabe: its parts from the bottom up, each drawn as a page with no registration
 * marks, which the style sheet lays on one another.
 */
function assembly(astrolabe: Astrolabe, parts: ((part: Astrolabe) => string)[]): string {
  const unmarked = withSettings(astrolabe, { showRegistrationMarks: false });
  return `<div class="assembly">${parts.map((draw) => draw(unmarked)).join('')}</div>`;
}

/** Distance between layers along the pivot axis in the exploded view. */
const LAYER_GAP = 20 * MM;
/** A thin layer on top of each sight keeps its outline visible from directly behind. */
const SIGHT_TOP = 0.01 * MM;

/**
 * Centre the parts on the pivot. Fit the sights into the alidade, place the washer and wedge above the rule and keep
 * the mater together in the exploded view.
 */
function modelParts(fonts: FontFaceSet, astrolabe: Astrolabe): ModelPart[] {
  const part = withSettings(astrolabe, { showRegistrationMarks: false, paperSize: 'letter' });
  const mater = FrontPrintEngine.createMater(fonts, part);
  const back = BackPrintEngine.createBack(fonts, part);
  const alidade = RulePrintEngine.createAlidade(fonts, part);
  const ring = FrontPrintEngine.createRing(fonts, part);
  const limb = FrontPrintEngine.createLimb(fonts, part);
  const plate = FrontPrintEngine.createPlate(fonts, FrontPrintEngine.plateSides(part)[0]);
  const rete = RetePrintEngine.createRete(fonts, part);
  const rule = RulePrintEngine.createRule(fonts, part);
  const { pin, head, shaft, slottedShaft, slotLength, washer, wedge, wedgeHeight } = RulePrintEngine.createPinParts(
    fonts,
    withSettings(part, { plateMode: 'one', showHorizonPlate: false }),
  );
  const sightTops = RulePrintEngine.createAssembledSights(fonts, part);
  const isFilm = part.reteType === 'modern';
  /** Returns how far the parts of a layer are moved along the axis, the mater's layer being 0. */
  const layer = (index: number) => (part.showExploded ? index * LAYER_GAP : 0);
  const pinBase = layer(-2) - RulePrintEngine.ALIDADE_THICKNESS;
  const slotEnd = pin.slotStart + slotLength;
  const sightBase = layer(-1) - RulePrintEngine.ALIDADE_THICKNESS;
  const sightHeight = RulePrintEngine.sightOf(part, part.counterChanged).size;
  return [
    { shape: head, face: head, base: pinBase, thickness: pin.headHeight, facesBack: true },
    { shape: shaft, base: pinBase, thickness: pin.slotStart },
    { shape: slottedShaft, base: pinBase + pin.slotStart, thickness: slotLength },
    { shape: shaft, face: shaft, base: pinBase + slotEnd, thickness: pin.length - slotEnd },
    { shape: mater, face: mater, backFace: back, base: 0, thickness: 1.5 * MM },
    { shape: alidade, face: alidade, base: layer(-1), thickness: RulePrintEngine.ALIDADE_THICKNESS, facesBack: true },
    ...RulePrintEngine.createSightParts(fonts, part).map(({ page, standsAt }) => ({
      shape: page,
      face: page,
      base: sightBase,
      thickness: RulePrintEngine.PLATE_THICKNESS,
      facesBack: true,
      standsAt,
    })),
    { shape: sightTops, face: sightTops, base: sightBase - sightHeight, thickness: SIGHT_TOP, facesBack: true },
    { shape: ring, face: ring, base: 1.5 * MM, thickness: 1.5 * MM },
    { shape: FrontPrintEngine.createLimbShape(fonts, part), face: limb, base: 3 * MM, thickness: 1.5 * MM },
    { shape: plate, face: plate, base: 1.5 * MM + layer(1), thickness: 1.5 * MM },
    {
      shape: isFilm ? RetePrintEngine.createFilmShape(fonts, part) : rete,
      face: rete,
      base: 3 * MM + layer(2),
      thickness: 1.5 * MM,
      isFilm,
    },
    { shape: rule, face: rule, base: 4.5 * MM + layer(3), thickness: 2 * MM },
    { shape: washer, face: washer, base: 6.5 * MM + layer(4), thickness: RulePrintEngine.PLATE_THICKNESS },
    { shape: wedge, face: wedge, base: 8 * MM + layer(5), thickness: wedgeHeight },
  ];
}

export function createTabs(fonts: FontFaceSet, astrolabe: Astrolabe): Tab[] {
  return [
    {
      name: 'tab-astrolabe',
      button: 'tab-astrolabe-button',
      icon: astrolabeIcon,
      controls: ASTROLABE_CONTROLS,
      pages: [
        {
          file: 'AstrolabeAssembledFront.svg',
          depth: 4.5 * MM,
          createPage: () =>
            assembly(astrolabe, [
              (part) => FrontPrintEngine.createAssembledMater(fonts, part),
              (part) => FrontPrintEngine.createPlate(fonts, FrontPrintEngine.plateSides(part)[0]),
              (part) => RetePrintEngine.createRete(fonts, part),
              (part) => RulePrintEngine.createRule(fonts, part),
              (part) => RulePrintEngine.createAssembledPinFront(fonts, part),
            ]),
          included: () => !astrolabe.showIn3D,
        },
        {
          file: 'AstrolabeAssembledBack.svg',
          isBack: true,
          depth: 0,
          createPage: () =>
            assembly(astrolabe, [
              (part) => BackPrintEngine.createBack(fonts, part),
              (part) => RulePrintEngine.createAlidade(fonts, part),
              (part) => RulePrintEngine.createAssembledSights(fonts, part),
              (part) => RulePrintEngine.createAssembledPinBack(fonts, part),
            ]),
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
        { file: 'AstrolabeMater.svg', createPage: () => FrontPrintEngine.createMater(fonts, astrolabe) },
        { file: 'AstrolabeRing.svg', createPage: () => FrontPrintEngine.createRing(fonts, astrolabe) },
        { file: 'AstrolabeLimb.svg', createPage: () => FrontPrintEngine.createLimb(fonts, astrolabe) },
      ],
    },
    {
      name: 'tab-back',
      button: 'tab-back-button',
      icon: backIcon,
      controls: BACK_CONTROLS,
      pages: [{ file: 'AstrolabeBack.svg', createPage: () => BackPrintEngine.createBack(fonts, astrolabe) }],
    },
    {
      name: 'tab-plates',
      button: 'tab-plates-button',
      icon: plateIcon,
      controls: PLATES_CONTROLS,
      get pages() {
        return [
          ...platePages(fonts, astrolabe),
          {
            file: 'AstrolabeHorizonPlate.svg',
            createPage: () => FrontPrintEngine.createPlate(fonts, astrolabe, true),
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
      pages: [{ file: 'AstrolabeRete.svg', createPage: () => RetePrintEngine.createRete(fonts, astrolabe) }],
    },
    {
      name: 'tab-rulers',
      button: 'tab-rulers-button',
      icon: rulersIcon,
      controls: RULERS_CONTROLS,
      pages: [
        {
          file: 'AstrolabeRules.svg',
          createPage: () => RulePrintEngine.createCombinedSheet(fonts, astrolabe),
          included: () => !astrolabe.hasRulerSheetsOfTen,
        },
        {
          file: 'AstrolabeRulesSheet.svg',
          createPage: () => RulePrintEngine.buildRulesSheet(fonts, astrolabe),
          included: () => astrolabe.hasRulerSheetsOfTen,
        },
        {
          file: 'AstrolabeAlidadeSheet.svg',
          createPage: () => RulePrintEngine.buildAlidadeSheet(fonts, astrolabe, astrolabe.counterChanged),
          included: () => astrolabe.hasRulerSheetsOfTen,
        },
        {
          file: 'AstrolabeSightsSheet.svg',
          createPage: () => RulePrintEngine.buildSightsSheet(fonts, astrolabe, astrolabe.counterChanged),
          included: () => astrolabe.hasRulerSheetsOfTen,
        },
        {
          file: 'AstrolabePinsSheet.svg',
          createPage: () => RulePrintEngine.buildPinsSheet(fonts, astrolabe),
          included: () => astrolabe.hasRulerSheetsOfTen,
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
          createPage: () => UniversalPrintEngine.createPlate(fonts, astrolabe),
          included: () => astrolabe.printUniversalAstrolabe,
        },
        {
          file: 'UniversalPlateRete.svg',
          createPage: () => UniversalPrintEngine.createRete(fonts, astrolabe),
          included: () => astrolabe.printUniversalAstrolabe,
        },
        {
          file: 'UniversalPlateRegula.svg',
          createPage: () => UniversalPrintEngine.createRegula(fonts, astrolabe),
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
          createPage: () => BasicHoraryQuadrant.printQuadrant(fonts, astrolabe),
          included: () => astrolabe.printBasicHoraryQuadrant,
        },
        {
          file: 'AdvancedHoraryQuadrant.svg',
          createPage: () => AdvancedHoraryQuadrant.printQuadrant(fonts, astrolabe),
          included: () => astrolabe.printAdvancedHoraryQuadrant && withinLimits(astrolabe),
        },
        {
          file: 'SineQuadrant.svg',
          createPage: () => SineQuadrant.printQuadrant(fonts, astrolabe, false),
          included: () => astrolabe.printSineQuadrant,
        },
        {
          file: 'ColorSineQuadrant.svg',
          createPage: () => SineQuadrant.printQuadrant(fonts, astrolabe, true),
          included: () => astrolabe.printColorSineQuadrant,
        },
        {
          file: 'VernierSineQuadrant.svg',
          createPage: () => SineQuadrant.printVernierQuadrant(fonts, astrolabe),
          included: () => astrolabe.printAdvancedSineQuadrant,
        },
        {
          file: 'EqualHoursQuadrantBack.svg',
          createPage: () => EqualHours.createQuadrantBack(fonts, astrolabe, false, false),
          included: () => astrolabe.printEqualHoursHoraryQuadrant && withinLimits(astrolabe),
        },
        {
          file: 'EqualHoursQuadrantFront.svg',
          createPage: () => EqualHours.createQuadrantFront(fonts, astrolabe, true, false),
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
  return includedPages(ALL.map((name) => tabs.find((tab) => tab.name === name)!));
}
