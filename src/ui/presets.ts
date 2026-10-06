import { Astrolabe } from '../astrolabe.ts';
import type { AstrolabeExample } from '../config/astrolabe-example.ts';

export function applyAstrolabeExample(astrolabe: Astrolabe, example: AstrolabeExample): void {
  astrolabe.showThrone = example.showThrone;
  astrolabe.shapeOption = Astrolabe.SHAPEOPTIONS[example.shapeOption][0];
  astrolabe.zodiacSymbols = example.zodiacSymbols;
  astrolabe.showRegistrationMarks = example.showRegistration;
  astrolabe.frontPrintOption = Astrolabe.SHOWOPTIONS[example.printOption][0];
  astrolabe.showHorizonPlate = example.showHorizonPlate;
  astrolabe.showTimeCorrection = example.printTimeCorrection;
  astrolabe.hourMarkings = Astrolabe.HOUROPTIONS[example.hourMarkings][0];
  // Java stores this as the almucantar interval, but its front panel then selects it as an
  // index in the altitude interval list, and that sets the degree interval from it.
  astrolabe.setDegreeInterval(Astrolabe.ALTITUDEINTERVALOPTIONS[example.almucantarInterval][0]);
  astrolabe.showAzimuthLines = example.showAzimuth;
  astrolabe.showTwilightLines = example.showTwilight;
  astrolabe.showAllTwilightLines = example.showAllTwilight;
  astrolabe.degreeScaleType = Astrolabe.DEGREESCALEOPTIONS[example.degreeScaleType][0];
  astrolabe.showUnequalHoursLines = example.showUnequalHours;
  astrolabe.showHousesofHeavenLines = example.showHouses;
  astrolabe.showLunarMansions = example.showMansions;
  astrolabe.showCosine = example.showCosine;
  astrolabe.use100 = example.use100;
  astrolabe.gridPerDegree = example.gridPerDegree;
  astrolabe.showRadials = example.showRadials;
  astrolabe.showArcs = example.showArcs;
  astrolabe.showObliqityArc = example.showObliqityArc;
  astrolabe.topLeft = Astrolabe.TOPLEFTOPTIONS[example.backTopLeft][0];
  astrolabe.topRight = Astrolabe.TOPRIGHTOPTIONS[example.backTopRight][0];
  astrolabe.bottomLeft = Astrolabe.BOTTOMLEFTOPTIONS[example.backBottomLeft][0];
  astrolabe.bottomRight = Astrolabe.BOTTOMRIGHTOPTIONS[example.backBottomRight][0];
  astrolabe.reteType = Astrolabe.RETEOPTIONS[example.reteType][0];
  astrolabe.showCotangentScale = example.showCotangent;
  astrolabe.concentricCalendar = example.concentricCalendar;
  astrolabe.showEquationOfTime = example.showEot;
}
