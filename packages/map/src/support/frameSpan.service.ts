/**
 * A span of time on the frames' clock, counted from the first frame that draws it: what answers the
 * view rather than the play (a move of the camera's own, the buildings' fade, coverage coming in)
 * starts as a frame first shows it, as a command or a prop has no time of its own; so a recorder's
 * clock moves it as a browser's does.
 */
export class FrameSpan {
  /** Its first frame's time, ms; `null` until a frame draws it. */
  private startedAt: number | null = null;

  /**
   * How long since its first frame, the frame asking the first: 0.
   *
   * @param now - The frame's time, ms, on the frames' clock.
   * @returns ms since its first frame.
   */
  public elapsed(now: number): number {
    this.startedAt ??= now;
    return now - this.startedAt;
  }
}
