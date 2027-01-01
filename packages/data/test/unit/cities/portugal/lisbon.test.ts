import { planId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn, lineSplits, playPlan, playWholeHistory } from '../../../support/history.utils';

describe('Lisbon', () => {
  test('keeps each line in one piece, but where its history parts it', () => {
    expect(lineSplits(cityNetwork('lisbon'))).toEqual([
      // The fire at Alameda cut the Blue line's east in two, the winter before it became the Green line.
      'azul 1997-10-19: 2 pieces',
      // Works above ground broke through the Blue line's tunnel by Praça de Espanha.
      'azul 2020-09-30: 2 pieces',
      // New track between Praça de Espanha and São Sebastião, trains on either side.
      'azul 2022-08-11: 2 pieces',
      // Track works at Cidade Universitária, trains on either side.
      'amarela 2022-10-31: 2 pieces',
      // Amarela parted at Campo Grande for the Circular line's works.
      'amarela 2023-05-02: 2 pieces',
      'amarela 2024-08-03: 2 pieces',
    ]);
  });

  test.each([
    // From the fire at Alameda until the Green line began, short of Rossio until its way on to the river opened.
    ['1997-12-01', ['azul Areeiro – Socorro 1997-10-19 → 1998-03-03']],
    ['1998-03-20', ['verde Rossio – Martim Moniz 1998-03-03 → 1998-04-18']],
    // São Sebastião, its trains passing, while the Red line's station was joined to it.
    ['2009-06-01', ['azul São Sebastião 2009-05-23 → 2009-06-29']],
    // The ceiling fell at Encarnação; clearing it shut the line beyond Moscavide.
    [
      '2018-06-14',
      ['verde Arroios 2017-07-19 → 2021-09-14', 'vermelha Airport – Moscavide 2018-06-13 → 2018-06-15', 'vermelha Encarnação 2018-06-09 → 2018-06-16'],
    ],
    // Arroios, its trains passing, rebuilt for six-car trains; works above ground through the Blue line's tunnel.
    ['2020-09-30', ['azul Laranjeiras – Marquês de Pombal 2020-09-30 → 2020-10-02', 'verde Arroios 2017-07-19 → 2021-09-14']],
    // Parque, its trains passing, while its escalators were rebuilt; Arroios still shut for its rebuilding.
    ['2019-09-05', ['azul Park 2019-09-02 → 2019-09-08', 'verde Arroios 2017-07-19 → 2021-09-14']],
    // New track between Praça de Espanha and São Sebastião.
    ['2022-08-13', ['azul Laranjeiras – Marquês de Pombal 2022-08-11 → 2022-08-16']],
    // Track works at Cidade Universitária.
    ['2022-11-03', ['amarela Entre Campos – Campo Grande 2022-10-31 → 2022-11-07']],
    // Signalling for the Circular line.
    ['2026-08-15', ['verde Cais do Sodré – Baixa-Chiado 2026-08-08 → 2026-08-27']],
  ])('says what is closed for a while on %s, to the day it comes back', (date, closed) => {
    expect(closuresOn(cityNetwork('lisbon'), date)).toEqual(closed);
  });

  test('plays its whole history, every step, drawing frames without errors', () => {
    const played = playWholeHistory(cityNetwork('lisbon'));
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
  });

  test.each([
    'linha-circular',
    'vermelha-alcantara',
    'linha-violeta',
    'amarela-benfica',
    'loures-sacavem-2009',
    'plano-2010-2020',
    'linha-das-colinas',
    'lisbon-2070',
  ])('plays on through its %s plan, section by section', plan => {
    const played = playPlan(cityNetwork('lisbon'), planId(plan));
    expect(played.steps).toBeGreaterThan(0);
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
  });
});
