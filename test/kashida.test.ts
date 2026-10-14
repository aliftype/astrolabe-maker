import { describe, expect, it } from 'vitest';

import { insertKashida } from '../src/kashida.ts';
import { loadKashida } from './helpers.ts';

loadKashida();

describe('insertKashida', () => {
  it('inserts a kashida at the position with the highest priority', () => {
    expect(insertKashida('المشرق')).to.equal('المشـرق');
    expect(insertKashida('المغرب')).to.equal('المغـرب');
    expect(insertKashida('خط الزوال')).to.equal('خـط الزوال');
  });

  it('replaces existing kashidas', () => {
    expect(insertKashida('المـشـــرق')).to.equal('المشـرق');
  });

  it('leaves text unchanged when no insertion point is available', () => {
    expect(insertKashida('ص')).to.equal('ص');
  });
});
