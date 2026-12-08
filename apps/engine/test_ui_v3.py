from playwright.sync_api import sync_playwright

BASE_URL = "http://localhost:5173"

def run_ui_e2e():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()

        console_errors = []
        page.on("pageerror", lambda err: console_errors.append(str(err)))

        print("1. Opening Login Page...")
        page.goto(f"{BASE_URL}/login", wait_until="networkidle")
        demo_btn = page.get_by_role("button", name="Demo")
        if demo_btn.count() == 0:
            demo_btn = page.locator("button:has-text('Demo')").first
        demo_btn.click()
        page.wait_for_url("**/dashboard", timeout=10000)
        print("   -> Login & Redirect to /dashboard: PASS")

        routes = [
            ("/projects", "Projects"),
            ("/uptime", "Uptime Monitoring"),
            ("/issues", "Issues"),
            ("/ai-analyzer", "AI-Powered Bug Analyzer"),
            ("/analytics", "Website Health Analytics"),
            ("/visual-regression", "Visual Regression Testing"),
            ("/team", "Team Collaboration"),
            ("/subscription", "Subscription"),
            ("/settings", "Settings"),
        ]

        for idx, (path, heading_text) in enumerate(routes, start=2):
            page.goto(f"{BASE_URL}{path}", wait_until="networkidle")
            page.wait_for_timeout(400)
            body_text = page.inner_text("body")
            ok = heading_text.lower() in body_text.lower()
            print(f"{idx}. Route {path} ({heading_text}): {'PASS' if ok else 'FAIL'}")

        print(f"11. Uncaught Page JS Errors: {len(console_errors)} ({'PASS' if len(console_errors) == 0 else 'FAIL'})")
        browser.close()

if __name__ == "__main__":
    run_ui_e2e()