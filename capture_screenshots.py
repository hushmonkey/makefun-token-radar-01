import asyncio
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        # Use viewport that meets requirements: long side <= 1440, short side >= 800
        page = await browser.new_page(viewport={"width": 1280, "height": 900})
        
        # 1. Board view
        await page.goto("http://localhost:8890/dashboard/", wait_until="networkidle")
        await page.wait_for_selector("tbody tr", timeout=10000)
        # Capture only viewport
        await page.screenshot(path="screenshots/1-board.png", clip={"x": 0, "y": 0, "width": 1280, "height": 900})
        print("Captured 1-board.png")
        
        # 2. Detail view - click first row
        await page.click("tbody tr:first-child")
        await page.wait_for_selector("dialog[open]", timeout=5000)
        await page.screenshot(path="screenshots/2-detail.png", clip={"x": 0, "y": 0, "width": 1280, "height": 900})
        print("Captured 2-detail.png")
        
        # Close detail dialog
        await page.click("button.close")
        await page.wait_for_selector("dialog[open]", state="detached", timeout=5000)
        
        # 3. Filtered view - search for "lending"
        await page.fill("#q", "lending")
        await page.wait_for_timeout(500)
        await page.screenshot(path="screenshots/3-filtered.png", clip={"x": 0, "y": 0, "width": 1280, "height": 900})
        print("Captured 3-filtered.png")
        
        # 4. Live token view
        await page.click('button[aria-pressed="false"]:has-text("Live token")')
        await page.wait_for_timeout(500)
        await page.screenshot(path="screenshots/4-live.png", clip={"x": 0, "y": 0, "width": 1280, "height": 900})
        print("Captured 4-live.png")
        
        await browser.close()

asyncio.run(main())
