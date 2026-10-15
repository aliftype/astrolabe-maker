import { describe, expect, it } from 'vitest';

import { insertKashida } from '../src/kashida.ts';
import { loadKashida } from './helpers.ts';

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
