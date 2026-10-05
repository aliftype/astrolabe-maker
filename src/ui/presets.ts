import type { Astrolabe } from '../Astrolabe.ts';
import type { AstrolabeExample } from '../generator/config/AstrolabeExample.ts';

export function applyAstrolabeExample(astrolabe: Astrolabe, example: AstrolabeExample): void {
  astrolabe.showThrone = example.showThrone;
  astrolabe.shapeOption = example.shapeOption;
  astrolabe.zodiacSymbols = example.zodiacSymbols;
  astrolabe.showRegistrationMarks = example.showRegistration;
  astrolabe.frontPrintOption = example.printOption;
  astrolabe.showHorizonPlate = example.showHorizonPlate;
  astrolabe.showTimeCorrection = example.printTimeCorrection;
  astrolabe.hourMarkings = example.hourMarkings;
  // Java stores this as the almucantar interval, but its front panel then selects it as an
  // index in the altitude interval list, and that sets the degree interval from it.
  astrolabe.setDegreeInterval(example.almucantarInterval);
  astrolabe.showAzimuthLines = example.showAzimuth;
  astrolabe.showTwilightLines = example.showTwilight;
  astrolabe.showAllTwilightLines = example.showAllTwilight;
  astrolabe.degreeScaleType = example.degreeScaleType;
  astrolabe.showUnequalHoursLines = example.showUnequalHours;
  astrolabe.showHousesofHeavenLines = example.showHouses;
  astrolabe.showLunarMansions = example.showMansions;
  astrolabe.showCosine = example.showCosine;
  astrolabe.use100 = example.use100;
  astrolabe.gridPerDegree = example.gridPerDegree;
  astrolabe.showRadials = example.showRadials;
  astrolabe.showArcs = example.showArcs;
  astrolabe.showObliqityArc = example.showObliqityArc;
  astrolabe.topLeft = example.backTopLeft;
  astrolabe.topRight = example.backTopRight;
  astrolabe.bottomLeft = example.backBottomLeft;
  astrolabe.bottomRight = example.backBottomRight;
  astrolabe.reteType = example.reteType;
  astrolabe.showCotangentScale = example.showCotangent;
  astrolabe.concentricCalendar = example.concentricCalendar;
  astrolabe.showEquationOfTime = example.showEot;
}
