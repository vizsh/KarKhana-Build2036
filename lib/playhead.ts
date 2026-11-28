/*
  Shared playhead for the simulated axis cycle. The 3D machine advances it each frame;
  charts read it to draw a synchronised cursor. Mutable singleton, no React state, so
  nothing re-renders at 60 fps.
*/
export const playhead = {
  t: 0, // seconds into the simulated cycle
  speed: 1,
  playing: true,
  /** request a jump; consumed by the 3D clock */
  seekTo: null as number | null,
};

export function seek(t: number) {
  playhead.seekTo = t;
  playhead.t = t;
}
