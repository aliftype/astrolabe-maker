/**
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/SineGrid.java
 */

import { Astrolabe } from '../../../Astrolabe.ts';
import * as AstroMath from '../../../math/AstroMath.ts';
import { toRadians } from '../../../math/AstroMath.ts';
import type { GraphicsContext } from './util/GraphicsContext.ts';

export class SineGrid {
  private myAstrolabe: Astrolabe = new Astrolabe();

  /**
   * computes and draws the Sin/Cos scale on the first quarter (top left)
   *
   */
  buildSineGrid(ctx: GraphicsContext): void {
    let myX: number;
    let myY: number; // X/Y Coordinates
    let i: number;

    //compute size of arc that contains the scale and draw it
    // note eventually this will be done by looking at what rings are drawn and figuring
    // the remaining radius
    const radius = this.myAstrolabe.materRadius - 67;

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
    if (this.myAstrolabe.gridPerDegree) {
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
      if (this.myAstrolabe.use100) {
        step = radius / 50.0;
        divisions = 50;
      }
      for (i = 0; i <= divisions; i++) {
        if (i > 0 && i % 5 === 0) {
          myY = step * i;
          ctx.beginPath();
          ctx.moveTo(0, -myY);
          ctx.lineTo(2, -myY);
          ctx.stroke();
        }
      }
    } else {
      let step = radius / 60.0;
      let divisions = 60;
      if (this.myAstrolabe.use100) {
        step = radius / 50.0;
        divisions = 50;
      }

      for (i = 0; i <= divisions; i++) {
        myY = step * i;
        myX = Math.sqrt(radius * radius - myY * myY); // from circle eq
        ctx.beginPath();
        if (i > 0 && i % 5 === 0) {
          ctx.setLineDash([2, 2]); //dash every 5th line
        } else {
          ctx.setLineDash([]);
        }
        ctx.moveTo(0, -myY);
        ctx.lineTo(-myX, -myY);
        ctx.stroke();
      }
    }

    // ================ Draw Cos Scale =================
    if (this.myAstrolabe.showCosine) {
      if (this.myAstrolabe.gridPerDegree) {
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
        if (this.myAstrolabe.use100) {
          step = radius / 50.0;
          divisions = 50;
        }
        for (i = 0; i <= divisions; i++) {
          if (i > 0 && i % 5 === 0) {
            myX = step * i;
            ctx.beginPath();
            ctx.moveTo(-myX, 0);
            ctx.lineTo(-myX, 2);
            ctx.stroke();
          }
        }
      } else {
        let step = radius / 60.0;
        let divisions = 60;
        if (this.myAstrolabe.use100) {
          step = radius / 50.0;
          divisions = 50;
        }

        for (i = 0; i <= divisions; i++) {
          myX = step * i;
          myY = Math.sqrt(radius * radius - myX * myX); // from circle eq
          ctx.beginPath();
          if (i > 0 && i % 5 === 0) {
            ctx.setLineDash([2, 2]); //dash every 5th line
          } else {
            ctx.setLineDash([]);
          }
          ctx.moveTo(-myX, 0);
          ctx.lineTo(-myX, -myY);
          ctx.stroke();
        }
      }
    }
    ctx.setLineDash([]);

    // ================ Draw Radials =================
    if (this.myAstrolabe.showRadials) {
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
    if (this.myAstrolabe.showArcs) {
      for (let j = 1; j < 9; j++) {
        const angleR = toRadians(j * 10.0);
        const r = Math.sin(angleR) * radius;
        ctx.beginPath();
        ctx.arc(0, 0, r, toRadians(-90), toRadians(-180), true);
        ctx.stroke();
      }
    }

    // ================ Draw Obliqity =================
    if (this.myAstrolabe.showObliqityArc) {
      const obl = AstroMath.obliquity(AstroMath.getT(this.myAstrolabe.epochYear));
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

  constructor(myAstrolabe: Astrolabe) {
    this.myAstrolabe = myAstrolabe;
  }
}
