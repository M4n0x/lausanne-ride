// Tiny event bus for loose coupling between modules (no imports between layers needed).
// Known events (payloads are plain objects):
//   'state'          { from, to }                 game state changed: loading|flyover|landing|ride|paused
//   'layer:loaded'   { name, ms }                 a world layer finished loading
//   'dock:found'     { dock }                      rode past a station for the first time
//   'landmark:near'  { landmark }
//   'player:splash'  { x, z }                      rode into the lake
//   'player:respawn' { x, z, reason }
//   'voice'          { on }                        Noélie starts or stops talking (world/noelie)
//   'toast'          { text, ms? }                 HUD shows a short message
export class Events {
  constructor() { this.map = new Map(); }
  on(type, fn) {
    if (!this.map.has(type)) this.map.set(type, new Set());
    this.map.get(type).add(fn);
    return () => this.off(type, fn);
  }
  off(type, fn) { this.map.get(type)?.delete(fn); }
  emit(type, payload = {}) {
    for (const fn of this.map.get(type) ?? []) {
      try { fn(payload); } catch (err) { console.error(`[events] ${type} handler failed`, err); }
    }
  }
}

export const events = new Events();
export default events;
