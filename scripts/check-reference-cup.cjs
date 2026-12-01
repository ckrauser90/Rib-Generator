const { chromium, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const path = require('node:path');

async function measure(page) {
  await page.goto(new URL('/?test=1', process.argv[2] ?? 'http://127.0.0.1:3006').href);
  const field = id => page.getByTestId(id);
  await field('easy-upload-input').setInputFiles(path.join(__dirname, '../tests/fixtures/segmentation/real/10_Tasse_h71.jpeg'));
  await expect(field('easy-contour-status')).toHaveText('Kontur erkannt', {timeout: 90000});
  console.log(await field('easy-side-toggle').innerText(), await field('easy-material-toggle').innerText());
  await field('easy-height-input').fill('71');
  await field('easy-height-input').press('Enter');
  await field('easy-height-confirmed').check();
  await field('easy-create-button').click();
  const [download] = await Promise.all([page.waitForEvent('download'), field('easy-download-button').click()]);
  const folder = process.argv[3] ?? 'test-results/reference-cup';
  await fs.mkdir(folder, { recursive: true });
  const file = path.join(folder, download.suggestedFilename());
  await download.saveAs(file);
  const bytes = await fs.readFile(file);
  const count = bytes.readUInt32LE(80);
  if (84 + count * 50 !== bytes.length) throw Error('STL length mismatch');
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const edgeUse = new Map();
  for (let triangle = 0; triangle < count; triangle++) {
    const start = 84 + 50 * triangle + 12;
    const vertices = [];
    for (let vertex = 0; vertex < 3; vertex++) {
      const point = [];
      for (let axis = 0; axis < 3; axis++) {
        const coordinate = bytes.readFloatLE(start + 12 * vertex + 4 * axis);
        point.push(coordinate);
        min[axis] = Math.min(min[axis], coordinate);
        max[axis] = Math.max(max[axis], coordinate);
      }
      vertices.push(point.join(','));
    }
    for (let i = 0; i < 3; i++) {
      const key = [vertices[i], vertices[(i + 1) % 3]].sort().join('|');
      edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1);
    }
  }
  assert.ok([...edgeUse.values()].every(count => count === 2), 'STL surface must be closed');
  const [width, thickness, height] = max.map((value, axis) => value - min[axis]);
  const dimensions = await page.locator('dl').allInnerTexts();
  console.log({ file, count, width, thickness, height, dimensions });
  const rounded = [height, width, thickness].map(value => Number(value.toFixed(1)));
  assert.equal(rounded[2], 4.2);
  assert.equal(download.suggestedFilename(), `Rib_${rounded.join('x')}mm.stl`);
  await expect(page.locator('dl dd')).toHaveText(rounded.map(value => value.toLocaleString('de-DE') + ' mm'));
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH });
  try {
    await measure(await browser.newPage());
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
