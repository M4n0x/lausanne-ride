// Compare the fog colour (display space) with the rendered sky right at the horizon.
import sharp from 'sharp';
import { displayColor } from '../../src/world/sky/math.js';
import { SKY } from '../../src/world/sky/index.js';
const fog = displayColor(SKY.horizon, SKY.exposure).map((v) => Math.round(v * 255));
const { data, info } = await sharp(process.argv[2]).raw().toBuffer({ resolveWithObject: true });
for (const [x, y] of process.argv.slice(3).map((s) => s.split(',').map(Number))) {
  const i = (y * info.width + x) * info.channels;
  console.log(`pixel ${x},${y}:`, [data[i], data[i + 1], data[i + 2]], 'fog:', fog);
}
