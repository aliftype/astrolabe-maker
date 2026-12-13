import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { DRAWING_CONTROLS, INPUT_CONTROLS } from '../../src/ui/controls.ts';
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
