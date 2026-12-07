const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { generateImageAsync, generateImageBackgroundAsync, compositeImagesAsync } = require('@expo/image-utils');

async function main() {
  const projectRoot = path.resolve(__dirname, '..');
  const config = JSON.parse(fs.readFileSync(path.join(projectRoot, 'app.json'), 'utf8'));
  const source = path.resolve(projectRoot, config.expo.splash.image);
  const manifestPath = path.join(projectRoot, 'public/manifest.webmanifest');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const backgroundColor = manifest.background_color || '#F8FAFC';
  const revision = crypto.createHash('sha256').update(fs.readFileSync(source)).update(backgroundColor).update('pwa-icons-v1').digest('hex').slice(0, 12);
  const icons = [
    { size: 192, file: 'pwa-icon-192.png', purpose: 'any', scale: 0.84 },
    { size: 512, file: 'pwa-icon-512.png', purpose: 'any', scale: 0.84 },
    // Keep artwork within the central maskable safe circle, including corners.
    { size: 512, file: 'pwa-icon-maskable-512.png', purpose: 'maskable', scale: 0.56 },
  ];
  for (const { size, file, scale } of icons) {
    const edge = Math.round(size * scale);
    const { source: foreground } = await generateImageAsync({ projectRoot, cacheType: 'pwa-icons' }, {
      src: source, width: edge, height: edge, resizeMode: 'contain', backgroundColor: 'transparent',
    });
    const background = await generateImageBackgroundAsync({ width: size, height: size, resizeMode: 'contain', backgroundColor });
    const image = await compositeImagesAsync({ foreground, background, x: Math.floor((size - edge) / 2), y: Math.floor((size - edge) / 2) });
    fs.writeFileSync(path.join(projectRoot, 'public', file), image);
  }
  manifest.icons = icons.map(({ size, file, purpose }) => ({ src: `./${file}?v=${revision}`, sizes: `${size}x${size}`, type: 'image/png', purpose }));
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const generatedDirectory = path.join(projectRoot, 'src/generated');
  fs.mkdirSync(generatedDirectory, { recursive: true });
  fs.writeFileSync(path.join(generatedDirectory, 'pwaIconRevision.ts'),
    `// Generated from the configured splash image by scripts/generate-pwa-icons.cjs.\nexport const PWA_ICON_REVISION = '${revision}';\n`);
  console.log(`PWA startup icons generated from ${config.expo.splash.image} (${revision}).`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
