import { inspectBinaryStl, readStl } from "./stl-inspection";
import path from "path";
import { expect, test, type Page } from "@playwright/test";

const fixturePath = path.join(__dirname, "fixtures", "sample-cup.svg");

async function setupAndDownload(page: Page) {
  await page.goto("/?e2eMockSegmenter=1&modus=pro");
  await page.locator('[data-testid="upload-input"]').setInputFiles(fixturePath);
  await expect(page.locator("main")).toContainText(/geladen/i);
  await page.getByTestId("marker-set-button").dispatchEvent("click");
  const canvas = page.getByTestId("original-canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Canvas bounding box fehlt");
  await canvas.click({ position: { x: box.width * 0.42, y: box.height * 0.55 } });
  await page.getByTestId("marker-confirm-button").dispatchEvent("click");
  await page.getByTestId("side-left-button").click();
  await page.getByTestId("anchor-confirm-button").dispatchEvent("click");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("download-button").click(),
  ]);
  return download;
}

test("exported STL has correct filename", async ({ page }) => {
  const download = await setupAndDownload(page);
  expect(download.suggestedFilename()).toMatch(/^Rib_[\d.]+x[\d.]+x[\d.]+mm\.stl$/);
});

test("exported STL contains a valid binary mesh on the print bed", async ({ page }) => {
  const mesh = inspectBinaryStl(await readStl(await setupAndDownload(page)));
  expect(mesh.dimensions[0]).toBeGreaterThan(30);
  expect(mesh.dimensions[1]).toBeGreaterThan(1);
  expect(mesh.dimensions[2]).toBeGreaterThan(30);
});

test("exported STL changes mesh width while preserving height and thickness", async ({ page }) => {
  await page.goto("/?e2eMockSegmenter=1&modus=pro");
  await page.locator('[data-testid="upload-input"]').setInputFiles(fixturePath);
  await expect(page.locator("main")).toContainText(/geladen/i);
  await page.getByTestId("marker-set-button").dispatchEvent("click");
  const canvas = page.getByTestId("original-canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Canvas bounding box fehlt");
  await canvas.click({ position: { x: box.width * 0.42, y: box.height * 0.55 } });
  await page.getByTestId("marker-confirm-button").dispatchEvent("click");
  await page.getByTestId("side-left-button").click();
  await page.getByTestId("anchor-confirm-button").dispatchEvent("click");

  // Download with default width
  const [download1] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("download-button").click(),
  ]);
  const first = inspectBinaryStl(await readStl(download1));

  // Change width and download again
  await page.getByTestId("width-input").fill("35");
  await page.getByTestId("thickness-input").click();

  const [download2] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("download-button").click(),
  ]);
  const second = inspectBinaryStl(await readStl(download2));

  expect(second.dimensions[0]).toBeLessThan(first.dimensions[0]);
  expect(second.dimensions[1]).toBeCloseTo(first.dimensions[1], 4);
  expect(second.dimensions[2]).toBeCloseTo(first.dimensions[2], 4);
});
