import { describe, expect, it } from 'vitest';

import { fontFor } from '../src/graphics/font.ts';
import { shapeText } from '../src/graphics/text-layout.ts';
import { elongate, insertKashida, stretch } from '../src/kashida.ts';
import { loadFonts, loadKashida } from './helpers.ts';

loadKashida();

describe('insertKashida', () => {
  it('inserts one kashida at the highest-priority position in each joined run', () => {
    expect(insertKashida('المشرق')).to.equal('المشـرق');
    expect(insertKashida('المغرب')).to.equal('المغـرب');
    expect(insertKashida('خط الزوال')).to.equal('خـط الـزوال');
    expect(insertKashida('السرطان')).to.equal('السـرطـان');
  });

  it('replaces existing kashidas', () => {
    expect(insertKashida('المـشـــرق')).to.equal('المشـرق');
  });

  it('leaves text unchanged when no insertion point is available', () => {
    expect(insertKashida('ص')).to.equal('ص');
  });

  it('skips kashidas when the font can stretch the joined letters directly', () => {
    const face = fontFor(loadFonts(), 'Astrolabe')!;
    // Their ط stretches.
    expect(insertKashida('خـط الزوال', face)).to.equal('خط الـزوال');
    expect(insertKashida('السرطان', face)).to.equal('السـرطان');
  });
});

describe('stretch', () => {
  it('stretches letters first and adds kashidas only if needed', () => {
    const face = fontFor(loadFonts(), 'Astrolabe')!;
    // At size 10, السرطان reaches 261.3 units with the kashida of لسر and its ط stretched, and 381.3 with a kashida
    // in طا too.
    for (const [width, text] of [
      [100, 'السـرطان'],
      [250, 'السـرطان'],
      [300, 'السـرطـان'],
    ] as const) {
      const stretched = stretch(face, 'السرطان', 10, width);
      const { left, right } = shapeText(stretched.face, stretched.text, 10).inkBox();
      expect(stretched.text, `${width}`).to.equal(text);
      expect(right - left, `${width}`).to.be.within(width - 0.5, width);
    }
  });
});

describe('elongate', () => {
  it('elongates the text until its ink fills the width', () => {
    const face = fontFor(loadFonts(), 'Astrolabe')!;
    const text = insertKashida('السرطان');
    const { left, right } = shapeText(elongate(face, text, 10, 60), text, 10).inkBox();
    // Fitting its advance instead would leave the ink 59.27 wide.
    expect(right - left).to.be.within(59.5, 60);
  });
});
