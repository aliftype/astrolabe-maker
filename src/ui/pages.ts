import type { Astrolabe } from '../Astrolabe.ts';
import { BackPrintEngine } from '../generator/printengines/svg/BackPrintEngine.ts';
import { FrontPrintEngine } from '../generator/printengines/svg/FrontPrintEngine.ts';
import { RetePrintEngine } from '../generator/printengines/svg/RetePrintEngine.ts';
import { RulePrintEngine } from '../generator/printengines/svg/RulePrintEngine.ts';
import { AdvancedHoraryQuadrant } from '../generator/printengines/svg/extras/horary/AdvancedHoraryQuadrant.ts';
import { BasicHoraryQuadrant } from '../generator/printengines/svg/extras/horary/BasicHoraryQuadrant.ts';
import { EqualHours } from '../generator/printengines/svg/extras/horary/EqualHours.ts';
import { SineQuadrant } from '../generator/printengines/svg/extras/sine/SineQuadrant.ts';
import { VernierSineQuadrant } from '../generator/printengines/svg/extras/sine/VernierSineQuadrant.ts';
import { UniversalPrintEngine } from '../generator/printengines/svg/extras/universal/UniversalPrintEngine.ts';
import type { Font } from '../generator/printengines/svg/util/Font.ts';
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

export interface Page {
  file: string;
  createPage: () => string;
  included?: () => boolean;
}

export interface Tab {
  name: string;
  title: string;
  controls: Control[];
  pages: Page[];
}

/** The tabs and pages of the Java generator, drawing the given astrolabe. */
export function createTabs(font: Font, astrolabe: Astrolabe): Tab[] {
  const frontEngine = new FrontPrintEngine(font);
  const backEngine = new BackPrintEngine(font);
  const reteEngine = new RetePrintEngine(font);
  const ruleEngine = new RulePrintEngine(font);
  const universalEngine = new UniversalPrintEngine(font);
  const basicHoraryQuadrant = new BasicHoraryQuadrant(font);
  const advancedHoraryQuadrant = new AdvancedHoraryQuadrant(font);
  const sineQuadrant = new SineQuadrant(font);
  const vernierSineQuadrant = new VernierSineQuadrant(font);

  return [
    {
      name: 'Front',
      title: 'Front options',
      controls: FRONT_CONTROLS,
      pages: [{ file: 'AstrolabeFront.svg', createPage: () => frontEngine.createFront(astrolabe) }],
    },
    {
      name: 'Back',
      title: 'Back options',
      controls: BACK_CONTROLS,
      pages: [{ file: 'AstrolabeBack.svg', createPage: () => backEngine.createBack(astrolabe) }],
    },
    {
      name: 'Rete and Rules',
      title: 'Rete and Rules options',
      controls: RETE_CONTROLS,
      pages: [
        { file: 'AstrolabeRete.svg', createPage: () => reteEngine.createRete(astrolabe) },
        { file: 'AstrolabeRules.svg', createPage: () => ruleEngine.createCombinedSheet(astrolabe, true) },
      ],
    },
    {
      name: 'Astrolabe Variations',
      title: 'Astrolabe Variations',
      controls: VARIATIONS_CONTROLS,
      pages: [
        {
          file: 'UniversalPlate.svg',
          createPage: () => universalEngine.createPlate(astrolabe),
          included: () => astrolabe.printUniversalAstrolabe,
        },
        {
          file: 'UniversalPlateRete.svg',
          createPage: () => universalEngine.createRete(astrolabe),
          included: () => astrolabe.printUniversalAstrolabe,
        },
        {
          file: 'UniversalPlateRegula.svg',
          createPage: () => universalEngine.createRegula(astrolabe),
          included: () => astrolabe.printUniversalAstrolabe,
        },
      ],
    },
    {
      name: 'Quadrants',
      title: 'Quadrants options',
      controls: QUADRANT_CONTROLS,
      pages: [
        {
          file: 'BasicHoraryQuadrant.svg',
          createPage: () => basicHoraryQuadrant.printQuadrant(),
          included: () => astrolabe.printBasicHoraryQuadrant,
        },
        {
          file: 'AdvancedHoraryQuadrant.svg',
          createPage: () => advancedHoraryQuadrant.printQuadrant(astrolabe),
          included: () => astrolabe.printAdvancedHoraryQuadrant && withinLimits(astrolabe),
        },
        {
          file: 'SineQuadrant.svg',
          createPage: () => sineQuadrant.printQuadrant(false, astrolabe.epochYear),
          included: () => astrolabe.printSineQuadrant,
        },
        {
          file: 'ColorSineQuadrant.svg',
          createPage: () => sineQuadrant.printQuadrant(true, astrolabe.epochYear),
          included: () => astrolabe.printColorSineQuadrant,
        },
        {
          file: 'VernierSineQuadrant.svg',
          createPage: () => vernierSineQuadrant.printQuadrant(astrolabe.epochYear),
          included: () => astrolabe.printAdvancedSineQuadrant,
        },
        {
          file: 'EqualHoursQuadrantBack.svg',
          createPage: () => new EqualHours(font, astrolabe, false, false).createQuadrantBack(),
          included: () => astrolabe.printEqualHoursHoraryQuadrant && withinLimits(astrolabe),
        },
        {
          file: 'EqualHoursQuadrantFront.svg',
          createPage: () => new EqualHours(font, astrolabe, true, false).createQuadrantFront(),
          included: () => astrolabe.printEqualHoursHoraryQuadrant && withinLimits(astrolabe),
        },
      ],
    },
    {
      name: 'Extras',
      title: 'Extras to add',
      controls: EXTRAS_CONTROLS,
      pages: [
        {
          file: 'AstrolabeRulesSheet.svg',
          createPage: () => ruleEngine.buildRulesSheet(astrolabe, astrolabe.counterChanged),
          included: () => astrolabe.printRuleSheet,
        },
        {
          file: 'AstrolabeAlidadeSheet.svg',
          createPage: () => ruleEngine.buildAlidadeSheet(astrolabe, astrolabe.counterChanged),
          included: () => astrolabe.printAlidadeSheet,
        },
      ],
    },
  ];
}

// Tabs included in "all pages", in the Java generator's export order.
const ALL = ['Front', 'Back', 'Rete and Rules', 'Astrolabe Variations', 'Extras', 'Quadrants'];

export function includedPages(tabs: Tab[]): Page[] {
  return tabs.flatMap((tab) => tab.pages.filter((page) => !page.included || page.included()));
}

export function allPages(tabs: Tab[]): Page[] {
  return includedPages(ALL.map((name) => tabs.find((tab) => tab.name === name)!));
}
