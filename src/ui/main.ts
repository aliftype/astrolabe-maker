import { Astrolabe } from '../Astrolabe.ts';
import { Location } from '../Location.ts';
import { Config } from '../generator/config/Config.ts';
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
import { Font } from '../generator/printengines/svg/util/Font.ts';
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
import { applyAstrolabeExample } from './presets.ts';

const LOCATION_ERROR =
  'Location must be in the format: ddmmssh dddmmssh, for example, ' +
  '45 degrees 30 minutes, 25 seconds North, 120 degrees, 40 minutes, 13 seconds West would be: 453025N 1204013W';

const font = new Font(await (await fetch('assets/fonts/urw-base35/NimbusRoman-Regular.otf')).arrayBuffer());
const config = new Config(new DOMParser().parseFromString(await (await fetch('assets/astrolabe_config.xml')).text(), 'application/xml'));
const astrolabe = new Astrolabe();
// The Java generator starts from the default location and the first predefined astrolabe
astrolabe.location.locationName = config.defaultLocationName;
astrolabe.location.setLocation(config.defaultLocation);
applyAstrolabeExample(astrolabe, config.astrolabeExamples[0]);
const frontEngine = new FrontPrintEngine(font);
const backEngine = new BackPrintEngine(font);
const reteEngine = new RetePrintEngine(font);
const ruleEngine = new RulePrintEngine(font);
const universalEngine = new UniversalPrintEngine(font);
const basicHoraryQuadrant = new BasicHoraryQuadrant(font);
const advancedHoraryQuadrant = new AdvancedHoraryQuadrant(font);
const sineQuadrant = new SineQuadrant(font);
const vernierSineQuadrant = new VernierSineQuadrant(font);

interface Page {
  file: string;
  createPage: () => string;
  included?: () => boolean;
}

interface Tab {
  name: string;
  controls: Control[];
  pages: Page[];
}

// The tabs and pages of the Java generator
const TABS: Tab[] = [
  {
    name: 'Front',
    controls: FRONT_CONTROLS,
    pages: [{ file: 'AstrolabeFront.svg', createPage: () => frontEngine.createFront(astrolabe) }],
  },
  {
    name: 'Back',
    controls: BACK_CONTROLS,
    pages: [{ file: 'AstrolabeBack.svg', createPage: () => backEngine.createBack(astrolabe) }],
  },
  {
    name: 'Rete and Rules',
    controls: RETE_CONTROLS,
    pages: [
      { file: 'AstrolabeRete.svg', createPage: () => reteEngine.createRete(astrolabe) },
      { file: 'AstrolabeRules.svg', createPage: () => ruleEngine.createCombinedSheet(astrolabe, true) },
    ],
  },
  {
    name: 'Astrolabe Variations',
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

const tabs = document.querySelector<HTMLElement>('#tabs')!;
const preview = document.querySelector<HTMLDivElement>('#preview')!;
const options = document.querySelector<HTMLFormElement>('#options')!;
const userName = document.querySelector<HTMLInputElement>('#userName')!;
const locationName = document.querySelector<HTMLInputElement>('#locationName')!;
const location = document.querySelector<HTMLInputElement>('#location')!;
const locationError = document.querySelector<HTMLParagraphElement>('#locationError')!;
const presets = document.querySelector<HTMLDivElement>('#presets')!;

let activeTab = TABS[0];

function download(file: string, svg: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  link.download = file;
  link.click();
  URL.revokeObjectURL(link.href);
}

function render(): void {
  preview.replaceChildren();
  for (const page of activeTab.pages) {
    if (page.included && !page.included()) continue;
    const figure = document.createElement('figure');
    const caption = document.createElement('figcaption');
    caption.append(page.file);
    try {
      const svg = page.createPage();
      figure.innerHTML = svg;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Download SVG';
      button.title = `Download ${page.file}`;
      button.addEventListener('click', () => download(page.file, svg));
      caption.append(button);
    } catch (error) {
      const message = document.createElement('p');
      message.className = 'error';
      message.textContent = `This page could not be drawn: ${error instanceof Error ? error.message : error}`;
      figure.append(message);
    }
    figure.prepend(caption);
    preview.append(figure);
  }
  if (!preview.children.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'No pages selected';
    preview.append(empty);
  }
}

const inputs = new Map<Control, HTMLSelectElement | HTMLInputElement>();

function refresh(): void {
  for (const [control, input] of inputs) {
    if (control.kind === 'select') {
      (input as HTMLSelectElement).selectedIndex = control.get(astrolabe);
    } else if (control.kind === 'checkbox') {
      (input as HTMLInputElement).checked = control.get(astrolabe);
    }
    if (control.kind !== 'separator') {
      input.disabled = control.enabled ? !control.enabled(astrolabe) : false;
      input.closest('label')!.title = input.disabled && control.disabledTitle ? control.disabledTitle : control.title;
    }
  }
}

function changed(): void {
  refresh();
  render();
}

function createControl(control: Exclude<Control, { kind: 'separator' }>): HTMLLabelElement {
  const label = document.createElement('label');
  label.title = control.title;
  if (control.kind === 'select') {
    const select = document.createElement('select');
    for (const option of control.options) select.append(new Option(option));
    select.addEventListener('change', () => {
      control.set(astrolabe, select.selectedIndex);
      changed();
    });
    label.append(control.label, select);
    inputs.set(control, select);
  } else {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.addEventListener('change', () => {
      control.set(astrolabe, checkbox.checked);
      changed();
    });
    label.className = 'checkbox';
    label.append(checkbox, control.label);
    inputs.set(control, checkbox);
  }
  return label;
}

const tabButtons = new Map<Tab, HTMLButtonElement>();
const panels = new Map<Tab, HTMLDivElement>();

function selectTab(tab: Tab): void {
  activeTab = tab;
  for (const [t, button] of tabButtons) button.setAttribute('aria-selected', String(t === tab));
  for (const [t, panel] of panels) panel.hidden = t !== tab;
  render();
}

for (const tab of TABS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('role', 'tab');
  button.textContent = tab.name;
  button.addEventListener('click', () => selectTab(tab));
  tabs.append(button);
  tabButtons.set(tab, button);

  const panel = document.createElement('div');
  panel.setAttribute('role', 'tabpanel');
  for (const control of tab.controls) {
    panel.append(control.kind === 'separator' ? document.createElement('hr') : createControl(control));
  }
  options.append(panel);
  panels.set(tab, panel);
}

userName.value = astrolabe.userName;
locationName.value = astrolabe.location.locationName;
location.value = astrolabe.location.getDisplayString();

userName.addEventListener('input', () => {
  astrolabe.userName = userName.value;
  render();
});
locationName.addEventListener('input', () => {
  astrolabe.location.locationName = locationName.value;
  render();
});
location.addEventListener('input', () => {
  const value = location.value.trim().toUpperCase();
  const valid = Location.isValidLocation(value);
  location.setAttribute('aria-invalid', String(!valid));
  locationError.textContent = valid ? '' : LOCATION_ERROR;
  if (valid) {
    astrolabe.location.setLocation(value);
    render();
  }
});

for (const example of config.astrolabeExamples) {
  const item = document.createElement('button');
  item.type = 'button';
  item.textContent = example.name;
  item.addEventListener('click', () => {
    applyAstrolabeExample(astrolabe, example);
    changed();
  });
  presets.append(item);
}

// Close the menu on selection, on an outside click or when another menu opens.
const menus = [...document.querySelectorAll<HTMLDetailsElement>('details.menu')];
for (const menu of menus) {
  menu.addEventListener('toggle', () => {
    if (menu.open) for (const other of menus) if (other !== menu) other.open = false;
  });
}
document.addEventListener('click', (event) => {
  const target = event.target as Element;
  for (const menu of menus) {
    if (menu.open && (!menu.contains(target) || target.closest('.menu-items button'))) menu.open = false;
  }
});

refresh();
selectTab(activeTab);
