import { describe, expect, test } from 'vitest';
import { markedOf, phonemesOf, piecesOf, unknownSoundsOf } from '../../../src/voice/marks.utils.ts';

describe('MarksUtils', () => {
  /** Two names given by their sounds, one inside the other. */
  const SOUNDS = { Gocław: 'ɡˈɔtswɑf', Gocławek: 'ɡɔtswˈɑvɛk', 'Kozia Górka': 'kˈɔʒɑ ɡˈuɹkɑ' };

  describe('markedOf', () => {
    test('marks each whole name it is given the sounds of, the longest first, between words or punctuation', () => {
      expect(markedOf('To Gocław, then Gocławek, by Kozia Górka.', SOUNDS)).toBe(
        'To [Gocław](/ɡˈɔtswɑf/), then [Gocławek](/ɡɔtswˈɑvɛk/), by [Kozia Górka](/kˈɔʒɑ ɡˈuɹkɑ/).',
      );
    });

    test('leaves a name inside another word, and a sentence naming none, as they are', () => {
      expect(markedOf('Gocławski Bridge.', SOUNDS)).toBe('Gocławski Bridge.');
      expect(markedOf('To the river.', {})).toBe('To the river.');
    });
  });

  describe('piecesOf', () => {
    test('parts a sentence into its words, spaces kept, and each name with its sounds', () => {
      expect(piecesOf('From [Gocław](/ɡˈɔtswɑf/), north.')).toEqual([
        { text: 'From ', phonemes: null },
        { text: 'Gocław', phonemes: 'ɡˈɔtswɑf' },
        { text: ', north.', phonemes: null },
      ]);
      expect(piecesOf('North.')).toEqual([{ text: 'North.', phonemes: null }]);
    });
  });

  describe('phonemesOf', () => {
    test('reads the words as the voice does, keeping the spaces round them, and says each name as given', async () => {
      const read = (words: string) => Promise.resolve(`<${words.trim()}>`);
      await expect(phonemesOf(piecesOf('From [Gocław](/ɡˈɔtswɑf/), north.'), read)).resolves.toBe('<From> ɡˈɔtswɑf<, north.>');
      await expect(phonemesOf(piecesOf('[Gocław](/ɡˈɔtswɑf/) [Gocławek](/ɡɔtswˈɑvɛk/)'), read)).resolves.toBe('ɡˈɔtswɑf ɡɔtswˈɑvɛk');
    });
  });

  describe('unknownSoundsOf', () => {
    test('names each sound given that the voice has not, once; words it reads are its own', () => {
      const known = new Set('ɡˈɔtswɑf');
      expect(unknownSoundsOf(piecesOf('[Gocław](/ɡˈɔtswɑf/) and Chrzanów'), known)).toEqual([]);
      expect(unknownSoundsOf(piecesOf('[Chrzanów](/xʂˈanuf/) [Chrzanów](/xʂˈanuf/)'), known)).toEqual(['x', 'ʂ', 'a', 'n', 'u']);
    });
  });
});
