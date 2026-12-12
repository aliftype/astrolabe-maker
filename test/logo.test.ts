import svgpath from 'svgpath';
import { expect, it } from 'vitest';
import { Astrolabe } from '../src/astrolabe.ts';
import { setInscriptionFonts } from '../src/inscriptions.ts';
import { assembledFront, previewSvg } from '../src/ui/pages.ts';
import { applySettings, loadPreset } from '../src/ui/settings.ts';
import { loadFonts, loadKashida } from './helpers.ts';

it('generates the logo from the assembled default astrolabe', async () => {
  loadKashida();
  const fonts = loadFonts();
  const astrolabe = new Astrolabe();
  applySettings(astrolabe, (await loadPreset('preset-default')).settings);
  astrolabe.epochYear = 2026;
  astrolabe.paperSize = 'letter';
  astrolabe.fillsShapes = true;
  setInscriptionFonts(fonts, astrolabe);

  // Crop the page around the mater and throne. Each layer numbers its own clip paths from zero.
  const layers: string[] = [];
  for (const [layer, drawing] of assembledFront(fonts, astrolabe)) {
    const svg = previewSvg(drawing, { layer, foreground: '#000000' });
    const body = svg
      .slice(svg.indexOf('\n') + 1, svg.lastIndexOf('</svg>'))
      .replaceAll(/\bclip(\d+)/g, `${layer}-$1`)
      .replaceAll(/ aria-label="[^"]*"/g, '')
      .replaceAll(/ d="([^"]+)"/g, (_, d) => ` d="${svgpath(d).rel().round(1)}"`)
      // The hairlines on a full-size print nearly disappear at icon size.
      .replaceAll('stroke-width="0.1"', 'stroke-width="0.75"');
    layers.push(`<g id="${layer}">\n${body}</g>\n`);
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="225" viewBox="50 52 512 600">\n' +
    layers.join('') +
    '</svg>\n';
  await expect(svg).toMatchFileSnapshot('../assets/images/logo.svg');
});
