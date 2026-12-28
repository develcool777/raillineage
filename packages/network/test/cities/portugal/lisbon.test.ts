import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn } from '../../support/cities.utils';

describe('Lisbon', () => {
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
});
