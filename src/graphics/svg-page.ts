/** Round SVG numbers to three decimal places. */
export function fmt(value: number): string {
  const s = Number(value.toFixed(3)).toString();
  return s === '-0' ? '0' : s;
}
