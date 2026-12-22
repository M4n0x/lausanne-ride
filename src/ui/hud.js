// STUB HUD — owned by the "hud" agent (wave 2).
// Contract: createHud(ctx) -> { update(dt, ctx) }   (listens to ctx.events for toasts/state)
export function createHud(ctx) {
  const el = document.createElement('div');
  el.id = 'hud-stub';
  document.body.appendChild(el);
  return {
    update() {
      const s = ctx.player?.state;
      el.textContent = s ? `${Math.round(Math.abs(s.speed) * 3.6)} km/h · ${Math.round(s.y)} m` : ctx.state;
    },
  };
}
