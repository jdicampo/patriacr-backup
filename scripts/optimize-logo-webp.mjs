import sharp from "sharp";

const input = "/home/ubuntu/webdev-static-assets/patriacr-performance/patriacr-logo-wide.png";
const output = "/home/ubuntu/webdev-static-assets/patriacr-performance/patriacr-logo-wide.webp";

await sharp(input)
  .webp({ quality: 82, effort: 6, alphaQuality: 90 })
  .toFile(output);

console.log(output);
