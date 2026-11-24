import { strokeOutline, unite } from 'pathops';
import svgpath from 'svgpath';

import type { ReteDrawing } from '../astrolabe.ts';

export const RETE_LAYER = 'Rete';

export const NAMES_LAYER = 'Names';

/** Reference circle for the plate edge, centred on the rete pole. */
export const PLATE_EDGE = 'frame-rim-outer';

/** Returns a star guide's key from its ID, or its name from its SVG title. */
function drawingLabel(element: Element): string | null {
  const id = element.getAttribute('id');
  if (id?.startsWith('name-line-')) return id.slice('name-line-'.length) || null;
  for (let child = element.firstChild; child; child = child.nextSibling) {
    if (
      child.nodeType === child.ELEMENT_NODE &&
      (child as Element).namespaceURI === 'http://www.w3.org/2000/svg' &&
      (child as Element).localName === 'title'
    ) {
      return child.textContent?.trim() || null;
    }
  }
  return null;
}

/** An inline style overrides the corresponding presentation attribute. */
function styleOf(element: Element, property: string): string | null {
  for (const declaration of (element.getAttribute('style') ?? '').split(';')) {
    const [name, value] = declaration.split(':');
    if (name.trim() === property && value !== undefined) return value.trim();
  }
  return element.getAttribute(property);
}

/**
 * Merge the fills and strokes of Rete paths and rectangles into one outline. Identify stars in Names by ID or SVG
 * title. Use the plate circle for the pole and scale. Read paint from each element's own style.
 */
export function readReteDrawing(drawing: Document, plateEdge: number): ReteDrawing {
  if (drawing.documentElement?.localName !== 'svg' || drawing.getElementsByTagName('parsererror').length) {
    throw new Error('Invalid SVG file');
  }
  // The outlines of the fills and of the strokes of the rete, and the lines of the names, in the drawing's units.
  const shapes: string[] = [];
  const lines = new Map<string, string>();
  const found: { edge?: { x: number; y: number; radius: number } } = {};
  // Reads an element with its enclosing groups' transforms and its Rete or Names group.
  const read = (element: Element, outer: string, layer: string | null) => {
    const transforms = `${outer} ${element.getAttribute('transform') ?? ''}`;
    const [id, label] = [element.getAttribute('id'), drawingLabel(element)];
    const number = (name: string) => Number(element.getAttribute(name) ?? 0);
    if (element.localName === 'circle' && id === PLATE_EDGE) {
      found.edge = { x: number('cx'), y: number('cy'), radius: number('r') };
    } else if (element.localName === 'svg' || element.localName === 'g') {
      const group = [RETE_LAYER, NAMES_LAYER, 'Frame', 'Stars', 'Star points', 'Star names'].find(
        (name) => id === name.toLowerCase().replaceAll(' ', '-'),
      );
      const inner = group ?? layer;
      for (let child = element.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === child.ELEMENT_NODE) read(child as Element, transforms, inner);
      }
    } else if (layer === NAMES_LAYER && element.localName === 'path') {
      if (!label) throw new Error(`Path ${id} in ${NAMES_LAYER} has no star ID or SVG title`);
      lines.set(
        label,
        svgpath(element.getAttribute('d') ?? '')
          .transform(transforms)
          .toString(),
      );
    } else if (layer === RETE_LAYER && (element.localName === 'path' || element.localName === 'rect')) {
      if (number('rx') || number('ry')) throw new Error(`The rectangle ${id} has round corners`);
      const [x, y, width, height] = [number('x'), number('y'), number('width'), number('height')];
      const shape =
        element.localName === 'rect' ? `M${x} ${y}h${width}v${height}h${-width}z` : element.getAttribute('d');
      const data = svgpath(shape ?? '')
        .transform(transforms)
        .toString();
      const [fill, stroke] = [styleOf(element, 'fill'), styleOf(element, 'stroke')];
      if (fill && fill !== 'none') shapes.push(unite(data, styleOf(element, 'fill-rule') === 'evenodd', '', false));
      if (stroke && stroke !== 'none') {
        const [cap, join] = [
          styleOf(element, 'stroke-linecap') ?? 'butt',
          styleOf(element, 'stroke-linejoin') ?? 'miter',
        ];
        if (cap !== 'butt' || join !== 'miter')
          throw new Error(`Unsupported stroke of ${id} (linecap ${cap}, linejoin ${join})`);
        // The determinant gives the transformed area of a unit square. Use its square root to scale widths.
        const corners: number[][] = [];
        svgpath('M0 0L1 0L0 1')
          .transform(transforms)
          .iterate((segment) => corners.push([segment[1]!, segment[2]!]));
        const [[ox, oy], [ax, ay], [bx, by]] = corners;
        const scale = Math.sqrt(Math.abs((ax - ox) * (by - oy) - (ay - oy) * (bx - ox)));
        const width = Number(styleOf(element, 'stroke-width') ?? 1) * scale;
        const limit = Number(styleOf(element, 'stroke-miterlimit') ?? 4);
        shapes.push(unite(strokeOutline(data, width, limit), false, '', false));
      }
    }
  };
  read(drawing.documentElement, '', null);
  const { edge } = found;
  if (!edge || !(edge.radius > 0)) throw new Error(`Missing reference circle ${PLATE_EDGE}`);
  if (!shapes.length) throw new Error(`Group ${RETE_LAYER} contains no shapes`);

  // Returns path data of the drawing in points from the pole.
  const inPoints = (data: string) =>
    svgpath(data)
      .translate(-edge.x, -edge.y)
      .scale(plateEdge / edge.radius)
      .round(3)
      .toString();
  return {
    outline: inPoints(unite(shapes.join(' '), false, '', false)),
    shapes: shapes.map(inPoints),
    nameLines: new Map([...lines].map(([star, data]) => [star, inPoints(data)])),
  };
}
