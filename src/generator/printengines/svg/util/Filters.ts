export function ascii85Decode(text: string): Uint8Array {
  const out: number[] = [];
  let group: number[] = [];
  for (const char of text) {
    if (char === '~') break;
    if (/\s/.test(char)) continue;
    if (char === 'z' && group.length === 0) {
      out.push(0, 0, 0, 0);
      continue;
    }
    group.push(char.charCodeAt(0) - 33);
    if (group.length === 5) {
      let value = 0;
      for (const digit of group) value = value * 85 + digit;
      out.push((value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255);
      group = [];
    }
  }
  if (group.length > 0) {
    const count = group.length - 1;
    while (group.length < 5) group.push(84);
    let value = 0;
    for (const digit of group) value = value * 85 + digit;
    out.push(...[(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].slice(0, count));
  }
  return Uint8Array.from(out);
}

export function lzwDecode(data: Uint8Array): Uint8Array {
  const CLEAR = 256;
  const EOD = 257;
  const out: number[] = [];
  let table: number[][] = [];
  let width = 9;
  let previous: number[] | null = null;
  let bitPosition = 0;

  const reset = () => {
    table = Array.from({ length: 258 }, (_, i) => [i]);
    width = 9;
    previous = null;
  };
  reset();

  while (bitPosition + width <= data.length * 8) {
    let code = 0;
    for (let i = 0; i < width; i++, bitPosition++) {
      code = (code << 1) | ((data[bitPosition >> 3] >> (7 - (bitPosition & 7))) & 1);
    }
    if (code === CLEAR) {
      reset();
      continue;
    }
    if (code === EOD) break;

    let entry: number[];
    if (code < table.length) {
      entry = table[code];
    } else if (code === table.length && previous) {
      entry = [...previous, previous[0]];
    } else {
      throw new Error(`Invalid LZW code ${code}`);
    }
    out.push(...entry);
    if (previous) table.push([...previous, entry[0]]);
    previous = entry;
    // EarlyChange: the code width grows one code early.
    if (table.length + 1 >= 1 << width && width < 12) width++;
  }
  return Uint8Array.from(out);
}
