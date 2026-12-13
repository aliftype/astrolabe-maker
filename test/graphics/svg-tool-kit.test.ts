import { readFileSync } from 'node:fs';
import svgpath from 'svgpath';
import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { FontFace, type FontFamily, fontFor } from '../../src/graphics/font.ts';
import { GraphicsContext } from '../../src/graphics/graphics-context.ts';
import * as SVGToolKit from '../../src/graphics/svg-tool-kit.ts';
import { shapeText } from '../../src/graphics/text-layout.ts';
import { inscriptionText } from '../../src/inscriptions.ts';
import { ROOT, loadFonts } from '../helpers.ts';

const fonts = loadFonts();
const arabic = fontFor(fonts, 'Astrolabe')!;
const dotless = {
  primary: new FontFace('Astrolabe', arabic.primary.data, { featureSettings: "'ss01'" }),
  fallbacks: [],
};

/** Returns the points of the first filled path, including control points. */
function outlinePoints(ctx: GraphicsContext): [number, number][] {
  const d = ctx.toSVG().match(/<path (?:aria-label="[^"]*" )?d="([^"]*)" fill=/)![1];
  return contourPoints(d);
}

type Point = [number, number];

function labelPath(ctx: GraphicsContext): string {
  return ctx.toSVG().match(/<path aria-label="[^"]+" d="([^"]*)"/)![1];
}

function contourPoints(d: string): Point[] {
  return Array.from(d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g), ([, x, y]): Point => [Number(x), Number(y)]);
}

/** Endpoints of the long straight edges in a rendered label. */
function longEdges(ctx: GraphicsContext, minLength: number): [Point, Point][] {
  const edges: [Point, Point][] = [];
  svgpath(labelPath(ctx)).iterate((segment, _, x, y) => {
    if (segment[0] === 'L' && Math.hypot(segment[1] - x, segment[2] - y) >= minLength) {
      edges.push([
        [x, y],
        [segment[1], segment[2]],
      ]);
    }
  });
  return edges;
}

/** Undo the rotation and translation before comparing all points, including Bézier handles. */
function expectRigid(original: Point[], bent: Point[]): void {
  expect(bent.length).to.equal(original.length);
  const [x, y] = original[0],
    [u, v] = bent[0];
  const distances = original.map((p) => Math.hypot(p[0] - x, p[1] - y));
  const i = distances.indexOf(Math.max(...distances));
  expect(i).to.be.greaterThan(0);
  const angle = Math.atan2(bent[i][1] - v, bent[i][0] - u) - Math.atan2(original[i][1] - y, original[i][0] - x);
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  for (const [j, [px, py]] of original.entries()) {
    expect(bent[j][0]).to.be.closeTo(u + (px - x) * cos - (py - y) * sin, 0.005);
    expect(bent[j][1]).to.be.closeTo(v + (px - x) * sin + (py - y) * cos, 0.005);
  }
}

describe('SVGToolKit', () => {
  it('uses the same number font on straight and circular scales', () => {
    const a = new Astrolabe();
    const ctx = new GraphicsContext(fonts, a);
    for (const style of ['european', 'arabic', 'abjad'] as const) {
      a.scaleNumerals = style;
      const face = fontFor(fonts, 'numbers', style === 'abjad' ? 'ar' : 'en')!;
      SVGToolKit.drawScaleNumber(ctx, fonts, a, 10, 30, () => expect(ctx.currentFont().primary).to.equal(face.primary));
      expect(ctx.currentFont().primary).to.equal(fontFor(fonts, 'serif', 'en')!.primary);
      expect(SVGToolKit.scaleNumberFace(fonts, a).primary).to.equal(face.primary);
    }
  });

  it('bends circular text whole', () => {
    const text = 'Made by خالد';
    const draw = (paint: (ctx: GraphicsContext) => void) => {
      const ctx = new GraphicsContext(fonts);
      ctx.font = '10px serif';
      paint(ctx);
      return ctx.toSVG();
    };
    const face = fontFor(fonts, 'serif', 'en')!;
    expect(draw((ctx) => SVGToolKit.drawInsideCircularText(ctx, text, 90, 100))).to.equal(
      draw((ctx) => SVGToolKit.fillBentText(ctx, face, 10, text, Math.PI / 2, 100, -1)),
    );
    expect(draw((ctx) => SVGToolKit.drawOutsideCircularText(ctx, text, -90, 100))).to.equal(
      draw((ctx) => SVGToolKit.fillBentText(ctx, face, 10, text, -Math.PI / 2, 100, 1)),
    );
  });

  it('labelSizeAtMost returns the largest size that fits, or the smallest if none fits', () => {
    expect([30, 12, 11.9, 8, 7.14, 5.2, 3].map(SVGToolKit.labelSizeAtMost)).to.deep.equal([20, 12, 8, 8, 6, 5, 5]);
  });

  it('fitLabelsInBand gives labels the same baseline with or without dots', () => {
    /** Measure the size and baseline radius of sign names in a 14-unit band. */
    const fit = (featureSettings: string) =>
      SVGToolKit.fitLabelsInBand(
        { primary: new FontFace(arabic.primary.family, arabic.primary.data, { featureSettings }), fallbacks: [] },
        Astrolabe.SIGNS.map((sign) => inscriptionText('ar', 'signs', sign)),
        100,
        114,
        Math.PI / 6,
        1,
        SVGToolKit.FONT_SIZES.medium,
        1,
      );
    expect(fit('normal')).to.deep.equal(fit("'ss01'"));
  });

  it('fillBentText preserves text length on a circle', () => {
    const ctx = new GraphicsContext(fonts);
    const text = 'ــــــــــ';
    const { bottom, top } = shapeText(arabic, text, 10).inkBox();
    SVGToolKit.fillBentText(ctx, arabic, 10, text, Math.PI / 2, 30, 1);
    const points = outlinePoints(ctx);
    for (const [x, y] of points) expect(Math.hypot(x, y)).to.be.within(30 + bottom - 0.05, 30 + top + 0.05);
    const angles = points.map(([x, y]) => Math.atan2(y, x));
    expect(30 * (Math.max(...angles) - Math.min(...angles))).to.be.closeTo(shapeText(arabic, text, 10).width, 0.5);
  });

  it('keeps the width and terminals of alif on a small circle', () => {
    const flat = new GraphicsContext(fonts),
      bent = new GraphicsContext(fonts);
    SVGToolKit.fillTextAlong(flat, arabic, 10, 'ا', 0, (x) => ({ at: [x, 0], along: [1, 0] }));
    SVGToolKit.fillBentText(bent, arabic, 10, 'ا', -Math.PI / 2, 15, 1);
    expectRigid(outlinePoints(flat), outlinePoints(bent));
  });

  it('fillBentText keeps the joins of single-line glyphs closed', () => {
    const ctx = new GraphicsContext(fonts);
    // On a small circle, joined glyphs point in noticeably different directions.
    SVGToolKit.fillBentText(ctx, fontFor(fonts, 'Astrolabe Single Line')!, 20, 'لو', Math.PI / 2, 20, 1);
    const [, data] = ctx.toSVG().match(/<path aria-label="لو" d="([^"]*)"/)!;
    const ends = data
      .split('M')
      .slice(1)
      .flatMap((subpath, i) => {
        const numbers = subpath.match(/-?[\d.]+/g)!.map(Number);
        return [
          [i, ...numbers.slice(0, 2)],
          [i, ...numbers.slice(-2)],
        ];
      });
    // The joining endpoints of the lām and wāw should coincide.
    const gaps = ends.flatMap(([i, x, y]) => ends.filter(([j]) => j !== i).map(([, u, v]) => Math.hypot(x - u, y - v)));
    expect(Math.min(...gaps)).to.be.below(0.001);
  });

  for (const side of [1, -1] as const) {
    it(`preserves single-line fallback joins on the ${side === 1 ? 'outside' : 'inside'} of a circle`, () => {
      const singleLine = fontFor(fonts, 'Astrolabe Single Line')!;
      const fallback = { primary: fontFor(fonts, 'Nimbus Roman')!.primary, fallbacks: [singleLine.primary] };
      const text = 'خالد بن حسني';
      const draw = (face: FontFamily) => {
        const ctx = new GraphicsContext(fonts);
        SVGToolKit.fillBentText(ctx, face, 12, text, Math.PI / 2, 80, side);
        return ctx.toSVG();
      };
      // All letters come from the same font, whether it is selected directly or used as a fallback.
      expect(shapeText(fallback, text, 12).glyphs()).to.deep.equal(shapeText(singleLine, text, 12).glyphs());
      expect(draw(fallback)).to.equal(draw(singleLine));
    });
  }

  it('preserves single-line fallback joins on a custom curve', () => {
    const singleLine = fontFor(fonts, 'Astrolabe Single Line')!;
    const fallback = { primary: fontFor(fonts, 'Nimbus Roman')!.primary, fallbacks: [singleLine.primary] };
    const curveAt = (place: number): { at: [number, number]; along: [number, number] } => {
      const slope = place / 100;
      const length = Math.hypot(1, slope);
      return { at: [place, (place * place) / 200], along: [1 / length, slope / length] };
    };
    const draw = (face: FontFamily) => {
      const ctx = new GraphicsContext(fonts);
      SVGToolKit.fillTextAlong(ctx, face, 12, 'خالد بن حسني', 5, curveAt);
      return ctx.toSVG();
    };
    expect(draw(fallback)).to.equal(draw(singleLine));
  });

  it.each([-1, 1] as const)(
    'turns the stems of الشامية to the local normal and preserves their widths (side %i)',
    (side) => {
      const text = 'الشامية',
        size = 12,
        radius = 20;
      const flat = new GraphicsContext(fonts);
      SVGToolKit.fillTextAlong(flat, dotless, size, text, 0, (x) => ({ at: [x, 0], along: [1, 0] }));
      const xs = longEdges(flat, 6)
        .filter(([p, q]) => p[0] === q[0])
        .map(([p]) => p[0])
        .sort((a, b) => a - b);
      // From the left, the two edges of the isolated alif, then the four edges of lam and alif.
      expect(xs).to.have.length(6);
      const circle = new GraphicsContext(fonts),
        guide = new GraphicsContext(fonts);
      SVGToolKit.fillBentText(circle, dotless, size, text, (-side * Math.PI) / 2, radius, side);
      SVGToolKit.fillTextAlong(guide, dotless, size, text, -3, (x) => {
        const angle = (side * x) / radius;
        return {
          at: [side * radius * Math.sin(angle), side * radius * (1 - Math.cos(angle))],
          along: [Math.cos(angle), Math.sin(angle)],
        };
      });
      for (const ctx of [circle, guide]) {
        for (const group of [xs.slice(0, 2), xs.slice(2)]) {
          const angle = (side * (group[0] + group.at(-1)!)) / (2 * radius);
          const tx = Math.cos(angle),
            ty = Math.sin(angle);
          const walls = longEdges(ctx, 6).filter(([p, q]) => Math.abs((p[0] - q[0]) * tx + (p[1] - q[1]) * ty) < 0.003);
          expect(walls).to.have.length(group.length);
          const places = walls.map(([p]) => p[0] * tx + p[1] * ty).sort((a, b) => a - b);
          for (let i = 1; i < group.length; i++)
            expect(places[i] - places[i - 1]).to.be.closeTo(group[i] - group[i - 1], 0.003);
        }
      }
    },
  );

  it.each(['العيوق', 'اليمانية', 'الشامية', 'الواقع', 'المرزم'])(
    'bends the joins in %s without sharp turns',
    (text) => {
      const radius = 20;
      for (const side of [-1, 1] as const) {
        const ctx = new GraphicsContext(fonts);
        SVGToolKit.fillBentText(ctx, dotless, 12, text, 0, radius, side);
        let arcs = 0;
        // The font has quadratic curves. Only bent horizontal edges produce cubics.
        svgpath(labelPath(ctx)).iterate((segment, _, x, y) => {
          if (segment[0] !== 'C') return;
          const [, x1, y1, x2, y2, x3, y3] = segment;
          const chord = Math.hypot(x3 - x, y3 - y);
          if (!chord) return;
          // Compare the distance from the midpoint to the chord with that of the guide.
          // Allow for the straight feet of stems and rounding in the SVG.
          const mx = (3 / 8) * (x1 + x2 - x - x3);
          const my = (3 / 8) * (y1 + y2 - y - y3);
          const depth = Math.abs(mx * (y3 - y) - my * (x3 - x)) / chord;
          const guideDepth = radius - Math.sqrt(radius * radius - (chord * chord) / 4);
          expect(depth).to.be.below(5 * guideDepth + 0.002);
          arcs++;
        });
        expect(arcs).to.be.greaterThan(0);
      }
    },
  );

  it('keeps the bars of qāf and wāw attached to their bowls in العيوق', () => {
    const text = 'العيوق';
    const flat = new GraphicsContext(fonts);
    SVGToolKit.fillTextAlong(flat, dotless, 12, text, 0, (x) => ({ at: [x, 0], along: [1, 0] }));
    const original = labelPath(flat).split('M');
    for (const side of [-1, 1] as const) {
      const ctx = new GraphicsContext(fonts);
      SVGToolKit.fillBentText(ctx, dotless, 12, text, 0, 20, side);
      const bent = labelPath(ctx).split('M');
      // The first three contours are the qāf bowl, its terminal and the wāw bowl.
      for (const i of [1, 3]) expectRigid(contourPoints(original[i]), contourPoints(bent[i]));
    }
  });

  it('curves the join in الواقع all the way to the bowl of qāf', () => {
    const text = 'الواقع';
    const [ain] = shapeText(dotless, text, 12).glyphs();
    const contours = ain.outline.filter(({ type }) => type === 'M').length;
    for (const side of [-1, 1] as const) {
      const ctx = new GraphicsContext(fonts);
      SVGToolKit.fillBentText(ctx, dotless, 12, text, 0, 20, side);
      const qaf = labelPath(ctx).split('M')[contours + 1];
      // After the short upright, the top edge should keep curving until the
      // first quadratic of the bowl. A straight section here leaves a bump.
      const join = qaf.slice(0, qaf.indexOf('Q'));
      expect(join.match(/[LC]/g)?.at(-1)).to.equal('C');
    }
  });

  it.each(['الرامح', 'اليمانية', 'الشامية'])('keeps coincident points on separate contours together in %s', (text) => {
    const draw = (bend: number) => {
      const ctx = new GraphicsContext(fonts);
      SVGToolKit.fillTextAlong(ctx, dotless, 12, text, -3, (x) => {
        const angle = (bend * x) / 24;
        return {
          at: bend ? [(24 * Math.sin(angle)) / bend, (24 * (1 - Math.cos(angle))) / bend] : [x, 0],
          along: [Math.cos(angle), Math.sin(angle)],
        };
      });
      const ends: { x: number; y: number; contour: number }[] = [];
      let contour = 0;
      svgpath(labelPath(ctx)).iterate((segment) => {
        if (segment[0] === 'Z') return;
        if (segment[0] === 'M') contour++;
        const xy = segment.slice(1) as number[];
        ends.push({ x: xy.at(-2)!, y: xy.at(-1)!, contour });
      });
      return ends;
    };
    const flat = draw(0),
      bent = draw(1);
    expect(bent).to.have.length(flat.length);
    const heights = new Set<number>();
    for (const [i, p] of flat.entries()) {
      for (let j = 0; j < i; j++) {
        const q = flat[j];
        if (p.contour !== q.contour && p.x === q.x && p.y === q.y) {
          heights.add(p.y);
          expect(bent[i].x).to.be.closeTo(bent[j].x, 0.002);
          expect(bent[i].y).to.be.closeTo(bent[j].y, 0.002);
        }
      }
    }
    expect(heights.size).to.be.at.least(2);
  });

  it('rotates both mīm bowls of المرزم intact, including their counters', () => {
    const contours = (curvature: number) => {
      const ctx = new GraphicsContext(fonts);
      SVGToolKit.fillTextAlong(ctx, dotless, 12, 'المرزم', -3, (x) => {
        const a = x * curvature;
        return {
          at: curvature ? [Math.sin(a) / curvature, (1 - Math.cos(a)) / curvature] : [x, 0],
          along: [Math.cos(a), Math.sin(a)],
        };
      });
      return labelPath(ctx)
        .split('M')
        .filter((d) => d.includes('Q') && !/[LC]/.test(d))
        .map(contourPoints);
    };
    const flat = contours(0);
    expect(flat).to.have.length(4);
    for (const k of [1 / 16, -1 / 16]) {
      const bent = contours(k);
      expect(bent).to.have.length(4);
      flat.forEach((points, i) => expectRigid(points, bent[i]));
    }
  });

  it('keeps the three single-line stems of لله parallel and equally spaced', () => {
    const draw = (circular: boolean) => {
      const ctx = new GraphicsContext(fonts);
      const face = fontFor(fonts, 'Astrolabe Single Line')!;
      if (circular) SVGToolKit.fillBentText(ctx, face, 20, 'لله', -Math.PI / 2, 20, 1);
      else SVGToolKit.fillTextAlong(ctx, face, 20, 'لله', 0, (x) => ({ at: [x, 0], along: [1, 0] }));
      return longEdges(ctx, 6).filter(([p, q]) => Math.abs(p[1] - q[1]) > 6);
    };
    const flat = draw(false),
      bent = draw(true);
    expect(flat).to.have.length(3);
    expectRigid(flat.flat(), bent.flat());
  });

  it('fillBentText bends marks with their base in left-to-right text', () => {
    // In left-to-right text, a mark follows its base, like the grave accent on Ọ̀ in the Yoruba word Ọ̀yọ́.
    const mada = { primary: new FontFace('Mada', readFileSync(`${ROOT}/assets/fonts/mada/Mada.ttf`)), fallbacks: [] };
    const grave = String.fromCodePoint(0x300);
    const letter = `Ọ${grave}`;
    const bend = (text: string) => {
      const ctx = new GraphicsContext(fonts);
      // Align the first letter with its position in isolation.
      const turn = (shapeText(mada, text, 20).width - shapeText(mada, letter, 20).width) / 2 / 30;
      SVGToolKit.fillBentText(ctx, mada, 20, text, -Math.PI / 2 + turn, 30, 1);
      return outlinePoints(ctx);
    };
    const alone = bend(letter);
    const inWord = bend(`${letter}yọ${String.fromCodePoint(0x301)}`).slice(0, alone.length);
    expectRigid(alone, inWord);
  });
});
