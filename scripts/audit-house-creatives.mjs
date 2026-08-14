import sharp from 'sharp';

const creatives = [
  'clc-ad-leaderboard-trim_af3e93f5.png',
  'clc-ad-mobile_d7a035c8.png',
  'clc-ad-sidebar_5268ae40.png',
  'clc-ad-incontent_d74d11d5.png',
];

for (const filename of creatives) {
  const response = await fetch(`https://patriacr.com/manus-storage/${filename}`);
  if (!response.ok) throw new Error(`No se pudo descargar ${filename}: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const metadata = await sharp(bytes).metadata();
  console.log(JSON.stringify({ filename, bytes: bytes.length, width: metadata.width, height: metadata.height, format: metadata.format }));
}
