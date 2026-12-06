// Shared Playwright loader. Points Playwright at ~/.mudesign/browsers when setup put
// Chromium there, so the browser survives plugin updates and is shared by projects.

import fs from 'node:fs';
import { importDep } from './deps.mjs';
import { browsersDir } from './paths.mjs';

export async function launchChromium() {
  if (fs.existsSync(browsersDir())) process.env.PLAYWRIGHT_BROWSERS_PATH ||= browsersDir();
  const pw = await importDep('playwright', 'screenshots');
  const chromium = pw.chromium || pw.default?.chromium;
  try {
    return await chromium.launch({ headless: true });
  } catch (err) {
    if (/Executable doesn't exist|install/i.test(err.message)) {
      const e = new Error('Chromium for screenshots is not installed. Run /mudesign:setup (browser step).');
      e.code = 'MISSING_BROWSER';
      throw e;
    }
    throw err;
  }
}
