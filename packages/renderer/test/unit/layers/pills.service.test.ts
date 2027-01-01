import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { lineId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { CARD_IMAGE, LAYERS, SOURCES } from '../../../src/layers/ids.constants';
import { PillLayer } from '../../../src/layers/pills.service';
import { buildNetworkSnapshot } from '../../../src/layers/snapshot.utils';
import { marksOpacity } from '../../../src/layers/style.utils';
import { PALETTES } from '../../../src/layers/theme.constants';
import { fakeMap } from '../../support/factories/fakeMap.utils';
import { playbackOf, renderStateOf } from '../../support/playback.utils';
import { PLAIN_TEXT } from '../../support/text.constants';

/**
 * A pill layer installed on a stand-in map, in the dark theme.
 *
 * @returns The map and the layer.
 */
const installed = () => {
  const fake = fakeMap();
  const layer = new PillLayer(fake.map);
  layer.install(['Font']);
  layer.applyPalette(PALETTES.dark);
  return { fake, layer };
};

describe('PillLayer', () => {
  test("writes when a spell's stretch is back on a box as a station's card stands, edged in its line's colour", () => {
    const { fake, layer } = installed();
    const playback = playbackOf(tinyNetwork());
    playback.player.seek(playback.facts.playheads.on(toTimestamp('1942-01-01')));
    const snapshot = buildNetworkSnapshot(renderStateOf(playback), PLAIN_TEXT);
    layer.update(snapshot);
    expect(fake.data.get(SOURCES.pills)).toBe(snapshot.pills);
    const pills = fake.layers.get(LAYERS.pills);
    expect([pills?.layout['text-field'], pills?.layout['icon-image'], pills?.layout['icon-text-fit'], fake.map.hasImage(CARD_IMAGE.id)]).toEqual([
      ['get', 'label'],
      CARD_IMAGE.id,
      'both',
      true,
    ]);
    // On one line: a character is under an em wide.
    expect(pills?.layout['text-max-width']).toBeGreaterThanOrEqual('closed until September 2006'.length);
    expect([pills?.paint['text-color'], pills?.paint['icon-color'], pills?.paint['icon-halo-color']]).toEqual([
      PALETTES.dark.label,
      PALETTES.dark.labelHalo,
      ['get', 'color'],
    ]);
  });

  test('shows the pill of the spell the step playing starts or ends as strongly as it says, and as the lines in focus are', () => {
    const { fake, layer } = installed();
    const opacities = () => [fake.layers.get(LAYERS.pills)?.paint['icon-opacity'], fake.layers.get(LAYERS.pills)?.paint['text-opacity']];
    expect(opacities()).toEqual([marksOpacity(null, 1), marksOpacity(null, 1)]);
    layer.marks(0.504);
    layer.focus([lineId('blue')]);
    expect(opacities()).toEqual([marksOpacity([lineId('blue')], 0.5), marksOpacity([lineId('blue')], 0.5)]);
  });
});
