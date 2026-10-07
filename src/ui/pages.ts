import type { Astrolabe } from '../astrolabe.ts';
import * as BackPrintEngine from '../pages/back-print-engine.ts';
import * as FrontPrintEngine from '../pages/front-print-engine.ts';
import * as RetePrintEngine from '../pages/rete-print-engine.ts';
import * as RulePrintEngine from '../pages/rule-print-engine.ts';
import * as AdvancedHoraryQuadrant from '../pages/advanced-horary-quadrant.ts';
import * as BasicHoraryQuadrant from '../pages/basic-horary-quadrant.ts';
import * as EqualHours from '../pages/equal-hours.ts';
import * as SineQuadrant from '../pages/sine-quadrant.ts';
import * as VernierSineQuadrant from '../pages/vernier-sine-quadrant.ts';
import * as UniversalPrintEngine from '../pages/universal-print-engine.ts';
import type { Font } from '../graphics/font.ts';
import {
  BACK_CONTROLS,
  type Control,
  EXTRAS_CONTROLS,
  FRONT_CONTROLS,
  QUADRANT_CONTROLS,
  RETE_CONTROLS,
  VARIATIONS_CONTROLS,
  withinLimits,
} from './controls.ts';
import frontIcon from '../../assets/icons/front.svg?raw';
import backIcon from '../../assets/icons/back.svg?raw';
import reteIcon from '../../assets/icons/rete.svg?raw';
import variationsIcon from '../../assets/icons/universal.svg?raw';
import quadrantsIcon from '../../assets/icons/quadrant.svg?raw';
import extrasIcon from '../../assets/icons/rule.svg?raw';

export interface Page {
  file: string;
  createPage: () => string;
  included?: () => boolean;
}

export interface Tab {
  name: string;
  title: string;
  /** The SVG markup of the tab's icon. */
  icon: string;
  controls: Control[];
  pages: Page[];
}

export function createTabs(font: Font, astrolabe: Astrolabe): Tab[] {
  return [
    {
      name: 'Front',
      title: 'Front options',
      icon: frontIcon,
      controls: FRONT_CONTROLS,
      pages: [{ file: 'AstrolabeFront.svg', createPage: () => FrontPrintEngine.createFront(font, astrolabe) }],
    },
    {
      name: 'Back',
      title: 'Back options',
      icon: backIcon,
      controls: BACK_CONTROLS,
      pages: [{ file: 'AstrolabeBack.svg', createPage: () => BackPrintEngine.createBack(font, astrolabe) }],
    },
    {
      name: 'Rete and Rules',
      title: 'Rete and Rules options',
      icon: reteIcon,
      controls: RETE_CONTROLS,
      pages: [
        { file: 'AstrolabeRete.svg', createPage: () => RetePrintEngine.createRete(font, astrolabe) },
        { file: 'AstrolabeRules.svg', createPage: () => RulePrintEngine.createCombinedSheet(font, astrolabe, true) },
      ],
    },
    {
      name: 'Astrolabe Variations',
      title: 'Astrolabe Variations',
      icon: variationsIcon,
      controls: VARIATIONS_CONTROLS,
      pages: [
        {
          file: 'UniversalPlate.svg',
          createPage: () => UniversalPrintEngine.createPlate(font, astrolabe),
          included: () => astrolabe.printUniversalAstrolabe,
        },
        {
          file: 'UniversalPlateRete.svg',
          createPage: () => UniversalPrintEngine.createRete(font, astrolabe),
          included: () => astrolabe.printUniversalAstrolabe,
        },
        {
          file: 'UniversalPlateRegula.svg',
          createPage: () => UniversalPrintEngine.createRegula(font, astrolabe),
          included: () => astrolabe.printUniversalAstrolabe,
        },
      ],
    },
    {
      name: 'Quadrants',
      title: 'Quadrants options',
      icon: quadrantsIcon,
      controls: QUADRANT_CONTROLS,
      pages: [
        {
          file: 'BasicHoraryQuadrant.svg',
          createPage: () => BasicHoraryQuadrant.printQuadrant(font),
          included: () => astrolabe.printBasicHoraryQuadrant,
        },
        {
          file: 'AdvancedHoraryQuadrant.svg',
          createPage: () => AdvancedHoraryQuadrant.printQuadrant(font, astrolabe),
          included: () => astrolabe.printAdvancedHoraryQuadrant && withinLimits(astrolabe),
        },
        {
          file: 'SineQuadrant.svg',
          createPage: () => SineQuadrant.printQuadrant(font, false, astrolabe.epochYear),
          included: () => astrolabe.printSineQuadrant,
        },
        {
          file: 'ColorSineQuadrant.svg',
          createPage: () => SineQuadrant.printQuadrant(font, true, astrolabe.epochYear),
          included: () => astrolabe.printColorSineQuadrant,
        },
        {
          file: 'VernierSineQuadrant.svg',
          createPage: () => VernierSineQuadrant.printQuadrant(font, astrolabe.epochYear),
          included: () => astrolabe.printAdvancedSineQuadrant,
        },
        {
          file: 'EqualHoursQuadrantBack.svg',
          createPage: () => EqualHours.createQuadrantBack(font, astrolabe, false, false),
          included: () => astrolabe.printEqualHoursHoraryQuadrant && withinLimits(astrolabe),
        },
        {
          file: 'EqualHoursQuadrantFront.svg',
          createPage: () => EqualHours.createQuadrantFront(font, astrolabe, true, false),
          included: () => astrolabe.printEqualHoursHoraryQuadrant && withinLimits(astrolabe),
        },
      ],
    },
    {
      name: 'Extras',
      title: 'Extras to add',
      icon: extrasIcon,
      controls: EXTRAS_CONTROLS,
      pages: [
        {
          file: 'AstrolabeRulesSheet.svg',
          createPage: () => RulePrintEngine.buildRulesSheet(font, astrolabe),
          included: () => astrolabe.printRuleSheet,
        },
        {
          file: 'AstrolabeAlidadeSheet.svg',
          createPage: () => RulePrintEngine.buildAlidadeSheet(font, astrolabe, astrolabe.counterChanged),
          included: () => astrolabe.printAlidadeSheet,
        },
      ],
    },
  ];
}

/** Tabs included in "all pages", in export order. */
const ALL = ['Front', 'Back', 'Rete and Rules', 'Astrolabe Variations', 'Extras', 'Quadrants'];

export function includedPages(tabs: Tab[]): Page[] {
  return tabs.flatMap((tab) => tab.pages.filter((page) => !page.included || page.included()));
}

export function allPages(tabs: Tab[]): Page[] {
  return includedPages(ALL.map((name) => tabs.find((tab) => tab.name === name)!));
}
