// Tiny DOM helpers for the UI (no framework). Owner: hud agent.

import { t, onLang } from '../lang/index.js';

/** h('div.a.b', {attrs}, ...children) — strings become text nodes (never parsed as HTML). */
export function h(tag, attrs, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Do it now and again whenever the language is switched. → stop */
export function live(fn) { fn(); return onLang(fn); }

/** A text that follows the language: only for what is built once and stays (t() for everything else). */
export function tr(key, values) {
  const node = document.createTextNode('');
  live(() => { node.data = t(key, values); });
  return node;
}

/** Set textContent only when it changed (avoids layout churn at 10 Hz). */
export function setText(el, text) {
  const t = String(text ?? '');
  if (el.__t !== t) { el.__t = t; el.textContent = t; }
}

export function toggle(el, cls, on) {
  const v = !!on;
  if (el.__c?.[cls] !== v) { (el.__c ||= {})[cls] = v; el.classList.toggle(cls, v); }
}

export const key = (label) => h('span.ui-key', label);
/** Some keys have a name in every language. */
export const keyName = (k) => ({ Space: t('key.space'), drag: t('key.drag') })[k] ?? k;

export function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
}
