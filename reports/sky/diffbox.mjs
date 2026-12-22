import sharp from 'sharp';
const [a, b] = process.argv.slice(2);
const { data: A, info } = await sharp(a).raw().toBuffer({ resolveWithObject: true });
const B = await sharp(b).raw().toBuffer();
const W = info.width, C = info.channels; const hist = {};
for (let i = 0; i < A.length; i += C) { let d = 0; for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(A[i+c]-B[i+c])); if (d > 8) { const p = i / C; const k = `${Math.floor((p % W)/160)},${Math.floor(p / W / 90)}`; hist[k] = (hist[k]||0)+1; } }
console.log(hist);
