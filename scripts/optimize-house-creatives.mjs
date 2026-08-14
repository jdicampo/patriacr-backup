import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const destination = '/home/ubuntu/webdev-static-assets/patriacr-ads';
const creatives = [
  { source: 'clc-ad-leaderboard-trim_af3e93f5.png', output: 'clc-leaderboard.webp', width: 1440 },
  { source: 'clc-ad-mobile_d7a035c8.png', output: 'clc-mobile.webp', width: 720 },
  { source: 'clc-ad-sidebar_5268ae40.png', output: 'clc-sidebar.webp', width: 640 },
  { source: 'clc-ad-incontent_d74d11d5.png', output: 'clc-incontent.webp', width: 1280 },
];

await mkdir(destination, { recursive: true });

for (const creative of creatives) {
  const response = await fetch(`https://patriacr.com/manus-storage/${creative.source}`);
  if (!response.ok) throw new Error(`No se pudo descargar ${creative.source}: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const target = path.join(destination, creative.output);
  const info = await sharp(bytes)
    .rotate()
    .resize({ width: creative.width, withoutEnlargement: true })
    .webp({ quality: 82, effort: 6, smartSubsample: true })
    .toFile(target);
  console.log(JSON.stringify({ source: creative.source, target, bytes: info.size, width: info.width, height: info.height }));
}
