import { inspectBinaryStl, readStl } from "./stl-inspection";
import path from "path";
import { expect, test, type Page } from "@playwright/test";

const fixturePath = path.join(__dirname, "fixtures", "sample-cup.svg");

async function setupConfirmedFlow(page: Page) {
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
}

async function downloadStlLength(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("download-button").click(),
  ]);
  return inspectBinaryStl(await readStl(download)).dimensions[2];
}

test("stoneware shrinkage is the default and enlarges the rib", async ({ page }) => {
  await setupConfirmedFlow(page);

  await expect(page.getByTestId("shrinkage-preset")).toHaveValue("stoneware");
  await expect(page.getByTestId("shrinkage-hint")).toHaveText("Gefäß nass 136,4 mm – nach dem Brand 120 mm");
  expect(await downloadStlLength(page)).toBeLessThan(120 / 0.88);
});

test("STL height follows the shrinkage setting", async ({ page }) => {
  await setupConfirmedFlow(page);
  const withShrinkage = await downloadStlLength(page);

  await page.getByTestId("shrinkage-preset").selectOption("none");
  await expect(page.getByTestId("shrinkage-hint")).toHaveText("Gefäß nass wie gebrannt");

  const withoutShrinkage = await downloadStlLength(page);

  expect(withShrinkage / withoutShrinkage).toBeCloseTo(1 / 0.88, 3);
});

test("a custom shrinkage value switches the preset to custom", async ({ page }) => {
  await setupConfirmedFlow(page);
  const input = page.getByTestId("shrinkage-input");
  await input.fill("10,5");
  await input.press("Enter");

  await expect(page.getByTestId("shrinkage-preset")).toHaveValue("custom");
  await expect(page.getByTestId("shrinkage-hint")).toHaveText("Gefäß nass 134,1 mm – nach dem Brand 120 mm");
});
