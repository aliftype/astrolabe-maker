import { strToU8, zipSync } from 'fflate';

import { Location } from '../location.ts';
import { Font } from '../graphics/font.ts';
import { PAGE_HEIGHT, PAGE_WIDTH } from '../graphics/graphics-context.ts';
import { type CitySearch, type Suggestion, createCitySearch, nameAfterCoordinateChange } from './cities.ts';
import type { InputControl } from './controls.ts';
import { type Page, type Tab, allPages, createTabs, includedPages } from './pages.ts';
import { PRESETS, applyPreset } from './presets.ts';
import { applySavedSettings, createDefaultAstrolabe, collectSavedSettings } from './settings.ts';
import { version } from '../../package.json';
import fontUrl from '../../assets/fonts/urw-base35/NimbusRoman-Regular.otf?url';
import symbolsFontUrl from '../../assets/fonts/noto/NotoSansSymbols-Regular.ttf?url';
import assemblyUrl from '../../assets/reference/Astrolabe_assembly.pdf?url';
import citiesUrl from '../../assets/data/cities.json?url';
import infoIcon from '../../assets/icons/fontra/info.svg?raw';
import saveIcon from '@tabler/icons/outline/device-floppy.svg?raw';
import printIcon from '@tabler/icons/outline/printer.svg?raw';

const LOCATION_ERROR =
  'Location must be in the format: ddmmssh dddmmssh, for example, ' +
  '45 degrees 30 minutes, 25 seconds North, 120 degrees, 40 minutes, 13 seconds West would be: 453025N 1204013W';

const symbolsFont = new Font(await (await fetch(symbolsFontUrl)).arrayBuffer());
const font = new Font(await (await fetch(fontUrl)).arrayBuffer(), symbolsFont);
const STORAGE_KEY = 'astrolabe-generator';

function loadSavedSettings(): unknown {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

const astrolabe = createDefaultAstrolabe();
let activePreset = applySavedSettings(astrolabe, loadSavedSettings());
const TABS = createTabs(font, astrolabe);

const tabs = document.querySelector<HTMLElement>('#tabs')!;
const preview = document.querySelector<HTMLDivElement>('#preview')!;
const options = document.querySelector<HTMLFormElement>('#options')!;
const locationTab = document.querySelector<HTMLButtonElement>('#locationTab')!;
const locationPanel = document.querySelector<HTMLElement>('#locationPanel')!;
const userName = document.querySelector<HTMLInputElement>('#userName')!;
const locationName = document.querySelector<HTMLInputElement>('#locationName')!;
const location = document.querySelector<HTMLInputElement>('#location')!;
const locationError = document.querySelector<HTMLParagraphElement>('#locationError')!;
const cityList = document.querySelector<HTMLDataListElement>('#cities')!;
const presets = document.querySelector<HTMLDivElement>('#presets')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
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

/** The visible area of the preview pages, in SVG coordinates. */
let viewBox = `0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`;

function render(): void {
  preview.replaceChildren();
  for (const page of activeTab.pages) {
    if (page.included && !page.included()) continue;
    const figure = document.createElement('figure');
    const caption = document.createElement('figcaption');
    caption.append(page.file);
    try {
      figure.innerHTML = page.createPage();
      figure.querySelector('svg')!.setAttribute('viewBox', viewBox);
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

/** Sets the visible area and keeps it within the page bounds. */
function showView(x: number, y: number, width: number): void {
  const height = (width * PAGE_HEIGHT) / PAGE_WIDTH;
  x = Math.min(Math.max(x, 0), PAGE_WIDTH - width);
  y = Math.min(Math.max(y, 0), PAGE_HEIGHT - height);
  viewBox = `${x} ${y} ${width} ${height}`;
  for (const svg of preview.querySelectorAll('svg')) svg.setAttribute('viewBox', viewBox);
}

/** Keep the point under the pointer fixed while zooming. */
function zoomAt(svg: SVGSVGElement, event: MouseEvent, width: number): void {
  width = Math.min(Math.max(width, PAGE_WIDTH / 16), PAGE_WIDTH);
  const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
  const view = svg.viewBox.baseVal;
  const scale = width / view.width;
  showView(x - (x - view.x) * scale, y - (y - view.y) * scale, width);
}

// Ctrl and the mouse wheel, or a touchpad pinch, zoom the pages around the pointer
preview.addEventListener('wheel', (event) => {
  const svg = (event.target as Element).closest('svg');
  if (!event.ctrlKey || !svg) return;
  event.preventDefault();
  // A pinch reports −100 times the change in scale as deltaY.
  zoomAt(svg, event, svg.viewBox.baseVal.width * Math.exp(event.deltaY / 100));
});

// a double click zooms in, or back out to the whole page
preview.addEventListener('dblclick', (event) => {
  const svg = (event.target as Element).closest('svg');
  if (svg) zoomAt(svg, event, svg.viewBox.baseVal.width < PAGE_WIDTH ? PAGE_WIDTH : PAGE_WIDTH / 4);
});

preview.addEventListener('pointermove', (event) => {
  const svg = (event.target as Element).closest('svg');
  if (event.buttons !== 1 || !svg) return;
  const view = svg.viewBox.baseVal;
  const scale = svg.getScreenCTM()!.a;
  showView(view.x - event.movementX / scale, view.y - event.movementY / scale, view.width);
});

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

function saveSettings(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(collectSavedSettings(astrolabe, activePreset)));
  } catch {
    // Keep changes in memory if browser storage is unavailable.
  }
}

function changed(): void {
  refresh();
  render();
  saveSettings();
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
  button.setAttribute('aria-label', tab.name);
  button.title = tab.title;
  button.innerHTML = tab.icon;
  button.addEventListener('click', () => {
    options.hidden = tab === activeTab && !options.hidden;
    if (tab !== activeTab) selectTab(tab);
  });
  tabs.append(button);
  tabButtons.set(tab, button);

  const panel = document.createElement('div');
  panel.setAttribute('role', 'tabpanel');
  const heading = document.createElement('h2');
  heading.textContent = tab.name;
  panel.append(heading);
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

locationTab.innerHTML = infoIcon;
locationTab.addEventListener('click', () => {
  locationPanel.hidden = !locationPanel.hidden;
  locationTab.setAttribute('aria-expanded', String(!locationPanel.hidden));
});

userName.value = astrolabe.userName;
locationName.value = astrolabe.location.locationName;
location.value = astrolabe.location.getDisplayString();

userName.addEventListener('input', () => {
  astrolabe.userName = userName.value;
  render();
  saveSettings();
});
let citySearchPromise: Promise<CitySearch | undefined> | undefined;

/** Loads city data once. Returns undefined if loading fails. */
function loadCities(): Promise<CitySearch | undefined> {
  citySearchPromise ??= fetch(citiesUrl)
    .then((response) => response.json())
    .then(createCitySearch)
    .catch(() => undefined);
  return citySearchPromise;
}

let suggestions: Suggestion[] = [];

function showCitySuggestions(found: Suggestion[]): void {
  suggestions = found;
  cityList.replaceChildren(...found.map(({ value }) => Object.assign(document.createElement('option'), { value })));
}

locationName.addEventListener('focus', loadCities);
location.addEventListener('focus', loadCities);

locationName.addEventListener('input', async () => {
  // Selecting a suggestion fills both the name and the coordinates.
  const picked = suggestions.find(({ value }) => value === locationName.value);
  if (picked) {
    locationName.value = picked.label;
    astrolabe.location.locationName = picked.label;
    location.value = picked.location;
    location.setAttribute('aria-invalid', 'false');
    locationError.textContent = '';
    astrolabe.location.setLocation(picked.location);
    showCitySuggestions([]);
    changed();
    return;
  }
  astrolabe.location.locationName = locationName.value;
  render();
  saveSettings();
  const typed = locationName.value;
  const search = await loadCities();
  // Only update suggestions if the input has not changed.
  if (locationName.value === typed) showCitySuggestions(search?.search(typed) ?? []);
});

location.addEventListener('input', () => {
  const value = location.value.trim().toUpperCase();
  const valid = Location.isValidLocation(value);
  location.setAttribute('aria-invalid', String(!valid));
  locationError.textContent = valid ? '' : LOCATION_ERROR;
  if (valid) {
    const from = astrolabe.location.getDisplayString();
    astrolabe.location.setLocation(value);
    changed();
    updateLocationName(from);
  }
});

/** Update the automatic place name when coordinates change. Clear it if no city matches. */
async function updateLocationName(from: string): Promise<void> {
  const to = astrolabe.location.getDisplayString();
  const name = astrolabe.location.locationName;
  const search = await loadCities();
  // Ignore the result if the name or coordinates changed during loading.
  if (astrolabe.location.getDisplayString() !== to || astrolabe.location.locationName !== name) return;
  const newName = nameAfterCoordinateChange(name, from, to, (at) => search?.labelAt(at));
  if (newName === name) return;
  astrolabe.location.locationName = newName;
  locationName.value = newName;
  render();
  saveSettings();
}

/** Validate the location before export or printing. */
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

for (const preset of PRESETS) {
  const item = document.createElement('button');
  item.type = 'button';
  item.textContent = preset.name;
  item.addEventListener('click', () => {
    activePreset = preset;
    applyPreset(astrolabe, preset);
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
document.querySelector('#toolbar [data-action=save]')!.innerHTML = saveIcon;
document.querySelector('#toolbar [data-action=print-all]')!.innerHTML = printIcon + printIcon;
document.querySelector('#toolbar [data-action=print-current]')!.innerHTML = printIcon;

refresh();
selectTab(activeTab);
saveSettings();
