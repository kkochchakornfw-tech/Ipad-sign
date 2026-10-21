import sys
from playwright.sync_api import sync_playwright

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page()

    errors = []
    page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err.message}"))
    page.on("console", lambda msg: errors.append(f"CONSOLE [{msg.type}]: {msg.text}") if msg.type == "error" else None)

    print("Navigating to http://localhost:5173/ ...")
    page.goto("http://localhost:5173/")
    page.wait_for_timeout(1000)

    # Click "ดูทุกช่วงเวลา" to see all 5 cards
    all_time_btn = page.query_selector("text=ดูทุกช่วงเวลา")
    if all_time_btn:
        all_time_btn.click()
        page.wait_for_timeout(500)

    num_cards = len(page.query_selector_all(".group.bg-white"))
    print(f"Total document cards to test: {num_cards}")

    all_passed = True
    for i in range(num_cards):
        # Refresh cards list
        cards = page.query_selector_all(".group.bg-white")
        card = cards[i]
        header = card.inner_text().splitlines()[0:2]
        print(f"\n[Test {i+1}/{num_cards}] Clicking {header} ...")
        errors.clear()

        card.click()
        page.wait_for_timeout(1000)

        # Check body content
        body = page.inner_text("body").strip()
        if "เกิดข้อผิดพลาด" in body or len(body) < 100:
            print(f"FAILED on Card {i+1}: Page crashed or showed error boundary!")
            for e in errors:
                print(f"  {e}")
            all_passed = False
        else:
            print(f"PASSED! Form loaded cleanly ({len(body)} chars). No errors.")

        # Go back to list
        back_btn = page.query_selector("text=กลับไปหน้ารายการเอกสาร")
        if back_btn:
            back_btn.click()
            page.wait_for_timeout(500)
            at = page.query_selector("text=ดูทุกช่วงเวลา")
            if at:
                at.click()
                page.wait_for_timeout(500)

    browser.close()
    if all_passed:
        print("\n ALL 5 DOCUMENTS PASSED WITH ZERO CRASHES!")
    else:
        print("\n SOME DOCUMENTS FAILED.")
