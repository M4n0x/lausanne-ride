// Track centreline: a resampled polyline with arc length, heights and per-point flags. Node-safe.
// Data: public/data/metro/metro.json (pipeline/metro/build.py), one track per direction.

export const F_OPEN = 1;    // open air (no tunnel, not covered)
export const F_BRIDGE = 2;  // on a bridge / viaduct
export const F_COVERED = 4; // covered (station under a slab or roof)
export const F_CORE = 8;    // inside the playable core area

export class Track {
  /** t: {pts:[x,z,y,...], flags:[...], stops:[{name,s}]} */
  constructor(t) {
    const n = t.flags.length;
    this.n = n;
    this.x = new Float64Array(n); this.z = new Float64Array(n); this.y = new Float64Array(n);
    this.s = new Float64Array(n);
    this.flags = Uint8Array.from(t.flags);
    for (let i = 0; i < n; i++) {
      this.x[i] = t.pts[3 * i]; this.z[i] = t.pts[3 * i + 1]; this.y[i] = t.pts[3 * i + 2];
      if (i) this.s[i] = this.s[i - 1] + Math.hypot(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]);
    }
    this.length = this.s[n - 1];
    this.stops = (t.stops || []).map((q) => ({ name: q.name, s: Math.min(Math.max(q.s, 0), this.length) }));
    this.masts = t.masts ?? null;   // tram: [[s, m to the right of the track], ...]
    this._hint = 0;
  }

  /** index i with s[i] <= s < s[i+1] (cached hint: trains move monotonically) */
  seg(s) {
    const S = this.s;
    if (s <= 0) return 0;
    if (s >= this.length) return this.n - 2;
    let i = this._hint;
    if (i > this.n - 2 || S[i] > s) i = 0;
    if (S[i + 1] <= s) {
      // gallop then bisect
      let lo = i, hi = this.n - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
      i = lo;
    }
    this._hint = i;
    return i;
  }

  /** position at arc length s → out {x, y, z, heading, i} (heading: clockwise from north, §3) */
  at(s, out = {}) {
    const i = this.seg(s);
    const L = this.s[i + 1] - this.s[i] || 1e-9;
    const t = Math.min(Math.max((s - this.s[i]) / L, 0), 1);
    const dx = this.x[i + 1] - this.x[i], dz = this.z[i + 1] - this.z[i];
    out.x = this.x[i] + dx * t;
    out.z = this.z[i] + dz * t;
    out.y = this.y[i] + (this.y[i + 1] - this.y[i]) * t;
    out.heading = Math.atan2(dx, -dz);
    out.i = i;
    return out;
  }

  flagsAt(s) { return this.flags[this.seg(s)]; }

  /** visible = open air (or a bridge) inside the core */
  visibleAt(s) { const f = this.flagsAt(s); return (f & F_OPEN) !== 0 && (f & F_CORE) !== 0; }

  /** [[s0, s1], ...] runs of points matching (flags & mask) === want */
  runs(mask, want, minLen = 0) {
    const out = [];
    let a = -1;
    for (let i = 0; i < this.n; i++) {
      const ok = (this.flags[i] & mask) === want;
      if (ok && a < 0) a = i;
      if ((!ok || i === this.n - 1) && a >= 0) {
        const b = ok ? i : i; // the segment starting at a point carries its flag; the run ends at point i
        if (this.s[b] - this.s[a] >= minLen) out.push([this.s[a], this.s[b]]);
        a = -1;
      }
    }
    return out;
  }

  /** nearest point: {s, d, x, z} (brute force; build-time only). `about`: look only beside this s, 24 points either way */
  project(x, z, about = null) {
    let best = { s: 0, d: Infinity, x: 0, z: 0 };
    const mid = about === null ? 0 : this.seg(about), from = about === null ? 0 : Math.max(0, mid - 24), to = about === null ? this.n - 1 : Math.min(this.n - 1, mid + 24);
    for (let i = from; i < to; i++) {
      const ax = this.x[i], az = this.z[i], dx = this.x[i + 1] - ax, dz = this.z[i + 1] - az;
      const L2 = dx * dx + dz * dz || 1e-9;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2));
      const px = ax + dx * t, pz = az + dz * t;
      const d = Math.hypot(px - x, pz - z);
      if (d < best.d) best = { s: this.s[i] + Math.sqrt(L2) * t, d, x: px, z: pz };
    }
    return best;
  }
}
