// What a visitor gets first: the game, or on a phone a page that sends them to a computer (index.html decides, __caPhone).
// Both are loaded only when they are wanted: a phone downloads nothing of the game until somebody asks for it there.
const play = () => import('./main.js');

if (window.__caPhone) import('./ui/phone.js').then((m) => m.showPhonePage({ play }));
else play();
