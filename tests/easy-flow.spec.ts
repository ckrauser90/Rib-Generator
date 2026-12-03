import { inspectBinaryStl, readStl } from "./stl-inspection";
import path from "path";
import { expect, test, type Page } from "@playwright/test";

const fixturePath = path.join(__dirname, "fixtures", "sample-cup.svg");

async function uploadAndWaitForContour(page: Page) {
  await page.goto("/?e2eMockSegmenter=1");
  await expect(page.getByTestId("easy-flow")).toHaveAttribute("data-step", "foto");
  await page.getByTestId("easy-upload-input").setInputFiles(fixturePath);
  await expect(page.getByTestId("easy-flow")).toHaveAttribute("data-step", "kontur");
  // Ohne Klick: Die Erkennung startet von selbst ab der Bildmitte.
  await expect(page.getByTestId("easy-contour-status")).toHaveText("Kontur erkannt");
  await expect(page.getByTestId("easy-create-button")).toBeDisabled();
  await page.getByTestId("easy-height-confirmed").check();
}

test("easy flow goes from photo to STL in three steps", async ({ page }) => {
  await uploadAndWaitForContour(page);
  await expect(page.getByTestId("easy-create-button")).toBeEnabled();
  await page.getByTestId("easy-create-button").click();

  await expect(page.getByTestId("easy-flow")).toHaveAttribute("data-step", "fertig");
  await expect(page.getByTestId("easy-flow")).toContainText("nass 136,4 mm");
  await expect(page.getByTestId("easy-download-button")).toBeEnabled();
  await page.getByTestId("easy-view-photo").click();
  await expect(page.getByTestId("easy-photo-comparison")).toBeVisible();
  await expect.poll(() => page.getByTestId("easy-photo-comparison").evaluate((canvas: HTMLCanvasElement) => canvas.width)).toBeGreaterThan(100);
  await page.getByTestId("easy-view-3d").click();
  await expect(page.getByTestId("easy-photo-comparison")).toHaveCount(0);
  await expect(page.getByTestId("easy-3d").locator("canvas")).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("easy-download-button").click(),
  ]);
  const { dimensions } = inspectBinaryStl(await readStl(download));
  const [width, thickness, height] = dimensions.map(value => Number(value.toFixed(1)));
  expect(thickness).toBe(4.2);
  expect(download.suggestedFilename()).toBe(`Rib_${height}x${width}x${thickness}mm.stl`);
  await expect(page.locator("dl dd")).toHaveText([height, width, thickness].map(value => value.toLocaleString("de-DE") + " mm"));
  await expect(page.getByTestId("easy-download-name")).toContainText(download.suggestedFilename());
});

test("the photo check reports after detection and offers a new photo", async ({ page }) => {
  await uploadAndWaitForContour(page);
  const check = page.getByTestId("photo-check");
  await expect(check).toBeVisible();
  // Das Ergebnis hängt vom Testbild ab; entscheidend ist, dass es erscheint und nie blockiert.
  await expect(page.getByTestId("easy-create-button")).toBeEnabled();
  if ((await check.getAttribute("data-state")) === "hinweise") {
    await page.getByTestId("photo-check-new-photo").click();
    await expect(page.getByTestId("easy-flow")).toHaveAttribute("data-step", "foto");
  }
});

test("vessel height and shrinkage set the rib height", async ({ page }) => {
  await uploadAndWaitForContour(page);
  const input = page.getByTestId("easy-height-input");
  await input.fill("90");
  await input.press("Enter");
  await expect(page.getByTestId("easy-height-confirmed")).not.toBeChecked();
  await expect(page.getByTestId("easy-create-button")).toBeDisabled();
  await page.getByTestId("easy-height-confirmed").check();
  await page.getByTestId("easy-material-toggle").click();
  await page.getByTestId("easy-shrinkage-preset").selectOption("none");
  await page.getByTestId("easy-create-button").click();
  await expect(page.getByTestId("easy-flow")).toContainText("nass 90 mm");
});

test("photo tips appear before the camera and can be switched off", async ({ page }) => {
  await page.goto("/?e2eMockSegmenter=1");
  await page.getByTestId("easy-camera-button").click();
  await expect(page.getByTestId("photo-tips")).toBeVisible();

  await page.getByLabel("Nicht mehr anzeigen").check();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByTestId("photo-tips-confirm").click(),
  ]);
  await expect(page.getByTestId("photo-tips")).toBeHidden();
  await chooser.setFiles(fixturePath);
  await expect(page.getByTestId("easy-flow")).toHaveAttribute("data-step", "kontur");

  // Beim nächsten Mal öffnet die Kamera direkt.
  await page.reload();
  const [secondChooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByTestId("easy-camera-button").click(),
  ]);
  expect(secondChooser).toBeTruthy();
  await expect(page.getByTestId("photo-tips")).toBeHidden();
});

test("on a phone the side can be switched and a wrong detection corrected", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await uploadAndWaitForContour(page);

  await page.getByTestId("easy-side-toggle").click();
  await expect(page.getByTestId("easy-create-button")).toBeEnabled();

  await page.getByTestId("easy-correction-button").click();
  await expect(page.getByTestId("easy-contour-status")).toHaveText("Tippe mitten ins Gefäß");
  const canvas = page.getByTestId("easy-canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Canvas bounding box fehlt");
  await canvas.click({ position: { x: box.width * 0.45, y: box.height * 0.55 } });
  await expect(page.getByTestId("easy-contour-status")).toHaveText("Kontur erkannt");

  await page.getByTestId("easy-create-button").click();
  await expect(page.getByTestId("easy-download-button")).toBeEnabled();
});

test("pro mode keeps the work and can switch back", async ({ page }) => {
  await uploadAndWaitForContour(page);
  await page.getByTestId("easy-create-button").click();
  await page.getByTestId("easy-pro-button").click();

  await expect(page).toHaveURL(/modus=pro/);
  await expect(page.getByTestId("download-button")).toBeEnabled();
  await expect(page.getByTestId("shape-boost-slider")).toBeVisible();

  await page.getByTestId("easy-mode-button").click();
  await expect(page.getByTestId("easy-flow")).toHaveAttribute("data-step", "fertig");
  await expect(page).not.toHaveURL(/modus=pro/);
});


test("mobile anchor edits can be undone and reset without losing the measured height", async ({ page }) => {
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args: Parameters<typeof original>) {
      original.apply(this, args);
      if (this.canvas.dataset.testid !== "easy-canvas" || !/^Start/.test(args[0])) return;
      const transform = this.getTransform();
      // Record the rendered label position, in canvas pixels, independently of React state.
      this.canvas.dataset.startLabel = JSON.stringify({ x: args[1] * transform.a + transform.e, y: args[2] * transform.d + transform.f });
    };
  });
  const anchor = () => page.getByTestId("easy-canvas").evaluate((canvas: HTMLCanvasElement) => {
    const label = JSON.parse(canvas.dataset.startLabel!);
    const rect = canvas.getBoundingClientRect();
    return { x: rect.x + label.x / canvas.width * rect.width - 14, y: rect.y + label.y / canvas.height * rect.height };
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await uploadAndWaitForContour(page);
  await expect(page.getByTestId("easy-undo")).toBeDisabled();
  await page.getByTestId("easy-canvas").scrollIntoViewIfNeeded();
  const before = await anchor();
  await page.mouse.move(before.x, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x, before.y + 45, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId("easy-undo")).toBeEnabled();
  const moved = await anchor();
  expect(moved.y - before.y).toBeGreaterThan(25);
  await page.getByTestId("easy-reset-anchors").click();
  await page.getByTestId("easy-canvas").scrollIntoViewIfNeeded();
  const reset = await anchor();
  const box = await page.getByTestId("easy-canvas").boundingBox();
  expect(box).toBeTruthy();
  await page.getByTestId("easy-undo").click();
  await page.getByTestId("easy-canvas").scrollIntoViewIfNeeded();
  const undone = await anchor();
  const afterBox = await page.getByTestId("easy-canvas").boundingBox();
  expect((undone.y - afterBox!.y) - (reset.y - box!.y)).toBeGreaterThan(25);
  await expect(page.getByTestId("easy-undo")).toBeDisabled();
  await expect(page.getByTestId("easy-height-confirmed")).toBeChecked();
});

test("photo edge edits survive mode switches and stay bound to the photo and side", async ({ page }) => {
  await uploadAndWaitForContour(page);
  await page.getByTestId("easy-create-button").click();
  async function bytes() {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("easy-download-button").click()]);
    return readStl(download);
  }
  const automatic = await bytes();
  await page.getByRole("button", { name: "Kontur von Hand verfeinern" }).click();
  const dialog = page.getByRole("dialog");
  const svg = page.getByTestId("edge-editor-image");
  async function position(fraction: number) {
    return svg.evaluate((node, fraction) => {
      const curve = node.querySelector("polyline")!;
      const point = curve.getPointAtLength(curve.getTotalLength() * fraction).matrixTransform(curve.getScreenCTM()!);
      return { x: point.x, y: point.y };
    }, fraction);
  }
  await page.getByRole("button", { name: "Optionen" }).click();
  await page.getByRole("button", { name: "Detailwerkzeuge" }).click();
  await dialog.getByRole("button", { name: "Rille fixieren" }).click();
  const pin = await position(.58);
  await page.mouse.click(pin.x, pin.y);
  await expect(svg.locator("circle")).toHaveCount(1);
  await dialog.getByRole("button", { name: "Punkt ziehen" }).click();
  const point = await position(.46);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 12, point.y);
  await page.mouse.up();
  await dialog.getByRole("button", { name: "Übernehmen" }).click();
  await dialog.getByRole("button", { name: "Abschnitt nachzeichnen" }).click();
  const trace = await position(.52);
  await page.mouse.move(trace.x, trace.y);
  await page.mouse.down();
  await page.mouse.move(trace.x - 4, trace.y + 16, { steps: 6 });
  await page.mouse.up();
  await dialog.getByRole("button", { name: "Verwerfen" }).click();
  await dialog.getByRole("button", { name: "Schließen" }).click();
  const edited = await bytes();
  expect(edited.equals(automatic)).toBe(false);
  await page.getByTestId("easy-pro-link").click();
  await page.getByRole("button", { name: "Linie verfeinern" }).click();
  await dialog.getByRole("button", { name: "Rückgängig" }).click();
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await page.getByTestId("easy-mode-button").click();
  expect((await bytes()).equals(automatic)).toBe(true);
});

test.describe("touch correction", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("offset cursor reaches both ends and saves the selected distance", async ({page}) => {
    await uploadAndWaitForContour(page);
    const open = page.getByRole("button", {name: "Kontur von Hand verfeinern"});
    await open.click();
    const surface = page.getByLabel("Zeichenfläche");
    const touch = await page.context().newCDPSession(page);
    for (const offset of [112, 176]) {
      if (offset === 176) {
        await page.getByRole("button", {name:"Optionen"}).click();
        await page.getByLabel("Daumenversatz").fill("176");
        await page.getByRole("button", {name:"Optionen"}).click();
      }
      const ends = await surface.locator("circle").evaluateAll(nodes => nodes.map(node => {
        const rect = node.getBoundingClientRect();
        return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};
      }));
      const bounds = await surface.boundingBox();
      expect(ends[1].y+offset).toBeLessThan(bounds!.y+bounds!.height);
      await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:ends[0].x,y:ends[0].y+offset}]});
      const cursor = page.getByTestId("drawing-cursor");
      await expect(cursor).toBeVisible();
      const box = await cursor.boundingBox();
      expect(Math.abs(box!.y+box!.height/2-ends[0].y)).toBeLessThan(1.5);
      await touch.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:ends[1].x,y:ends[1].y+offset}]});
      await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await expect(page.getByRole("button",{name:"Übernehmen"})).toBeEnabled();
    }
    await page.getByRole("button",{name:"Vergleichen"}).click();
    await expect(surface.locator("[stroke-dasharray]")).toHaveCount(1);
    await page.getByRole("button",{name:"Übernehmen"}).click();
    await open.click();
    await page.getByRole("button",{name:"Optionen"}).click();
    await expect(page.getByLabel("Daumenversatz")).toHaveValue("176");
  });

  test("accept a redrawn section and isolate it by side and photo", async ({ page }) => {
    await uploadAndWaitForContour(page);
    await page.getByTestId("easy-create-button").click();
    await page.getByTestId("easy-pro-link").click();
    const open = page.getByRole("button", { name: "Linie verfeinern" });
    await open.click();
    const dialog = page.getByRole("dialog");
    await page.getByRole("button", { name: "Optionen" }).click();
    await page.getByRole("button", { name: "Detailwerkzeuge" }).click();
    await dialog.getByLabel("Zoom").fill("3");
    await dialog.getByRole("button", { name: "Abschnitt nachzeichnen" }).tap();
    const svg = page.getByTestId("edge-editor-image");
    const line = svg.locator("polyline");
    const initial = await line.getAttribute("points");
    const point = await svg.evaluate(node => {
      const curve = node.querySelector("polyline")!;
      const box = (node as SVGSVGElement).viewBox.baseVal;
      const y = box.y + box.height / 2;
      const samples = Array.from(curve.points);
      const nearest = samples.reduce((a, b) => Math.abs(a.y - y) < Math.abs(b.y - y) ? a : b);
      const p = nearest.matrixTransform(curve.getScreenCTM()!);
      return { x: p.x, y: p.y };
    });
    const touch = await page.context().newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: point.x + 30, y: point.y }] });
    const loupe = dialog.locator('svg[aria-hidden="true"]');
    await expect(loupe.locator("circle")).toBeVisible();
    await expect(loupe.locator("path")).toBeVisible();
    for (let i = 1; i <= 5; i++) {
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchMove", touchPoints: [{ x: point.x + 30 + i, y: point.y + i * 8 }],
      });
    }
    await expect(dialog.locator('svg[aria-hidden="true"]')).toBeVisible();
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await dialog.getByRole("button", { name: "Vor Änderung" }).tap();
    await expect(line).toHaveAttribute("points", initial!);
    await dialog.getByRole("button", { name: "Arbeitskante", exact: true }).tap();
    await expect(line).not.toHaveAttribute("points", initial!);
    await dialog.getByRole("button", { name: "Übernehmen" }).tap();
    await dialog.getByRole("button", { name: "Schließen" }).tap();

    const left = page.getByTestId("side-left-button"), right = page.getByTestId("side-right-button");
    const firstLeft = await left.getAttribute("aria-pressed");
    const other = firstLeft === "true" ? right : left;
    const original = firstLeft === "true" ? left : right;
    await other.dispatchEvent("click");
    await open.click();
    await expect(dialog.getByRole("button", { name: "Rückgängig" })).toBeDisabled();
    await dialog.getByRole("button", { name: "Schließen" }).tap();
    await original.dispatchEvent("click");
    await open.click();
    await expect(dialog.getByRole("button", { name: "Rückgängig" })).toBeEnabled();
    await dialog.getByRole("button", { name: "Schließen" }).tap();
    await page.getByTestId("easy-mode-button").dispatchEvent("click");
    const [download] = await Promise.all([
      page.waitForEvent("download"), page.getByTestId("easy-download-button").click(),
    ]);
    expect(inspectBinaryStl(await readStl(download)).dimensions[1]).toBeCloseTo(4.2, 2);
    await page.getByRole("button", { name: "Neues Foto" }).click();
    await page.getByTestId("easy-upload-input").setInputFiles(fixturePath);
    await expect(page.getByTestId("easy-contour-status")).toHaveText("Kontur erkannt");
    await page.getByTestId("easy-height-confirmed").check();
    await page.getByTestId("easy-create-button").click();
    await page.getByTestId("easy-pro-link").click();
    await open.click();
    await expect(dialog.getByRole("button", { name: "Rückgängig" })).toBeDisabled();
  });
});

test("the native gallery picker decodes an iPhone HEIC and recovers from an unreadable file", async ({ page }) => {
  await page.goto("/?e2eMockSegmenter=1");
  const input = page.getByLabel("Foto aus Galerie oder Datei wählen");
  await input.setInputFiles({ name: "broken.jpg", mimeType: "image/jpeg", buffer: Buffer.from("broken") });
  await expect(page.getByRole("status")).toContainText("konnte nicht geöffnet werden");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), input.click()]);
  await chooser.setFiles(path.join(__dirname, "fixtures", "sample-cup.heic"));
  await expect(page.getByTestId("easy-contour-status")).toHaveText("Kontur erkannt");
});

test("photo paste, narrow dimensions and optional bores reach the downloadable STL", async ({ page }) => {
  await page.goto("/?e2eMockSegmenter=1");
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 220;
    canvas.height = 280;
    const blob = await new Promise<Blob>(resolve => canvas.toBlob(value => resolve(value!)));
    const data = new DataTransfer();
    data.items.add(new File([blob], "cup.png", { type: blob.type }));
    document.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
  });
  await expect(page.getByTestId("easy-contour-status")).toHaveText("Kontur erkannt");
  await expect(page.getByRole("button", { name: "Kontur von Hand verfeinern" })).toBeVisible();
  await page.getByTestId("easy-height-confirmed").check();
  await page.getByTestId("easy-create-button").click();
  const width = page.getByLabel("Gewünschte Breite");
  await expect(width).toHaveValue("40");
  const holes = page.getByRole("checkbox", { name: "Zwei Grifflöcher" });
  await expect(holes).toBeChecked();
  const download = async () => {
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByTestId("easy-download-button").click()]);
    return readStl(file);
  };
  const enabled = await download();
  expect(inspectBinaryStl(enabled).dimensions[0]).toBeCloseTo(40, 0);
  await holes.uncheck();
  const solid = await download();
  expect(inspectBinaryStl(solid).triangleCount).toBeLessThan(inspectBinaryStl(enabled).triangleCount);
  await page.getByTestId("easy-pro-link").click();
  await expect(page.getByTestId("rib-profile-svg").locator("circle")).toHaveCount(0);
  await holes.check();
  await expect(page.getByTestId("rib-profile-svg").locator("circle")).toHaveCount(2);
  await page.getByTestId("easy-mode-button").click();
  expect((await download()).equals(enabled)).toBe(true);
  await width.fill("35");
  await width.press("Enter");
  expect(inspectBinaryStl(await download()).dimensions[0]).toBeCloseTo(35, 0);
});

test("a contour can be set and exported while the model is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "Worker", { value: class { postMessage() {} terminate() {} } });
  });
  await page.goto("/");
  await page.getByTestId("easy-upload-input").setInputFiles(fixturePath);
  await page.getByRole("button", { name: "Kontur von Hand setzen" }).click();
  const svg = page.getByLabel("Gefäßkante im Foto setzen");
  const points = await svg.evaluate(node => {
    const element = node as SVGSVGElement;
    const { width, height } = element.viewBox.baseVal;
    return [[0.35, 0.18], [0.30, 0.5], [0.32, 0.85]].map(([x, y]) => {
      const point = new DOMPoint(x * width, y * height).matrixTransform(element.getScreenCTM()!);
      return { x: point.x, y: point.y };
    });
  });
  for (const point of points) await page.mouse.click(point.x, point.y);
  await page.getByLabel("Gefäßseite").selectOption("left");
  await page.getByRole("button", { name: "Kontur übernehmen" }).click();
  await expect(page.getByTestId("easy-contour-status")).toHaveText("Kontur von Hand gesetzt");
  await page.getByRole("button", { name: "Kontur von Hand verfeinern" }).click();
  await page.getByRole("button", { name: "Optionen" }).click();
  await page.getByRole("button", { name: "Detailwerkzeuge" }).click();
  await expect(page.getByRole("button", { name: "Abschnitt nachzeichnen" })).toBeVisible();
  await page.getByRole("button", { name: "Schließen" }).click();
  await page.getByTestId("easy-height-confirmed").check();
  await page.getByTestId("easy-create-button").click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByTestId("easy-download-button").click()]);
  expect(inspectBinaryStl(await readStl(file)).dimensions[2]).toBeCloseTo(120 / .88, 1);
});

test("set a straight section at the anchor step and export it", async ({ page }) => {
  await uploadAndWaitForContour(page);
  await page.getByRole("button", { name: "Kontur von Hand verfeinern" }).click();
  await page.getByRole("button", { name: "Gerade setzen" }).click();
  const surface = page.getByLabel("Zeichenfläche");
  const points = await surface.locator("polyline").evaluate(line => [0.2, 0.75].map(t => {
    const curve = line as SVGPolylineElement;
    const p = curve.getPointAtLength(curve.getTotalLength() * t).matrixTransform(curve.getScreenCTM()!);
    return { x: p.x + 5, y: p.y };
  }));
  for (const point of points) await page.mouse.click(point.x, point.y);
  await page.getByRole("button", { name: "Übernehmen" }).click();
  await expect(page.getByTestId("easy-flow")).toHaveAttribute("data-step", "kontur");
  await page.getByTestId("easy-create-button").click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByTestId("easy-download-button").click()]);
  expect(inspectBinaryStl(await readStl(file)).dimensions[1]).toBeCloseTo(4.2, 1);
});
