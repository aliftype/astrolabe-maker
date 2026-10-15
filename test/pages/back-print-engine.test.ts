import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import * as BackPrintEngine from '../../src/pages/back-print-engine.ts';
import { loadFonts } from '../helpers.ts';

const fonts = loadFonts();

describe('BackPrintEngine', () => {
  it('writes the location name right to left for Arabic inscriptions', () => {
    const a = new Astrolabe();
    a.location.locationName = 'القاهرة، مصر';
    expect(BackPrintEngine.createBack(fonts, a)).to.not.include('direction="rtl"');
    a.inscriptionLanguage = 'arabic';
    expect(BackPrintEngine.createBack(fonts, a)).to.match(/direction="rtl" xml:lang="ar"[^>]*>القاهرة، مصر</);
  });
});
