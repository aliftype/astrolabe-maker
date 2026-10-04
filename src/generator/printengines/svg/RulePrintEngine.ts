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
import { PostScript } from './util/PostScript.ts';

export class RulePrintEngine {
  private myAstrolabe: Astrolabe = new Astrolabe();
  private font: Font;
  private ps: PostScript;

  constructor(font: Font) {
    this.font = font;
    this.ps = new PostScript(font);
  }

  /**
   * Draws a single Rule
   *
   * @param   scale    Is the scale wanted?
   *
   */
  private buildSingleRule(scale: boolean, showLabel: boolean): void {
    const ps = this.ps;
    const ruleLength = this.myAstrolabe.innerLimbRadius + 8;

    // ==================== Create Single Rule ====================

    // draw right rule
    // Draw rule
    ps.newPath();
    ps.moveTo(0, 25);
    ps.lineTo(ruleLength - 30, 25);
    ps.lineTo(ruleLength, 5);
    ps.lineTo(ruleLength, 0);
    ps.lineTo(25, 0);
    ps.lineTo(25, 5);
    ps.lineTo(ruleLength, 5);
    ps.stroke();

    // draw rule pivot
    // Mark pivot
    ps.arc(0, 0, 25, 0, 360);
    ps.stroke();
    ps.arc(0, 0, 5, 0, 360);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-5, 0);
    ps.lineTo(5, 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, 5);
    ps.lineTo(0, -5);
    ps.stroke();

    if (scale) {
      // Mark rule
      this.markRule();
    }

    if (showLabel) {
      // label rule
      ps.newPath();
      ps.setFont(20);
      ps.moveTo(0, -55);
      ps.show('Single Rule');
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
    const ps = this.ps;
    const ruleLength = this.myAstrolabe.innerLimbRadius + 8;

    // ==================== Create Double Rule ====================

    // draw left rule
    ps.newPath();
    ps.moveTo(0, -25);
    ps.lineTo(-(ruleLength - 30), -25);
    ps.lineTo(-ruleLength, -5);
    ps.lineTo(-ruleLength, 0);
    ps.lineTo(-25, 0);
    ps.lineTo(-25, -5);
    ps.lineTo(-ruleLength, -5);
    ps.stroke();

    // draw right rule
    // Draw rule
    ps.newPath();
    ps.moveTo(0, 25);
    ps.lineTo(ruleLength - 30, 25);
    ps.lineTo(ruleLength, 5);
    ps.lineTo(ruleLength, 0);
    ps.lineTo(25, 0);
    ps.lineTo(25, 5);
    ps.lineTo(ruleLength, 5);
    ps.stroke();

    // draw rule pivot
    // Mark pivot
    ps.arc(0, 0, 25, 0, 360);
    ps.stroke();
    ps.arc(0, 0, 5, 0, 360);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-5, 0);
    ps.lineTo(5, 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, 5);
    ps.lineTo(0, -5);
    ps.stroke();

    if (scale) {
      // mark rule
      this.markRule();
    }

    if (showLabel) {
      // label rule
      ps.newPath();
      ps.setFont(20);
      ps.moveTo(0, -55);
      ps.show('Double Rule');
    }

    // ==================== End Create Double Rule ====================
  }

  private markRule(): void {
    const ps = this.ps;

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
      ps.newPath();
      ps.moveTo(r, 0);
      ps.lineTo(r, h);
      ps.stroke();
      if (label) {
        ps.newPath();
        ps.setFont(6);
        ps.moveTo(r - 5, 10);
        if (this.myAstrolabe.location.latHemisphere === 'S') {
          labelNum = -i; //invert scale if southern Hemisphere
        } else {
          labelNum = i;
        }
        ps.show(' ' + labelNum);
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
    const ps = this.ps;
    const ruleLength = this.myAstrolabe.materRadius - 5;

    // ==================== Create Alidade ====================

    // draw left Alidade
    ps.newPath();
    ps.moveTo(0, -25);
    ps.lineTo(-(ruleLength - 30), -25);
    ps.lineTo(-ruleLength, -5);
    ps.lineTo(-ruleLength, 0);
    ps.lineTo(-25, 0);
    ps.lineTo(-25, -5);
    ps.lineTo(-ruleLength, -5);
    ps.stroke();

    if (counterChange) {
      // draw right Alidade arm counterchanged
      // Draw rule
      ps.newPath();
      ps.moveTo(0, 25);
      ps.lineTo(ruleLength - 30, 25);
      ps.lineTo(ruleLength, 5);
      ps.lineTo(ruleLength, 0);
      ps.lineTo(25, 0);
      ps.lineTo(25, 5);
      ps.lineTo(ruleLength, 5);
      ps.stroke();
    } else {
      // do not counterchange the Alidade
      // Draw rule
      ps.newPath();
      ps.moveTo(0, -25);
      ps.lineTo(ruleLength - 30, -25);
      ps.lineTo(ruleLength, -5);
      ps.lineTo(ruleLength, 0);
      ps.lineTo(25, 0);
      ps.lineTo(25, -5);
      ps.lineTo(ruleLength, -5);
      ps.stroke();
    }

    // draw Alidade pivot
    // Mark pivot
    ps.arc(0, 0, 25, 0, 360);
    ps.stroke();
    ps.arc(0, 0, 5, 0, 360);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-5, 0);
    ps.lineTo(5, 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, 5);
    ps.lineTo(0, -5);
    ps.stroke();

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
          ps.newPath();
          ps.moveTo(r, 0);
          ps.lineTo(r, h);
          ps.stroke();

          if (label) {
            //todo, southern herishere?
            ps.newPath();
            ps.setFont(6);
            ps.moveTo(r - 5, 10);
            ps.show(' ' + i);
          }
        } else {
          ps.newPath();
          ps.moveTo(r, 0);
          ps.lineTo(r, -h);
          ps.stroke();

          if (label) {
            //todo, southern herishere?
            ps.newPath();
            ps.setFont(6);
            ps.moveTo(r - 5, -10);
            ps.show(' ' + i);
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
        ps.newPath();
        ps.moveTo(-r, 0);
        ps.lineTo(-r, -h);
        ps.stroke();

        if (label) {
          ps.newPath();
          ps.setFont(6);
          ps.moveTo(-(r + 5), -15);
          ps.show(' ' + i);
        }
      }
    }

    if (showLabel) {
      // label on the sheet
      ps.newPath();
      ps.setFont(20);
      ps.moveTo(0, -55);
      ps.show('Alidade');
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
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    // setup
    ps.setLineWidth(0.1);
    ps.gSave();
    ps.translate(306, 110);
    this.buildSingleRule(true, false);
    ps.gRestore();
    ps.gSave();
    ps.translate(306, 220);
    this.buildSingleRule(false, showLabel);
    ps.gRestore();
    ps.gSave();
    ps.translate(306, 330);
    this.buildDoubleRule(true, false);
    ps.gRestore();
    ps.gSave();
    ps.translate(306, 440);
    this.buildDoubleRule(false, showLabel);
    ps.gRestore();
    ps.gSave();
    ps.translate(306, 550);
    this.buildAlidade(true, false);
    ps.gRestore();
    ps.gSave();
    ps.translate(306, 660);
    this.buildAlidade(false, showLabel);
    ps.gRestore();

    return ps.toSVG();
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
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    // setup
    ps.setLineWidth(0.1);

    for (let i = 1; i <= 10; i++) {
      ps.gSave();
      ps.translate(306, i * 72);
      this.buildAlidade(counterChange, false);
      ps.gRestore();
    }

    return ps.toSVG();
  }

  /**
   * Draws a sheet of 10 rules
   *
   * @param   myAstrolabeIn    the astrolabe object
   * @param  counterChange   flag indicating whether or not to counterchange
   * @return  returns the svg code for drawing the rules and pointers
   *
   */
  buildRulesSheet(myAstrolabeIn: Astrolabe, counterChange: boolean): string {
    this.myAstrolabe = myAstrolabeIn;
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    // setup
    ps.setLineWidth(0.1);

    for (let i = 1; i <= 10; i++) {
      ps.gSave();
      ps.translate(306, i * 72);
      this.buildDoubleRule(counterChange, false);
      ps.gRestore();
    }

    return ps.toSVG();
  }
}
