const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.log('CONSOLE_ERROR:', msg.text());
    }
  });
  
  page.on('pageerror', error => {
    console.log('PAGE_CRASH_ERROR:', error.message, '\nSTACK:\n', error.stack);
  });

  // Try localhost:5173
  console.log('Opening http://localhost:5173/ ...');
  await page.goto('http://localhost:5173/');
  await page.waitForTimeout(1000);

  // Check buttons
  console.log('Checking cards on DocumentList...');
  const cards = await page.$$('.cursor-pointer');
  console.log('Found clickable cards:', cards.length);

  // Click on "ดูทุกช่วงเวลา" to see all 5 documents
  const allTimeBtn = await page.$('text=ดูทุกช่วงเวลา');
  if (allTimeBtn) {
    console.log('Clicking "ดูทุกช่วงเวลา"...');
    await allTimeBtn.click();
    await page.waitForTimeout(500);
  }

  // Find all document titles
  const docTitles = await page.$$eval('h3', headings => headings.map(h => h.innerText));
  console.log('Document titles visible:', docTitles);

  for (const title of docTitles) {
    console.log(`\n--- Testing click on document: "${title}" ---`);
    try {
      const docElement = await page.$(`text=${title}`);
      if (docElement) {
        await docElement.click();
        await page.waitForTimeout(1000);
        
        // Check if there is an error on page
        const isBlank = await page.evaluate(() => document.body.innerText.trim() === '');
        if (isBlank) {
          console.log(`CRASH DETECTED for "${title}"! Page is BLANK.`);
        } else {
          console.log(`Document "${title}" loaded successfully!`);
          // Click back
          const backBtn = await page.$('text=กลับไปหน้ารายการเอกสาร');
          if (backBtn) {
            await backBtn.click();
            await page.waitForTimeout(500);
            // Click "ดูทุกช่วงเวลา" again
            const allBtn = await page.$('text=ดูทุกช่วงเวลา');
            if (allBtn) await allBtn.click();
          }
        }
      }
    } catch (e) {
      console.log(`Error testing ${title}:`, e.message);
    }
  }

  await browser.close();
  console.log('\nTesting complete.');
})();
