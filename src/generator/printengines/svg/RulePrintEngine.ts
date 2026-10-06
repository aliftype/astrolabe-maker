/**
 * The Astrolabe Generator is free software; you can redistribute it
 * and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation; either version 3 of
 * the License, or(at your option) any later version.
 *
 * The Astrolabe Generator is distributed in the hope that it will be
 * useful, but WITHOUT ANY WARRANTY; without even the implied warranty
 * of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program; if not, write to the Free Software
 * Foundation, Inc., 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA.
 *
 * Copyright (c) 2017 Timothy J. Mitchell
 *
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/RulePrintEngine.java
 */

import { Astrolabe } from '../../../Astrolabe.ts';
import { toRadians } from '../../../math/AstroMath.ts';
import type { Font } from './util/Font.ts';
import { GraphicsContext, PAGE_HEIGHT } from './util/GraphicsContext.ts';
import * as SVGToolKit from './util/SVGToolKit.ts';

export class RulePrintEngine {
  private myAstrolabe: Astrolabe = new Astrolabe();
  private font: Font;
  private ctx: GraphicsContext;

  constructor(font: Font) {
    this.font = font;
    this.ctx = new GraphicsContext(font);
  }

  /**
   * Draws a single Rule
   *
   * @param   scale    Is the scale wanted?
   *
   */
  private buildSingleRule(scale: boolean, showLabel: boolean): void {
    const ctx = this.ctx;
    const ruleLength = this.myAstrolabe.innerLimbRadius + 8;

    // ==================== Create Single Rule ====================

    // draw right rule
    // Draw rule
    ctx.beginPath();
    ctx.moveTo(0, -25);
    ctx.lineTo(ruleLength - 30, -25);
    ctx.lineTo(ruleLength, -5);
    ctx.lineTo(ruleLength, 0);
    ctx.lineTo(25, 0);
    ctx.lineTo(25, -5);
    ctx.lineTo(ruleLength, -5);
    ctx.stroke();

    // draw rule pivot
    // Mark pivot
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(0, 5);
    ctx.stroke();

    if (scale) {
      // Mark rule
      this.markRule();
    }

    if (showLabel) {
      // label rule
      ctx.beginPath();
      ctx.font = '20px serif';
      ctx.fillText('Single Rule', 0, 55);
    }

    // ==================== End Create Single Rule ====================
  }

  /**
   * Draws a double Rule
   *
   * @param   scale    Is the scale wanted?
   *
   */
  private buildDoubleRule(scale: boolean, showLabel: boolean): void {
    const ctx = this.ctx;
    const ruleLength = this.myAstrolabe.innerLimbRadius + 8;

    // ==================== Create Double Rule ====================

    // draw left rule
    ctx.beginPath();
    ctx.moveTo(0, 25);
    ctx.lineTo(-(ruleLength - 30), 25);
    ctx.lineTo(-ruleLength, 5);
    ctx.lineTo(-ruleLength, 0);
    ctx.lineTo(-25, 0);
    ctx.lineTo(-25, 5);
    ctx.lineTo(-ruleLength, 5);
    ctx.stroke();

    // draw right rule
    // Draw rule
    ctx.beginPath();
    ctx.moveTo(0, -25);
    ctx.lineTo(ruleLength - 30, -25);
    ctx.lineTo(ruleLength, -5);
    ctx.lineTo(ruleLength, 0);
    ctx.lineTo(25, 0);
    ctx.lineTo(25, -5);
    ctx.lineTo(ruleLength, -5);
    ctx.stroke();

    // draw rule pivot
    // Mark pivot
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(0, 5);
    ctx.stroke();

    if (scale) {
      // mark rule
      this.markRule();
    }

    if (showLabel) {
      // label rule
      ctx.beginPath();
      ctx.font = '20px serif';
      ctx.fillText('Double Rule', 0, 55);
    }

    // ==================== End Create Double Rule ====================
  }

  private markRule(): void {
    const ctx = this.ctx;

    // mark rule
    let r: number;
    let h: number;
    let label: boolean;
    let labelNum: number;

    for (let i = -22; i <= 50; i++) {
      r = this.myAstrolabe.equatorRadius * Math.tan(toRadians((90 - i) / 2.0));
      if (i === 0 || i % 10 === 0) {
        h = 10;
        label = true;
      } else {
        h = 5;
        label = false;
      }
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.lineTo(r, -h);
      ctx.stroke();
      if (label) {
        ctx.beginPath();
        ctx.font = '6px serif';
        if (this.myAstrolabe.location.latHemisphere === 'S') {
          labelNum = -i; //invert scale if southern Hemisphere
        } else {
          labelNum = i;
        }
        ctx.fillText(' ' + SVGToolKit.formatNumber(labelNum), r - 5, -10);
      }
    }
  }

  /**
   * Draws the alidade
   *
   * @param   counterChange    Is the alidade counter-changed?
   *
   */
  private buildAlidade(counterChange: boolean, showLabel: boolean): void {
    const ctx = this.ctx;
    const ruleLength = this.myAstrolabe.materRadius - 5;

    // ==================== Create Alidade ====================

    // draw left Alidade
    ctx.beginPath();
    ctx.moveTo(0, 25);
    ctx.lineTo(-(ruleLength - 30), 25);
    ctx.lineTo(-ruleLength, 5);
    ctx.lineTo(-ruleLength, 0);
    ctx.lineTo(-25, 0);
    ctx.lineTo(-25, 5);
    ctx.lineTo(-ruleLength, 5);
    ctx.stroke();

    if (counterChange) {
      // draw right Alidade arm counterchanged
      // Draw rule
      ctx.beginPath();
      ctx.moveTo(0, -25);
      ctx.lineTo(ruleLength - 30, -25);
      ctx.lineTo(ruleLength, -5);
      ctx.lineTo(ruleLength, 0);
      ctx.lineTo(25, 0);
      ctx.lineTo(25, -5);
      ctx.lineTo(ruleLength, -5);
      ctx.stroke();
    } else {
      // do not counterchange the Alidade
      // Draw rule
      ctx.beginPath();
      ctx.moveTo(0, 25);
      ctx.lineTo(ruleLength - 30, 25);
      ctx.lineTo(ruleLength, 5);
      ctx.lineTo(ruleLength, 0);
      ctx.lineTo(25, 0);
      ctx.lineTo(25, 5);
      ctx.lineTo(ruleLength, 5);
      ctx.stroke();
    }

    // draw Alidade pivot
    // Mark pivot
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(0, 5);
    ctx.stroke();

    // Equation of time scale
    if (this.myAstrolabe.showEquationOfTime) {
      const outerlimit = this.myAstrolabe.materRadius - 80;
      const innerLimit = outerlimit / 4.0;
      let h = 0;
      let label = false;
      const scaling = (outerlimit - innerLimit) / 34.0;
      for (let i = -17; i < 17; i++) {
        if (i === 0 || i % 10 === 0) {
          h = 10;
          label = true;
        } else if (i % 5 === 0) {
          h = 7;
          label = true;
        } else {
          h = 5;
          label = false;
        }
        const r = (outerlimit + innerLimit) / 2.0 - i * scaling;
        if (counterChange) {
          ctx.beginPath();
          ctx.moveTo(r, 0);
          ctx.lineTo(r, -h);
          ctx.stroke();

          if (label) {
            //todo, southern herishere?
            ctx.beginPath();
            ctx.font = '6px serif';
            ctx.fillText(' ' + SVGToolKit.formatNumber(i), r - 5, -10);
          }
        } else {
          ctx.beginPath();
          ctx.moveTo(r, 0);
          ctx.lineTo(r, h);
          ctx.stroke();

          if (label) {
            //todo, southern herishere?
            ctx.beginPath();
            ctx.font = '6px serif';
            ctx.fillText(' ' + SVGToolKit.formatNumber(i), r - 5, 10);
          }
        }
      }
    }

    // reference scale for Sine Quadrant and unequal hours
    if (this.myAstrolabe.topLeft !== 0) {
      // mark the left arm with an arbitrary scale for reference
      const radius = this.myAstrolabe.materRadius - 67;
      const pivotRadius = 25;
      const scaleLength = radius - pivotRadius;
      const step = scaleLength / 60.0; // 60 divisions

      let h = 5;
      let label = false;

      for (let i = 0; i < 61; i++) {
        if (i === 0 || i % 5 === 0) {
          h = 10;
          label = true;
        } else {
          h = 5;
          label = false;
        }
        const r = pivotRadius + step * i;
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.lineTo(-r, h);
        ctx.stroke();

        if (label) {
          ctx.beginPath();
          ctx.font = '6px serif';
          ctx.fillText(' ' + SVGToolKit.formatNumber(i), -(r + 5), 15);
        }
      }
    }

    if (showLabel) {
      // label on the sheet
      ctx.beginPath();
      ctx.font = '20px serif';
      ctx.fillText('Alidade', 0, 55);
    }

    // ==================== End Create Alidade ====================
  }

  /**
   * Draws the alidade and rules
   *
   * @param   myAstrolabeIn    the astrolabe object
   * @param   showLabel       is the sheet labeled
   * @return  returns the svg code for drawing the rules and pointers
   *
   */
  createCombinedSheet(myAstrolabeIn: Astrolabe, showLabel: boolean): string {
    this.myAstrolabe = myAstrolabeIn;
    this.ctx = new GraphicsContext(this.font);
    const ctx = this.ctx;

    // setup
    ctx.lineWidth = 0.1;
    ctx.save();
    ctx.translate(306, 682);
    this.buildSingleRule(true, false);
    ctx.restore();
    ctx.save();
    ctx.translate(306, 572);
    this.buildSingleRule(false, showLabel);
    ctx.restore();
    ctx.save();
    ctx.translate(306, 462);
    this.buildDoubleRule(true, false);
    ctx.restore();
    ctx.save();
    ctx.translate(306, 352);
    this.buildDoubleRule(false, showLabel);
    ctx.restore();
    ctx.save();
    ctx.translate(306, 242);
    this.buildAlidade(true, false);
    ctx.restore();
    ctx.save();
    ctx.translate(306, 132);
    this.buildAlidade(false, showLabel);
    ctx.restore();

    return ctx.toSVG();
  }

  /**
   * Draws a sheet of ten alidades
   *
   * @param   myAstrolabeIn    the astrolabe object
   * @param  counterChange   flag indicating whether or not to counterchange
   * @return  returns the svg code for drawing the rules and pointers     *
   *
   */
  buildAlidadeSheet(myAstrolabeIn: Astrolabe, counterChange: boolean): string {
    this.myAstrolabe = myAstrolabeIn;
    this.ctx = new GraphicsContext(this.font);
    const ctx = this.ctx;

    // setup
    ctx.lineWidth = 0.1;

    for (let i = 1; i <= 10; i++) {
      ctx.save();
      ctx.translate(306, PAGE_HEIGHT - i * 72);
      this.buildAlidade(counterChange, false);
      ctx.restore();
    }

    return ctx.toSVG();
  }

  /**
   * Draws a sheet of 10 rules
   *
   * @param   myAstrolabeIn    the astrolabe object
   * @return  returns the svg code for drawing the rules and pointers
   *
   */
  buildRulesSheet(myAstrolabeIn: Astrolabe): string {
    this.myAstrolabe = myAstrolabeIn;
    this.ctx = new GraphicsContext(this.font);
    const ctx = this.ctx;

    // setup
    ctx.lineWidth = 0.1;

    for (let i = 1; i <= 10; i++) {
      ctx.save();
      ctx.translate(306, PAGE_HEIGHT - i * 72);
      this.buildDoubleRule(true, false);
      ctx.restore();
    }

    return ctx.toSVG();
  }
}
