import { strToU8, zipSync } from 'fflate';

import { Astrolabe } from '../astrolabe.ts';
import { Location } from '../location.ts';
import { Config } from '../config/config.ts';
import { Font } from '../graphics/font.ts';
import type { InputControl } from './controls.ts';
import { type Page, type Tab, allPages, createTabs, includedPages } from './pages.ts';
import { applyAstrolabeExample } from './presets.ts';
import packageJson from '../../package.json' with { type: 'json' };
import configXml from '../../assets/astrolabe_config.xml?raw';
import fontUrl from '../../assets/fonts/urw-base35/NimbusRoman-Regular.otf?url';
import symbolsFontUrl from '../../assets/fonts/noto/NotoSansSymbols-Regular.ttf?url';
import assemblyUrl from '../../assets/reference/Astrolabe_assembly.pdf?url';

const LOCATION_ERROR =
  'Location must be in the format: ddmmssh dddmmssh, for example, ' +
  '45 degrees 30 minutes, 25 seconds North, 120 degrees, 40 minutes, 13 seconds West would be: 453025N 1204013W';

const symbolsFont = new Font(await (await fetch(symbolsFontUrl)).arrayBuffer());
const font = new Font(await (await fetch(fontUrl)).arrayBuffer(), symbolsFont);
const { version } = packageJson;
const config = new Config(new DOMParser().parseFromString(configXml, 'application/xml'));
const astrolabe = new Astrolabe();
// The Java generator starts from the default location and the first predefined astrolabe
astrolabe.location.locationName = config.defaultLocationName;
astrolabe.location.setLocation(config.defaultLocation);
applyAstrolabeExample(astrolabe, config.astrolabeExamples[0]);
const TABS = createTabs(font, astrolabe);

const tabs = document.querySelector<HTMLElement>('#tabs')!;
const preview = document.querySelector<HTMLDivElement>('#preview')!;
const options = document.querySelector<HTMLFormElement>('#options')!;
const userName = document.querySelector<HTMLInputElement>('#userName')!;
const locationName = document.querySelector<HTMLInputElement>('#locationName')!;
const location = document.querySelector<HTMLInputElement>('#location')!;
const locationError = document.querySelector<HTMLParagraphElement>('#locationError')!;
const presets = document.querySelector<HTMLDivElement>('#presets')!;
const status = document.querySelector<HTMLSpanElement>('#status')!;
const printArea = document.querySelector<HTMLDivElement>('#print')!;

let activeTab = TABS[0];

function download(file: string, data: Blob): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(data);
  link.download = file;
  link.click();
  URL.revokeObjectURL(link.href);
}

let pagesShown = 0;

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

function render(): void {
  preview.replaceChildren();
  for (const page of activeTab.pages) {
    if (page.included && !page.included()) continue;
    const figure = document.createElement('figure');
    const caption = document.createElement('figcaption');
    caption.append(page.file);
    try {
      figure.innerHTML = page.createPage();
      uniqueIds(figure);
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

const inputs = new Map<InputControl, HTMLSelectElement | HTMLInputElement>();

function refresh(): void {
  for (const [control, input] of inputs) {
    if (control.kind === 'select') {
      (input as HTMLSelectElement).selectedIndex = control.options.findIndex(
        ([value]) => value === control.get(astrolabe),
      );
    } else {
      (input as HTMLInputElement).checked = control.get(astrolabe);
    }
    input.disabled = control.enabled ? !control.enabled(astrolabe) : false;
    input.closest('label')!.title = input.disabled && control.disabledTitle ? control.disabledTitle : control.title;
  }
}

function changed(): void {
  refresh();
  render();
}

function createControl(control: InputControl): HTMLLabelElement {
  const label = document.createElement('label');
  label.title = control.title;
  if (control.kind === 'select') {
    const select = document.createElement('select');
    for (const [, label] of control.options) select.append(new Option(label));
    select.addEventListener('change', () => {
      control.set(astrolabe, control.options[select.selectedIndex][0]);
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
  button.title = tab.title;
  button.addEventListener('click', () => selectTab(tab));
  tabs.append(button);
  tabButtons.set(tab, button);

  const panel = document.createElement('div');
  panel.setAttribute('role', 'tabpanel');
  for (const control of tab.controls) {
    if (control.kind === 'separator') {
      panel.append(document.createElement('hr'));
    } else if (control.kind === 'caption') {
      const caption = document.createElement('p');
      caption.className = 'caption';
      caption.textContent = control.label;
      panel.append(caption);
    } else {
      panel.append(createControl(control));
    }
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
    changed();
  }
});

/** Check the location before drawing pages for export or printing, as in Java. */
function createPages(pages: Page[]): { file: string; svg: string }[] | null {
  status.textContent = '';
  if (!Location.isValidLocation(location.value.trim().toUpperCase())) {
    status.textContent = LOCATION_ERROR;
    location.focus();
    return null;
  }
  const drawn: { file: string; svg: string }[] = [];
  for (const page of pages) {
    try {
      drawn.push({ file: page.file, svg: page.createPage() });
    } catch (error) {
      status.textContent = `${page.file} could not be drawn: ${error instanceof Error ? error.message : error}`;
      return null;
    }
  }
  return drawn;
}

function save(): void {
  const pages = createPages(allPages(TABS));
  if (!pages) return;
  const zip = zipSync(Object.fromEntries(pages.map(({ file, svg }) => [file, strToU8(svg)])));
  download('astrolabe.zip', new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
}

function print(pages: Page[]): void {
  const drawn = createPages(pages);
  if (!drawn?.length) return;
  printArea.innerHTML = drawn.map(({ svg }) => `<div class="page">${svg}</div>`).join('');
  uniqueIds(printArea);
  window.print();
}
window.addEventListener('afterprint', () => printArea.replaceChildren());

const ACTIONS: Record<string, () => void> = {
  save,
  'print-all': () => print(allPages(TABS)),
  'print-current': () => print(includedPages([activeTab])),
};
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-action]')) {
  button.addEventListener('click', () => ACTIONS[button.dataset.action!]());
}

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
    if (menu.open && (!menu.contains(target) || target.closest('.menu-items button, .menu-items a'))) menu.open = false;
  }
});

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-dialog]')) {
  button.addEventListener('click', () =>
    document.querySelector<HTMLDialogElement>(`#${button.dataset.dialog}`)!.showModal(),
  );
}
for (const element of document.querySelectorAll('.version-number')) element.textContent = version;
document.querySelector<HTMLAnchorElement>('#assembly')!.href = assemblyUrl;

refresh();
selectTab(activeTab);
