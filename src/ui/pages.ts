import type { Astrolabe } from '../astrolabe.ts';
import * as BackPrintEngine from '../pages/back-print-engine.ts';
import * as FrontPrintEngine from '../pages/front-print-engine.ts';
import * as RetePrintEngine from '../pages/rete-print-engine.ts';
import * as RulePrintEngine from '../pages/rule-print-engine.ts';
import * as AdvancedHoraryQuadrant from '../pages/advanced-horary-quadrant.ts';
import * as BasicHoraryQuadrant from '../pages/basic-horary-quadrant.ts';
import * as EqualHours from '../pages/equal-hours.ts';
import * as SineQuadrant from '../pages/sine-quadrant.ts';
import * as UniversalPrintEngine from '../pages/universal-print-engine.ts';
import type { FontSet } from '../graphics/font.ts';
import {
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
import frontIcon from '../../assets/icons/front.svg?raw';
import backIcon from '../../assets/icons/back.svg?raw';
import plateIcon from '../../assets/icons/plate.svg?raw';
import reteIcon from '../../assets/icons/rete.svg?raw';
import rulersIcon from '../../assets/icons/rule.svg?raw';
import variationsIcon from '../../assets/icons/universal.svg?raw';
import quadrantsIcon from '../../assets/icons/quadrant.svg?raw';

export interface Page {
  file: string;
  createPage: () => string;
  included?: () => boolean;
}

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
function platePages(fonts: FontSet, astrolabe: Astrolabe): Page[] {
  return FrontPrintEngine.plateSides(astrolabe).map((side, i) => ({
    file:
      astrolabe.plateMode === 'one' ? 'AstrolabePlate.svg' : `AstrolabePlate${Math.floor(i / 2) + 1}${'ab'[i % 2]}.svg`,
    createPage: () => FrontPrintEngine.createPlate(fonts, side),
  }));
}

export function createTabs(fonts: FontSet, astrolabe: Astrolabe): Tab[] {
  return [
    {
      name: 'tab-front',
      button: 'tab-front-button',
      icon: frontIcon,
      controls: FRONT_CONTROLS,
      pages: [
        { file: 'AstrolabeMater.svg', createPage: () => FrontPrintEngine.createMater(fonts, astrolabe) },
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
          createPage: () => RulePrintEngine.createCombinedSheet(fonts, astrolabe, true),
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
