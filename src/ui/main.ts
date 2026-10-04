import { Astrolabe } from '../Astrolabe.ts';
import { Location } from '../Location.ts';
import { FrontPrintEngine } from '../generator/printengines/svg/FrontPrintEngine.ts';
import { Font } from '../generator/printengines/svg/util/Font.ts';
import { type Control, FRONT_CONTROLS } from './controls.ts';

const LOCATION_ERROR =
  'Location must be in the format: ddmmssh dddmmssh, for example, ' +
  '45 degrees 30 minutes, 25 seconds North, 120 degrees, 40 minutes, 13 seconds West would be: 453025N 1204013W';

const font = new Font(await (await fetch('assets/fonts/urw-base35/NimbusRoman-Regular.otf')).arrayBuffer());
const astrolabe = new Astrolabe();
const engine = new FrontPrintEngine(font);

const preview = document.querySelector<HTMLDivElement>('#preview')!;
const options = document.querySelector<HTMLFormElement>('#options')!;
const userName = document.querySelector<HTMLInputElement>('#userName')!;
const locationName = document.querySelector<HTMLInputElement>('#locationName')!;
const location = document.querySelector<HTMLInputElement>('#location')!;
const locationError = document.querySelector<HTMLParagraphElement>('#locationError')!;
const download = document.querySelector<HTMLButtonElement>('#download')!;

let svg = '';

function render(): void {
  svg = engine.createFront(astrolabe);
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

for (const control of FRONT_CONTROLS) {
  if (control.kind === 'separator') {
    options.append(document.createElement('hr'));
    continue;
  }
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
  options.append(label);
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
  link.download = 'AstrolabeFront.svg';
  link.click();
  URL.revokeObjectURL(link.href);
});

changed();
