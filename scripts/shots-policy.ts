/**
 * Dev helper: walks the AI & automation flow as the Ops Manager and screenshots each stage.
 * Usage: tsx scripts/shots-policy.ts <outDir>
 */
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

async function main() {
  const out = process.argv[2];
  const browser = await chromium.launch({ channel: "msedge" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  await page.goto(`${BASE}/login`);
  await page.getByRole("button", { name: /Priya Nair/ }).click();
  await page.waitForURL(/automation/);
  await page.goto(`${BASE}/settings?tab=ai`);
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${out}/settings_ai.png`, fullPage: true });
  await page.getByRole("radiogroup", { name: /Autonomy for Export report/ }).getByRole("radio", { name: "Recommend" }).click();
  await page.getByRole("button", { name: "Test in sandbox" }).click();
  await page.getByRole("dialog").waitFor();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/settings_sandbox.png` });
  console.log("ok");
  await browser.close();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
