import { describe, expect, test, vi } from 'vitest';
import type { RecordingScope } from '~/node/chrome/chrome.types';
import { assertServed, drawnOnceHeld, installRecordingClock, launchOptionsOf, originOf, untilDrawn } from '~/node/chrome/chrome.utils';

/**
 * A page's globals as the clock finds them: a clock at 1000 ms, a date at 5000, and no frames.
 *
 * @returns Them.
 */
const scopeOf = (): RecordingScope => ({
  performance: { now: () => 1000 },
  Date: { now: () => 5000 },
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: () => {},
});

describe('ChromeUtils', () => {
  describe('originOf', () => {
    test('reads where the studio is served, whatever path follows it, the one pnpm studio serves for none, and says what it takes otherwise, with why', () => {
      expect(originOf('http://localhost:5182/kyiv/')).toBe('http://localhost:5182');
      expect(originOf(undefined)).toBe('http://localhost:5181');
      expect(() => originOf('localhost')).toThrow('--origin takes an address (http://localhost:5181), not localhost');
      expect(() => originOf('localhost')).toThrow(expect.objectContaining({ cause: expect.objectContaining({ code: 'ERR_INVALID_URL', input: 'localhost' }) }));
    });
  });

  describe('assertServed', () => {
    test('passes when the studio answers, and says to start it when nothing does, with why', async () => {
      vi.stubGlobal('fetch', () => Promise.resolve(new Response()));
      await expect(assertServed('http://localhost:5181')).resolves.toBeUndefined();
      const refused = new TypeError('fetch failed');
      vi.stubGlobal('fetch', () => Promise.reject(refused));
      await expect(assertServed('http://localhost:5181')).rejects.toThrow(
        'nothing serves the studio at http://localhost:5181: start it, or give another origin',
      );
      await expect(assertServed('http://localhost:5181')).rejects.toHaveProperty('cause', refused);
    });
  });

  describe('launchOptionsOf', () => {
    test('starts the Chrome installed, the page at the size asked, drawn at its scale, stating the motion a page wants, leaving Ctrl+C to the command', () => {
      expect(launchOptionsOf({ width: 512, height: 288, scale: 7.5 })).toEqual({
        channel: 'chrome',
        viewport: { width: 512, height: 288 },
        deviceScaleFactor: 7.5,
        reducedMotion: 'no-preference',
        handleSIGINT: false,
        handleSIGTERM: false,
      });
    });
  });

  describe('drawnOnceHeld', () => {
    test("runs the page's frames at the moment held before it asks, so what came is drawn by the answer", () => {
      const said: string[] = [];
      const answer = drawnOnceHeld({
        raillineageRecorder: {
          advance: time => {
            said.push(`advance ${time}`);
          },
        },
        raillineagePage: {
          state: () => 'playing',
          drawn: () => {
            said.push('drawn');
            return false;
          },
        },
      });
      expect(answer).toBe(false);
      expect(said).toEqual(['advance 0', 'drawn']);
    });

    test('has nothing to wait for on a page with no handle yet', () => {
      expect(drawnOnceHeld({})).toBe(true);
    });
  });

  describe('untilDrawn', () => {
    test('waits, drawing again, until the page says it is drawn, and no longer', async () => {
      const answers = [false, false, true];
      const wait = vi.fn(() => Promise.resolve());
      const drawn = vi.fn(() => Promise.resolve(answers.shift() ?? true));
      await untilDrawn(drawn, wait, () => false);
      expect([drawn.mock.calls.length, wait.mock.calls.length]).toEqual([3, 2]);
    });

    test('takes the frame as it is once it has waited as long as it may', async () => {
      const wait = vi.fn(() => Promise.resolve());
      await untilDrawn(
        () => Promise.resolve(false),
        wait,
        () => true,
      );
      expect(wait).not.toHaveBeenCalled();
    });
  });

  describe('installRecordingClock', () => {
    test('stands the time still, from where it was, until the Chrome moves it', () => {
      const scope = scopeOf();
      installRecordingClock(scope);
      expect(scope.performance.now()).toBe(0);
      expect(scope.Date.now()).toBe(5000);
      scope.raillineageRecorder?.advance(16);
      expect(scope.performance.now()).toBe(16);
      expect(scope.Date.now()).toBe(5016);
    });

    test('runs the frames asked for as it moves, at its time; one asked for meanwhile, the next time', () => {
      const scope = scopeOf();
      installRecordingClock(scope);
      const times: number[] = [];
      const again = vi.fn();
      scope.requestAnimationFrame(time => {
        times.push(time);
        scope.requestAnimationFrame(again);
      });
      expect(times).toEqual([]);
      scope.raillineageRecorder?.advance(20);
      expect(times).toEqual([20]);
      expect(again).not.toHaveBeenCalled();
      scope.raillineageRecorder?.advance(0);
      expect(again).toHaveBeenCalledWith(20);
    });

    test('drops a frame cancelled before it runs', () => {
      const scope = scopeOf();
      installRecordingClock(scope);
      const cancelled = vi.fn();
      scope.cancelAnimationFrame(scope.requestAnimationFrame(cancelled));
      scope.raillineageRecorder?.advance(16);
      expect(cancelled).not.toHaveBeenCalled();
    });
  });
});
