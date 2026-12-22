import sharp from 'sharp';
const [a, b] = process.argv.slice(2);
const A = await sharp(a).raw().toBuffer(), B = await sharp(b).raw().toBuffer();
let n = 0, sum = 0;
for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i] - B[i]); if (d > 8) n++; sum += d; }
console.log(a.split('/').pop(), b.split('/').pop(), 'px>8:', n, 'meanAbs:', (sum / A.length).toFixed(3));
