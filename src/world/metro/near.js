// Is a station of the m2 near? Then what it takes to ride along (ride/) is fetched and built, not before. Owner: metro agent.
const FETCH = 70; // m from a way down

/** `inst`: what index.js has built ({ trains, clock }) */
export function watchStations(ctx, data, inst) {
  const doors = [...(data.entrances ?? []), ...(data.stairwells ?? []).filter((w) => w.a).map((w) => ({ lines: w.lines, x: w.a[0], z: w.a[1] }))].filter((e) => e.lines?.includes('m2'));
  let ride = null, asked = false, wait = 0, over = false;
  return {
    get ride() { return ride; },
    update(dt) {
      if (ride) { ride.update(dt); return; }
      const p = ctx.player?.position;
      if (asked || !p || ctx.state !== 'ride' || (wait -= dt) > 0) return;
      wait = 0.5;
      if (!doors.some((d) => Math.hypot(d.x - p.x, d.z - p.z) < FETCH)) return;
      asked = true;
      import('./ride/index.js').then((m) => m.createMetroRide(ctx, data, inst)).then((r) => { if (over) r.dispose(); else ride = r; })
        .catch((err) => { console.warn('[metro] ride', err); ctx.errors?.push?.(String(err)); }); // the town goes on without it
    },
    dispose() { over = true; ride?.dispose(); ride = null; },
  };
}
