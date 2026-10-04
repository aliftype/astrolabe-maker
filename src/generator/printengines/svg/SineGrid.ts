/**
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/SineGrid.java
 */

import { Astrolabe } from '../../../Astrolabe.ts';
import * as AstroMath from '../../../math/AstroMath.ts';
import { toRadians } from '../../../math/AstroMath.ts';
import type { PostScript } from './util/PostScript.ts';

export class SineGrid {
  private myAstrolabe: Astrolabe = new Astrolabe();

  /**
   * computes and draws the Sin/Cos scale on the first quarter (top left)
   *
   */
  buildSineGrid(ps: PostScript): void {
    let myX: number;
    let myY: number; // X/Y Coordinates
    let i: number;

    //compute size of arc that contains the scale and draw it
    // note eventually this will be done by looking at what rings are drawn and figuring
    // the remaining radius
    const radius = this.myAstrolabe.materRadius - 67;

    //Print outline of scale

    // ================ Draw Sin/Cos Scale =================
    ps.newPath();
    ps.moveTo(0, 0);
    ps.lineTo(0, radius);
    ps.arc(0, 0, radius, 90, 180);
    ps.lineTo(0, 0);
    ps.stroke();

    // By default we show just the Sine Scale
    // ================ Draw Sin Scale =================
    if (this.myAstrolabe.gridPerDegree) {
      // draw by degree
      for (let j = 1; j < 90; j++) {
        const angleR = toRadians(j);
        const x = Math.sin(angleR) * radius;
        const y = Math.cos(angleR) * radius;
        ps.newPath();
        ps.moveTo(0, y);
        ps.lineTo(-x, y);
        ps.stroke();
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
          ps.newPath();
          ps.moveTo(0, myY);
          ps.lineTo(2, myY);
          ps.stroke();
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
        ps.newPath();
        if (i > 0 && i % 5 === 0) {
          ps.setDash([2, 2], 0); //dash every 5th line
        } else {
          ps.setDash([], 0);
        }
        ps.moveTo(0, myY);
        ps.lineTo(-myX, myY);
        ps.stroke();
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
          ps.newPath();
          ps.moveTo(-x, 0);
          ps.lineTo(-x, y);
          ps.stroke();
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
            ps.newPath();
            ps.moveTo(-myX, 0);
            ps.lineTo(-myX, -2);
            ps.stroke();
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
          ps.newPath();
          if (i > 0 && i % 5 === 0) {
            ps.setDash([2, 2], 0); //dash every 5th line
          } else {
            ps.setDash([], 0);
          }
          ps.moveTo(-myX, 0);
          ps.lineTo(-myX, myY);
          ps.stroke();
        }
      }
    }
    ps.setDash([], 0);

    // ================ Draw Radials =================
    if (this.myAstrolabe.showRadials) {
      for (let j = 1; j < 6; j++) {
        const angleR = toRadians(j * 15.0);
        const x = Math.sin(angleR) * radius;
        const y = Math.cos(angleR) * radius;
        ps.newPath();
        ps.moveTo(0, 0);
        ps.lineTo(-x, y);
        ps.stroke();
      }
    }

    // ================ Draw Arcs =================
    if (this.myAstrolabe.showArcs) {
      for (let j = 1; j < 9; j++) {
        const angleR = toRadians(j * 10.0);
        const r = Math.sin(angleR) * radius;
        ps.newPath();
        ps.arc(0, 0, r, 90, 180);
        ps.stroke();
      }
    }

    // ================ Draw Obliqity =================
    if (this.myAstrolabe.showObliqityArc) {
      const obl = AstroMath.obliquity(AstroMath.getT(this.myAstrolabe.epochYear));
      const angleR = toRadians(obl);
      const r = Math.sin(angleR) * radius;
      ps.newPath();
      ps.setDash([3, 3], 0);
      ps.arc(0, 0, r, 90, 180);
      ps.stroke();
      ps.setDash([], 0);
    }

    // todo: Need to add the scales to the axis
    // ================ End Sin/Cos Scale =================
  }

  constructor(myAstrolabe: Astrolabe) {
    this.myAstrolabe = myAstrolabe;
  }
}
