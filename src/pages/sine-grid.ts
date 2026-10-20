/**
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/SineGrid.java
 */

import { Astrolabe } from '../astrolabe.ts';
import * as AstroMath from '../math/astro-math.ts';
import { toRadians } from '../math/astro-math.ts';
import type { GraphicsContext } from '../graphics/graphics-context.ts';

/**
 * computes and draws the Sin/Cos scale on the first quarter (top left)
 */
export function buildSineGrid(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  let i: number;

  //compute size of arc that contains the scale and draw it
  // note eventually this will be done by looking at what rings are drawn and figuring
  // the remaining radius
  const radius = astrolabe.backInnerRadius;

  //Print outline of scale

  // ================ Draw Sin/Cos Scale =================
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -radius);
  ctx.arc(0, 0, radius, toRadians(-90), toRadians(-180), true);
  ctx.closePath();
  ctx.stroke();

  // By default we show just the Sine Scale
  // ================ Draw Sin Scale =================
  if (astrolabe.gridPerDegree) {
    // draw by degree
    for (let j = 1; j < 90; j++) {
      const angleR = toRadians(j);
      const x = Math.sin(angleR) * radius;
      const y = Math.cos(angleR) * radius;
      ctx.beginPath();
      ctx.moveTo(0, -y);
      ctx.lineTo(-x, -y);
      ctx.stroke();
    }
    // mark sine divisions
    let step = radius / 60.0;
    let divisions = 60;
    if (astrolabe.use100) {
      step = radius / 50.0;
      divisions = 50;
    }
    for (i = 0; i <= divisions; i++) {
      if (i > 0 && i % 5 === 0) {
        const y = step * i;
        ctx.beginPath();
        ctx.moveTo(0, -y);
        ctx.lineTo(2, -y);
        ctx.stroke();
      }
    }
  } else {
    let step = radius / 60.0;
    let divisions = 60;
    if (astrolabe.use100) {
      step = radius / 50.0;
      divisions = 50;
    }

    for (i = 0; i <= divisions; i++) {
      const y = step * i;
      const x = Math.sqrt(radius * radius - y * y); // from circle eq
      ctx.beginPath();
      if (i > 0 && i % 5 === 0) {
        ctx.setLineDash([2, 2]); //dash every 5th line
      } else {
        ctx.setLineDash([]);
      }
      ctx.moveTo(0, -y);
      ctx.lineTo(-x, -y);
      ctx.stroke();
    }
  }

  // ================ Draw Cos Scale =================
  if (astrolabe.showCosine) {
    if (astrolabe.gridPerDegree) {
      // draw by degree
      for (let j = 1; j < 90; j++) {
        const angleR = toRadians(j);
        const x = Math.sin(angleR) * radius;
        const y = Math.cos(angleR) * radius;
        ctx.beginPath();
        ctx.moveTo(-x, 0);
        ctx.lineTo(-x, -y);
        ctx.stroke();
      }
      // mark cosine divisions
      let step = radius / 60.0;
      let divisions = 60;
      if (astrolabe.use100) {
        step = radius / 50.0;
        divisions = 50;
      }
      for (i = 0; i <= divisions; i++) {
        if (i > 0 && i % 5 === 0) {
          const x = step * i;
          ctx.beginPath();
          ctx.moveTo(-x, 0);
          ctx.lineTo(-x, 2);
          ctx.stroke();
        }
      }
    } else {
      let step = radius / 60.0;
      let divisions = 60;
      if (astrolabe.use100) {
        step = radius / 50.0;
        divisions = 50;
      }

      for (i = 0; i <= divisions; i++) {
        const x = step * i;
        const y = Math.sqrt(radius * radius - x * x); // from circle eq
        ctx.beginPath();
        if (i > 0 && i % 5 === 0) {
          ctx.setLineDash([2, 2]); //dash every 5th line
        } else {
          ctx.setLineDash([]);
        }
        ctx.moveTo(-x, 0);
        ctx.lineTo(-x, -y);
        ctx.stroke();
      }
    }
  }
  ctx.setLineDash([]);

  // ================ Draw Radials =================
  if (astrolabe.showRadials) {
    for (let j = 1; j < 6; j++) {
      const angleR = toRadians(j * 15.0);
      const x = Math.sin(angleR) * radius;
      const y = Math.cos(angleR) * radius;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-x, -y);
      ctx.stroke();
    }
  }

  // ================ Draw Arcs =================
  if (astrolabe.showArcs) {
    for (let j = 1; j < 9; j++) {
      const angleR = toRadians(j * 10.0);
      const r = Math.sin(angleR) * radius;
      ctx.beginPath();
      ctx.arc(0, 0, r, toRadians(-90), toRadians(-180), true);
      ctx.stroke();
    }
  }

  // ================ Draw Obliqity =================
  if (astrolabe.showObliqityArc) {
    const obl = AstroMath.obliquity(AstroMath.getT(astrolabe.epochYear));
    const angleR = toRadians(obl);
    const r = Math.sin(angleR) * radius;
    ctx.beginPath();
    ctx.setLineDash([3, 3]);
    ctx.arc(0, 0, r, toRadians(-90), toRadians(-180), true);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // todo: Need to add the scales to the axis
  // ================ End Sin/Cos Scale =================
}
