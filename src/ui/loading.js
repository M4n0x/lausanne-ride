// STUB loading screen — owned by the "hud" agent (wave 2).
// Contract: createLoadingScreen(ctx) -> { setProgress(fraction 0..1, label), setStatus(text), hide() }
export function createLoadingScreen() {
  const el = document.createElement('div');
  el.id = 'loading';
  el.innerHTML = '<div class="title">Ça monte</div><div class="bar"><i></i></div><div class="label">Chargement…</div>';
  document.body.appendChild(el);
  const bar = el.querySelector('i');
  const label = el.querySelector('.label');
  return {
    setProgress(f, text) { bar.style.width = `${Math.round(f * 100)}%`; if (text) label.textContent = text; },
    setStatus(text) { label.textContent = text; },
    hide() { el.remove(); },
  };
}
