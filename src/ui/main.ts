import { Astrolabe } from '../Astrolabe.ts';
import { Location } from '../Location.ts';
import { BackPrintEngine } from '../generator/printengines/svg/BackPrintEngine.ts';
import { FrontPrintEngine } from '../generator/printengines/svg/FrontPrintEngine.ts';
import { RetePrintEngine } from '../generator/printengines/svg/RetePrintEngine.ts';
import { Font } from '../generator/printengines/svg/util/Font.ts';
import { BACK_CONTROLS, type Control, FRONT_CONTROLS, RETE_CONTROLS } from './controls.ts';

const LOCATION_ERROR =
  'Location must be in the format: ddmmssh dddmmssh, for example, ' +
  '45 degrees 30 minutes, 25 seconds North, 120 degrees, 40 minutes, 13 seconds West would be: 453025N 1204013W';

const font = new Font(await (await fetch('assets/fonts/urw-base35/NimbusRoman-Regular.otf')).arrayBuffer());
const astrolabe = new Astrolabe();
const frontEngine = new FrontPrintEngine(font);
const backEngine = new BackPrintEngine(font);
const reteEngine = new RetePrintEngine(font);

interface Tab {
  name: string;
  file: string;
  controls: Control[];
  createPage: () => string;
}

const TABS: Tab[] = [
  { name: 'Front', file: 'AstrolabeFront.svg', controls: FRONT_CONTROLS, createPage: () => frontEngine.createFront(astrolabe) },
  { name: 'Back', file: 'AstrolabeBack.svg', controls: BACK_CONTROLS, createPage: () => backEngine.createBack(astrolabe) },
  { name: 'Rete', file: 'AstrolabeRete.svg', controls: RETE_CONTROLS, createPage: () => reteEngine.createRete(astrolabe) },
];

const tabs = document.querySelector<HTMLElement>('#tabs')!;
const preview = document.querySelector<HTMLDivElement>('#preview')!;
const options = document.querySelector<HTMLFormElement>('#options')!;
const userName = document.querySelector<HTMLInputElement>('#userName')!;
const locationName = document.querySelector<HTMLInputElement>('#locationName')!;
const location = document.querySelector<HTMLInputElement>('#location')!;
const locationError = document.querySelector<HTMLParagraphElement>('#locationError')!;
const download = document.querySelector<HTMLButtonElement>('#download')!;

let activeTab = TABS[0];
let svg = '';

function render(): void {
  svg = activeTab.createPage();
  preview.innerHTML = svg;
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
  download.title = `Download the ${tab.name.toLowerCase()} as SVG`;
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

download.addEventListener('click', () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  link.download = activeTab.file;
  link.click();
  URL.revokeObjectURL(link.href);
});

refresh();
selectTab(activeTab);
