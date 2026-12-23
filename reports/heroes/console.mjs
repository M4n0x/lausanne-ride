// Loads the game and prints console errors / heroes collider counts.
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://127.0.0.1:5237/?skipIntro';
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage();
const errs = [];
p.on('console', (m) => { if (m.type() === 'error' || /heroes|parapet/i.test(m.text())) errs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
await p.goto(url); await p.waitForTimeout(20000);
console.log(errs.length ? errs.join('\n') : 'no console errors'); await b.close();
