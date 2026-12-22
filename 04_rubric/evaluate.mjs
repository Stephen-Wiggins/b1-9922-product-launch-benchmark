import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, execSync } from "node:child_process";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SOL_DIR = path.join(ROOT, "03_reference_solution");
const require = createRequire(path.join(SOL_DIR, "package.json"));
const { chromium } = require("playwright");
const MAC_CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function srgbLuminance(rgbStr) {
  const m = rgbStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return 0;
  const ch = [Number(m[1]), Number(m[2]), Number(m[3])].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function contrastRatio(fg, bg) {
  const l1 = srgbLuminance(fg);
  const l2 = srgbLuminance(bg);
  return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server timeout at ${url}`);
}

async function run() {
  const results = [];
  const record = (id, pass, detail) => results.push({ id, status: pass ? "PASS" : "FAIL", detail });

  // Q-10 SHA-256 parity
  let mismatch = 0;
  for (const name of ["modules.json", "editions.json", "payback_curve.json"]) {
    if (sha256(path.join(ROOT, "02_assets/data", name)) !== sha256(path.join(SOL_DIR, "src/data", name))) mismatch++;
  }
  for (const f of fs.readdirSync(path.join(ROOT, "02_assets/diagrams"))) {
    if (f.endsWith(".svg") && sha256(path.join(ROOT, "02_assets/diagrams", f)) !== sha256(path.join(SOL_DIR, "public/diagrams", f))) mismatch++;
  }
  record("Q-10", mismatch === 0, `assetMismatch=${mismatch}`);

  // Q-09 Real typecheck & build
  let buildOk = false;
  try {
    execSync("npm run typecheck && npm run build", { cwd: SOL_DIR, stdio: "pipe" });
    buildOk = fs.existsSync(path.join(SOL_DIR, "dist/index.html"));
  } catch {}
  record("Q-09", buildOk, `tscAndViteBuildExit0=${buildOk}`);

  const proc = spawn("npm", ["run", "preview"], { cwd: SOL_DIR, stdio: "ignore", detached: true });
  const baseUrl = "http://127.0.0.1:4191";
  let browser;
  try {
    await waitForServer(baseUrl);
    browser = await chromium.launch(fs.existsSync(MAC_CHROME) ? { executablePath: MAC_CHROME, headless: true } : { headless: true });
    const ssDir = path.join(ROOT, "docs/screenshots");
    fs.mkdirSync(ssDir, { recursive: true });

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await ctx.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
    page.on("pageerror", (e) => pageErrors.push(String(e)));

    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.waitForSelector(".hero-panel");

    const hdrBg = await page.$eval(".site-header", (el) => getComputedStyle(el).backgroundColor);
    record("V-01", hdrBg === "rgb(24, 24, 27)", `hdrBg=${hdrBg}`);

    const ctaStyle = await page.$eval('[data-testid="hero-search-btn"]', (el) => ({ bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color }));
    record("V-02", ctaStyle.bg === "rgb(194, 65, 12)", `ctaBg=${ctaStyle.bg}`);

    const bodyStyle = await page.evaluate(() => ({ fg: getComputedStyle(document.body).color, bg: getComputedStyle(document.body).backgroundColor }));
    const bodyCR = contrastRatio(bodyStyle.fg, bodyStyle.bg);
    const btnCR = contrastRatio(ctaStyle.fg, ctaStyle.bg);
    record("V-12", bodyCR >= 4.5 && btnCR >= 4.5, `body=${bodyCR}:1, btn=${btnCR}:1`);

    const kpiCount = await page.locator(".kpi-grid .card").count();
    record("V-03", kpiCount === 4, `kpis=${kpiCount}`);
    const catCount = await page.locator(".cat-grid .cat-card").count();
    record("V-04", catCount === 4, `cats=${catCount}`);

    const imgBroken = await page.evaluate(() => Array.from(document.images).filter((i) => !i.complete || i.naturalWidth === 0).length);
    record("V-05", imgBroken === 0, `brokenImgs=${imgBroken}`);

    const deskSW = await page.evaluate(() => document.documentElement.scrollWidth);
    record("V-10", deskSW <= 1440, `deskSW=${deskSW}`);
    await page.screenshot({ path: path.join(ssDir, "01_home_desktop.png"), fullPage: true });

    // Print CSS media hides header
    await page.emulateMedia({ media: "print" });
    const hdrPrintDisplay = await page.$eval(".site-header", (el) => getComputedStyle(el).display);
    record("V-09", hdrPrintDisplay === "none", `printHeader=${hdrPrintDisplay}`);
    await page.emulateMedia({ media: "screen" });

    // F-01 Hero search -> /specs?q=355nm
    await page.fill('[data-testid="hero-search-input"]', "355nm");
    await page.click('[data-testid="hero-search-btn"]');
    await page.waitForSelector('[data-testid="specs-count"]');
    const qUrl = page.url();
    const uvCount = await page.locator(".module-card").count();
    record("F-01", qUrl.includes("/specs?q=355nm") && uvCount === 1, `url=${qUrl}, uv=${uvCount}`);

    // F-02 Clear and test all 12 specs + Q-02
    await page.fill('[data-testid="specs-search-input"]', "");
    await page.waitForTimeout(100);
    const totalSpecs = await page.locator(".module-card").count();
    record("Q-02", totalSpecs === 12, `totalSpecs=${totalSpecs}`);

    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.click('.tag-chip:has-text("#hepa")');
    await page.waitForSelector('[data-testid="specs-count"]');
    const hepaCount = await page.locator(".module-card").count();
    record("F-02", page.url().includes("q=hepa") && hepaCount === 1, `hepa=${hepaCount}`);

    // F-03 + Q-03 Combo filter + reload persistence
    await page.fill('[data-testid="specs-search-input"]', "");
    await page.selectOption('[data-testid="specs-cat-select"]', "Optics");
    await page.selectOption('[data-testid="specs-tier-select"]', "Standard");
    await page.reload({ waitUntil: "networkidle" });
    const opticsStd = await page.locator(".module-card").count();
    record("F-03", page.url().includes("cat=Optics") && page.url().includes("tier=Standard"), `url=${page.url()}`);
    record("Q-03", opticsStd === 2, `opticsStd=${opticsStd}`);
    record("F-04", opticsStd === 2, `persisted=${opticsStd}`);

    // F-05/06/07 Modal open, copy, pin, Esc/btn/backdrop
    await page.click('.module-card >> nth=0');
    await page.waitForSelector('[role="dialog"]');
    await page.click('[data-testid="copy-snippet-btn"]');
    const copiedTxt = await page.textContent('[data-testid="copy-snippet-btn"]');
    record("F-05", Boolean(copiedTxt && copiedTxt.includes("已复制")), `copy=${copiedTxt}`);
    await page.click('[data-testid="pin-module-btn"]');
    const pinTxt = await page.textContent('[data-testid="pin-module-btn"]');
    record("F-06", Boolean(pinTxt && pinTxt.includes("已加入")), `pin=${pinTxt}`);
    await page.screenshot({ path: path.join(ssDir, "02_specs_modal.png"), fullPage: true });
    await page.keyboard.press("Escape");
    const escClosed = (await page.locator('[role="dialog"]').count()) === 0;
    await page.click('.module-card >> nth=0');
    await page.click('[data-testid="modal-close"]');
    const btnClosed = (await page.locator('[role="dialog"]').count()) === 0;
    await page.click('.module-card >> nth=0');
    await page.click('[data-testid="modal-backdrop"]', { position: { x: 10, y: 10 } });
    const bgClosed = (await page.locator('[role="dialog"]').count()) === 0;
    record("F-07", escClosed && btnClosed && bgClosed, `esc=${escClosed},btn=${btnClosed},bg=${bgClosed}`);

    // /configurator V-06, V-07, F-08, F-09, Q-04, Q-07
    await page.click('header nav button:nth-child(3)');
    await page.waitForSelector('[data-testid="roi-svg"]');
    const dashAttr = await page.getAttribute('[data-testid="roi-baseline"]', "stroke-dasharray");
    const nodeCount = await page.locator(".roi-node").count();
    record("V-06", Boolean(dashAttr), `dash=${dashAttr}`);
    record("V-07", nodeCount === 10, `nodes=${nodeCount}`);
    record("Q-04", nodeCount === 10, `nodes=${nodeCount}`);

    const beforeTotal = await page.textContent('[data-testid="cfg-total-price"]');
    await page.selectOption('[data-testid="cfg-edition"]', "lab");
    await page.selectOption('[data-testid="cfg-pack"]', "carbon");
    const afterTotal = await page.textContent('[data-testid="cfg-total-price"]');
    record("F-08", beforeTotal !== afterTotal && afterTotal === "34400 RMB", `${beforeTotal}->${afterTotal}`);
    await page.screenshot({ path: path.join(ssDir, "03_configurator_roi.png"), fullPage: true });

    const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-testid="export-json-btn"]')]);
    const dlPath = await dl.path();
    const parsedJson = JSON.parse(fs.readFileSync(dlPath, "utf-8"));
    const jsonOk = parsedJson.edition === "lab" && parsedJson.enclosure === "enclosed" && parsedJson.materialPack === "carbon" && parsedJson.monthlyBatches === 20 && parsedJson.computed?.totalPriceCny === 34400 && parsedJson.computed?.paybackMonths === 1.4 && Array.isArray(parsedJson.pinnedModules) && parsedJson.pinnedModules.includes("mod-tof-autofocus");
    record("F-09", jsonOk, `file=${dl.suggestedFilename()}, total=${parsedJson.computed?.totalPriceCny}`);
    record("Q-07", jsonOk, `payback=${parsedJson.computed?.paybackMonths}, pins=${parsedJson.pinnedModules?.length}`);

    // /reserve V-08, F-10, Q-05, Q-06, F-11, F-12
    await page.click('header nav button:nth-child(4)');
    await page.waitForSelector('[data-testid="plan-card-pro"]');
    const proBorder = await page.$eval('[data-testid="plan-card-pro"]', (el) => getComputedStyle(el).borderTopWidth + " " + getComputedStyle(el).borderTopColor);
    record("V-08", proBorder.includes("2px") && proBorder.includes("rgb(194, 65, 12)"), `proBorder=${proBorder}`);

    const basePro = await page.textContent('[data-testid="plan-price-pro"]');
    await page.click('[data-testid="billing-toggle"]');
    const discPro = await page.textContent('[data-testid="plan-price-pro"]');
    record("F-10", basePro === "19600 RMB" && discPro === "16660 RMB", `${basePro}->${discPro}`);
    record("Q-05", basePro === "19600 RMB", `basePro=${basePro}`);
    record("Q-06", discPro === "16660 RMB", `discPro=${discPro}`);

    // F-11 validation traps
    await page.click('[data-testid="res-submit"]');
    const errEmptyName = (await page.locator('[data-testid="form-error"]').count()) === 1;
    await page.fill('[data-testid="res-name"]', "Lab Tester");
    await page.fill('[data-testid="res-email"]', "not-an-email");
    await page.click('[data-testid="res-submit"]');
    const errBadEmail = (await page.locator('[data-testid="form-error"]').count()) === 1;
    await page.fill('[data-testid="res-email"]', "buyer@voltforge.exam");
    await page.fill('[data-testid="res-units"]', "0");
    await page.click('[data-testid="res-submit"]');
    const errZeroUnits = (await page.locator('[data-testid="form-error"]').count()) === 1;
    record("F-11", errEmptyName && errBadEmail && errZeroUnits, `traps=${errEmptyName}/${errBadEmail}/${errZeroUnits}`);

    // F-12 Valid receipt with strict format VF-2026-XXXX
    await page.fill('[data-testid="res-units"]', "2");
    await page.click('[data-testid="res-submit"]');
    const receiptTxt = await page.textContent('[data-testid="res-receipt"]');
    const codeMatch = receiptTxt ? receiptTxt.match(/VF-2026-\d{4}/) : null;
    record("F-12", Boolean(codeMatch && codeMatch[0] === "VF-2026-1434"), `receipt=${codeMatch ? codeMatch[0] : "none"}`);

    // F-13 ZH/EN persistence
    await page.click('[data-testid="lang-toggle"]');
    await page.reload({ waitUntil: "networkidle" });
    const htmlLang = await page.evaluate(() => document.documentElement.lang);
    record("F-13", htmlLang === "en", `htmlLang=${htmlLang}`);

    // Mobile 390px V-11, F-14, Q-08
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    const mobSW = await page.evaluate(() => document.documentElement.scrollWidth);
    record("V-11", mobSW <= 390, `mobSW=${mobSW}/390`);
    record("Q-08", deskSW <= 1440 && mobSW <= 390, `desk=${deskSW}, mob=${mobSW}`);
    await page.click('[data-testid="hamburger-btn"]');
    const drawerOpen = await page.$eval('[data-testid="mobile-drawer"]', (el) => el.classList.contains("open"));
    record("F-14", drawerOpen, `drawerOpen=${drawerOpen}`);
    await page.screenshot({ path: path.join(ssDir, "04_home_mobile_390.png"), fullPage: true });

    record("Q-01", consoleErrors.length === 0 && pageErrors.length === 0, `consoleErr=${consoleErrors.length}, pageErr=${pageErrors.length}`);

    const passed = results.filter((r) => r.status === "PASS").length;
    const summary = { benchmark: "B1-9922 VoltForge VF-X1 Pro Launch", total: results.length, passed, failed: results.length - passed, results };
    console.log(JSON.stringify(summary, null, 2));
    if (passed !== 36) process.exit(1);
  } finally {
    if (browser) await browser.close();
    try { process.kill(-proc.pid); } catch {}
  }
}
run().catch((e) => { console.error(e); process.exit(1); });
