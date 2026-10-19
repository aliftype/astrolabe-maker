import { describe, expect, it } from 'vitest';

import { elongate, insertKashida } from '../src/kashida.ts';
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
});

describe('elongate', () => {
  it('elongates the text until its ink fills the width', () => {
    const face = loadFonts().get('arabic')!;
    const text = insertKashida('السرطان');
    const { left, right } = elongate(face, text, 10, 60).inkBox(text, 10);
    // Fitting its advance instead would leave the ink 59.27 wide.
    expect(right - left).to.be.within(59.5, 60);
  });
});
