import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { DRAWING_CONTROLS, INPUT_CONTROLS, LAYER_CONTROLS, SIGNATURE_LAYOUT_CONTROLS } from '../../src/ui/controls.ts';
import { PRESET_IDS } from '../../src/ui/presets.ts';
import {
  applySavedSettings,
  applySettings,
  collectSavedSettings,
  collectSettings,
  loadPreset,
  readSettingsFile,
} from '../../src/ui/settings.ts';

describe('Settings file format', () => {
  it('uses the inscription language for the default city after a reload', async () => {
    const preset = await loadPreset('preset-default');
    const a = new Astrolabe();
    applySavedSettings(a, null, preset);
    expect(a.location.locationName).to.equal('القاهرة، مصر');
    expect(collectSavedSettings(a, preset)).not.to.have.property('locationName');

    const restored = new Astrolabe();
    applySavedSettings(restored, { inscriptionLanguage: 'en' }, preset);
    expect(restored.location.locationName).to.equal('Cairo, Egypt');

    const imported = new Astrolabe();
    applySettings(imported, { inscriptionLanguage: 'ar', locationName: 'Cairo, Egypt', location: '300345N 0311459E' });
    expect(imported.location.locationName).to.equal('القاهرة، مصر');
  });

  it('keeps custom and blank names at the default coordinates', async () => {
    const preset = await loadPreset('preset-default');
    for (const locationName of ['Heliopolis', '']) {
      const a = new Astrolabe();
      applySavedSettings(a, { locationName }, preset);
      expect(a.location.locationName).to.equal(locationName);
    }
  });

  it('saves the signature number font and its fallbacks independently of scale numbers', async () => {
    const preset = await loadPreset('preset-default');
    const a = new Astrolabe();
    applySavedSettings(a, {}, preset);
    const scale = a.inscriptionFonts.ar.find((face) => face.family === 'numbers')!;
    const signature = a.inscriptionFonts.ar.find((face) => face.family === 'signature-numbers')!;
    signature.featureSettings = "'tnum'";
    a.inscriptionFonts.ar.push({ ...signature, source: 'Nimbus Roman', featureSettings: 'normal' });
    const saved = new Astrolabe();
    applySavedSettings(saved, collectSavedSettings(a, preset), preset);
    const file = new Astrolabe();
    applySettings(file, readSettingsFile(collectSettings(a)).settings);
    for (const copy of [saved, file]) {
      expect(copy.inscriptionFonts.ar).to.deep.equal(a.inscriptionFonts.ar);
      expect(copy.inscriptionFonts.ar.find((face) => face.family === 'numbers')).to.deep.equal(scale);
    }
  });

  it('defaults missing signature number fonts to the saved scale font', () => {
    const a = new Astrolabe();
    const fonts = a.inscriptionFonts.ar.filter((face) => face.family !== 'signature-numbers');
    applySettings(a, { arFonts: fonts });
    const scale = a.inscriptionFonts.ar.find((face) => face.family === 'numbers')!;
    const signature = a.inscriptionFonts.ar.find((face) => face.family === 'signature-numbers')!;
    expect(signature).to.deep.equal({ ...scale, family: 'signature-numbers' });
    scale.source = 'Nimbus Roman';
    expect(signature.source).to.equal('Astrolabe');
  });

  it.each(['preset-simplified-arabic', 'preset-simplified-english'] as const)(
    'switches to one engraved plate and a separate limb for %s',
    async (id) => {
      const a = new Astrolabe().withSettings({ plateMode: 'set', showHorizonPlate: true, reteType: 'modern' });
      applySettings(a, (await loadPreset(id)).settings);
      expect(a.plateMode).to.equal('one');
      expect(a.hasSeparatePlate).to.equal(false);
      expect(a.reteForm).to.equal('traditional-simple');
      expect(a.hasSeparateLimb).to.equal(true);
    },
  );

  it('remembers the engraved plate while a set of removable plates is in use', () => {
    const a = new Astrolabe();
    applySettings(a, { womb: 'plate', layerThicknesses: { plate: 1.2 } });
    const womb = INPUT_CONTROLS.find((control) => control.key === 'womb')!;
    const thickness = LAYER_CONTROLS.find((control) => control.key === 'plate')!;
    if (womb.kind !== 'select') throw new Error('Missing womb options');
    expect(a.hasSeparatePlate).to.equal(false);
    expect(thickness.enabled!(a)).to.equal(false);
    expect(thickness.sameAs!.enabled!(a)).to.equal(false);
    a.plateMode = 'set';
    const copy = new Astrolabe();
    applySettings(copy, collectSettings(a).settings);
    expect(womb.optionEnabled!(copy, 'plate')).to.equal(false);
    expect(copy.hasSeparatePlate).to.equal(true);
    expect(thickness.enabled!(copy)).to.equal(true);
    copy.plateMode = 'one';
    expect(womb.optionEnabled!(copy, 'plate')).to.equal(true);
    expect(copy.hasSeparatePlate).to.equal(false);
    expect(copy.layerThicknesses.plate).to.equal(1.2);
  });

  it('restores the app sizes without changing independent layer and sight settings', async () => {
    const preset = await loadPreset('preset-default');
    const a = new Astrolabe();
    applySavedSettings(a, {}, preset);
    const sizes = {
      materDiameter: 200,
      pinDiameter: 5,
      materialThickness: 3,
      clearance: 0,
      sheetWidth: 900,
      rightSightHoleDiameter: 3,
      signatureFontSize: 125,
      signatureOffsetPercent: 0,
    };
    const independent = { layerThicknesses: { plate: 1.2 }, hasSameSightHoles: false, leftSightHoleDiameter: 1.5 };
    applySettings(a, { ...sizes, ...independent });
    for (const control of INPUT_CONTROLS) {
      if (control.kind === 'number' && control.defaultValue) control.set(a, control.defaultValue(a));
    }
    expect(collectSavedSettings(a, preset)).to.deep.equal({ preset: preset.id, ...independent });
  });

  it('keeps the default signature offset tied to the back scales after a reset and reload', async () => {
    const preset = await loadPreset('preset-default');
    const a = new Astrolabe();
    applySavedSettings(a, { signatureOffsetPercent: 0 }, preset);
    a.showCotangentScale = !a.showCotangentScale;
    expect(a.signatureOffset).to.equal(0);
    const [, offset] = SIGNATURE_LAYOUT_CONTROLS;
    offset.set(a, offset.defaultValue!(a));
    const expected = (11 / (2 * (a.shadowSquareRadius - 11))) * 100;
    expect(a.signatureOffset).to.equal(expected);

    const file = new Astrolabe();
    applySettings(file, collectSettings(a).settings);
    const saved = new Astrolabe();
    applySavedSettings(saved, collectSavedSettings(a, preset), preset);
    for (const copy of [file, saved]) {
      expect(copy.signatureOffset).to.equal(expected);
      copy.showCotangentScale = !copy.showCotangentScale;
      expect(copy.signatureOffset).to.equal(copy.defaultSignatureOffset).and.not.equal(expected);
    }
  });

  it('keeps the mater diameter when changing shape, saving a file and reopening the app', async () => {
    const preset = await loadPreset('preset-default');
    const a = new Astrolabe();
    applySavedSettings(a, {}, preset);
    expect(a.materDiameter).to.equal(180);
    a.shapeOption = 'octagonal';
    expect(a.materDiameter).to.equal(180);
    applySettings(a, { materDiameter: 720.5 });
    const restored = new Astrolabe();
    applySavedSettings(restored, collectSavedSettings(a, preset), preset);
    expect(restored.materDiameter).to.equal(720.5);
    const copy = new Astrolabe();
    applySettings(copy, readSettingsFile(collectSettings(a)).settings);
    for (const value of [0, -1, Infinity, NaN, '250']) applySettings(copy, { materDiameter: value });
    expect(copy.materDiameter).to.equal(720.5);
    expect(copy.drawingScale).to.equal(a.drawingScale);
  });

  it('keeps only independent layer thicknesses in the file and browser settings', async () => {
    const a = new Astrolabe();
    const plate = LAYER_CONTROLS.find(({ key }) => key === 'plate')!;
    const rete = LAYER_CONTROLS.find(({ key }) => key === 'rete')!;
    a.materialThickness = 2;
    plate.sameAs!.set(a, false);
    expect(plate.get(a)).to.equal(2);
    plate.set(a, 1.2);
    a.materialThickness = 3;
    expect(plate.get(a)).to.equal(1.2);
    expect(rete.get(a)).to.equal(3);

    const file = readSettingsFile(JSON.parse(JSON.stringify(collectSettings(a))));
    expect(file.settings.layerThicknesses).to.deep.equal({ plate: 1.2 });
    const preset = await loadPreset('preset-default');
    const saved = collectSavedSettings(a, preset);
    plate.sameAs!.set(a, true);
    expect(plate.get(a)).to.equal(3);
    expect(collectSavedSettings(a, preset)).not.to.have.property('layerThicknesses');
    const restored = new Astrolabe();
    applySavedSettings(restored, saved, preset);
    expect(restored.layerThicknesses).to.deep.equal({ plate: 1.2 });
    applySettings(a, file.settings);
    expect(plate.get(a)).to.equal(1.2);
    expect(rete.get(a)).to.equal(3);
    applySettings(a, readSettingsFile({ settings: { materialThickness: 2.5 } }).settings);
    expect(plate.get(a)).to.equal(2.5);
    expect(plate.sameAs!.get(a)).to.equal(true);
  });

  it('keeps thicknesses below 1 mm when saving and reopening an instrument', async () => {
    const preset = await loadPreset('preset-default');
    const a = new Astrolabe();
    const settings = { materialThickness: 0.4, layerThicknesses: { rete: 0.1, alidade: 0.8 } };
    applySettings(a, settings);
    const file = new Astrolabe();
    applySettings(file, readSettingsFile(collectSettings(a)).settings);
    const saved = new Astrolabe();
    applySavedSettings(saved, collectSavedSettings(a, preset), preset);
    for (const copy of [file, saved]) {
      expect(copy.materialThickness).to.equal(settings.materialThickness);
      expect(copy.layerThicknesses).to.deep.equal(settings.layerThicknesses);
    }
  });

  it('ignores unknown layers and invalid thicknesses', () => {
    const a = new Astrolabe();
    applySettings(a, { layerThicknesses: { mater: 0, plate: 7, rule: '2', alidade: NaN, rete: 1.3, other: 2 } });
    expect(a.layerThicknesses).to.deep.equal({ rete: 1.3 });
  });

  it('saves the same instrument after opening an unversioned or version 1 file', () => {
    const settings = {
      scaleNumerals: 'european',
      eclipticDivision: 3,
      limbNumbering: 5,
      backScaleLayout: 'cells',
      almucantarNumbers: 'both-sides',
      horizonPlateStyle: 'half',
      plateLabels: 'detailed',
      cotangentScaleLayout: 'cells',
      unequalHourNumbers: 'quadrants',
      shadowSquareNumbers: 'detailed',
      textNumerals: 'abjad',
      signatureNumerals: 'arabic',
      signatureFontSize: 125.5,
      signatureOffsetPercent: 4.5,
      degreeInterval: 6,
      showObliqityArc: true,
      hasSameSightHoles: false,
      leftSightHoleDiameter: 1.5,
      rightSightHoleDiameter: 3,
      rete: 'foliate-rete.svg',
    };
    const files = [{ name: 'foliate-rete.svg', part: 'rete', data: 'data:image/svg+xml,<svg/>' }];
    for (const input of [
      { settings, files },
      { formatVersion: 1, settings, files },
    ]) {
      const read = readSettingsFile(input);
      const instrument = new Astrolabe();
      applySettings(instrument, read.settings);
      const saved = collectSettings(instrument);
      expect(saved.formatVersion).to.equal(1);
      expect(saved.settings).to.include(settings);
      expect(read.files).to.deep.equal(files);
    }
  });

  it('assigns each saved control a distinct key', () => {
    const keys = [...INPUT_CONTROLS.map(({ key }) => key), ...DRAWING_CONTROLS.map(({ part }) => part)];
    expect(new Set(keys).size).to.equal(keys.length);
  });

  it.each([0, 2, '1', null])('rejects unsupported settings file version %j', (formatVersion) => {
    expect(() => readSettingsFile({ formatVersion, settings: {} })).to.throw('Unsupported settings file version');
  });

  it('rejects a file whose settings are an array', () => {
    expect(() => readSettingsFile({ settings: [] })).to.throw();
  });

  it.each(PRESET_IDS)('reads the settings in %s', async (id) => {
    const preset = await loadPreset(id);
    const a = new Astrolabe();
    applySavedSettings(a, {}, preset);
    expect(a.fillsShapes).to.equal(true);
    for (const faces of Object.values(a.inscriptionFonts)) {
      const scale = faces.find((face) => face.family === 'numbers')!;
      expect(faces.find((face) => face.family === 'signature-numbers')).to.deep.equal({
        ...scale,
        family: 'signature-numbers',
      });
    }
    expect(preset.id).to.equal(id);
    expect(preset.settings).to.have.property('signatureNumerals');
    expect(preset.settings).to.include.keys(
      'eclipticDivision',
      'limbNumbering',
      'backScaleLayout',
      'almucantarNumbers',
      'horizonPlateStyle',
      'plateLabels',
      'cotangentScaleLayout',
      'unequalHourNumbers',
      'shadowSquareNumbers',
    );
    expect(preset.settings.arabicMonths).to.equal('european');
    expect(preset.settings.shapeOption).to.equal('classic');
    if (preset.settings.inscriptionLanguage === 'ar') {
      expect(preset.settings.zodiacSymbols).to.equal(false);
      expect(preset.settings.hasSignSymbols).to.equal(false);
    }
    for (const { part, forms } of DRAWING_CONTROLS) {
      expect(
        forms.map(([name]) => name),
        part,
      ).to.include(preset.settings[part]);
    }
  });
});

const invalidCoordinates = [
  '306045N 0311459E',
  '300360N 0311459E',
  '300345N 0316059E',
  '300345N 0311460E',
  '300345N 1890000E',
];

describe('Saved place validation', () => {
  it('keeps the current location when saved coordinates are out of range', () => {
    const a = new Astrolabe();
    const current = a.location.getDisplayString();
    for (const location of invalidCoordinates) {
      applySettings(a, { location });
      expect(a.location.getDisplayString(), location).to.equal(current);
    }
  });

  it('keeps valid plate places and rejects those with out-of-range coordinates', () => {
    const a = new Astrolabe();
    const tokyo = { name: 'Tokyo, Japan', location: '354122N 1394130E' };
    applySettings(a, {
      platePlaces: [...invalidCoordinates.map((location) => ({ name: 'Invalid place', location })), tokyo],
    });
    expect(
      a.platePlaces.map((place) => ({ name: place.locationName, location: place.getDisplayString() })),
    ).to.deep.equal([tokyo]);
  });

  it('trims and uppercases a valid primary location before accepting it', () => {
    const a = new Astrolabe();
    applySettings(a, { location: ' 354122n 1394130e ' });
    expect(a.location.getDisplayString()).to.equal('354122N 1394130E');
  });
});
