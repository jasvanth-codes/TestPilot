import argparse
import json
import os
import sys
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright
from tests.checks import run_all_checks
from tests.pdf_report import generate_pdf_report


def main():
    parser = argparse.ArgumentParser(description="TestPilot Playwright Website Quality Engine")
    parser.add_argument("--url", required=True, help="Target HTTP/HTTPS URL")
    parser.add_argument("--project", default="Website Project", help="Project name")
    parser.add_argument("--run-id", required=True, help="Unique test run identifier")
    args = parser.parse_args()

    base_dir = os.path.dirname(os.path.abspath(__file__))
    reports_dir = os.path.join(base_dir, "reports")
    screenshots_dir = os.path.join(base_dir, "screenshots")
    os.makedirs(reports_dir, exist_ok=True)
    os.makedirs(screenshots_dir, exist_ok=True)

    desktop_file = f"{args.run_id}_desktop.png"
    mobile_file = f"{args.run_id}_mobile.png"
    video_file = f"{args.run_id}_desktop.webm"
    pdf_file = f"{args.run_id}.pdf"
    json_file = f"{args.run_id}.json"

    desktop_path = os.path.join(screenshots_dir, desktop_file)
    mobile_path = os.path.join(screenshots_dir, mobile_file)
    video_path = os.path.join(screenshots_dir, video_file)
    pdf_path = os.path.join(reports_dir, pdf_file)
    json_path = os.path.join(reports_dir, json_file)

    with sync_playwright() as p:
        scan_result = run_all_checks(p, args.url, desktop_path, mobile_path, video_path=video_path)

    full_report = {
        "run_id": args.run_id,
        "project_name": args.project,
        "target_url": args.url,
        "tested_at": datetime.now(timezone.utc).isoformat(),
        "desktop_screenshot": desktop_file,
        "mobile_screenshot": mobile_file,
        "video_recording": scan_result.get("video_recording"),
        "pdf_report": pdf_file,
        **scan_result,
    }

    generate_pdf_report(full_report, pdf_path, desktop_path, mobile_path)

    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(full_report, f, indent=2)

    print(json.dumps({"status": "completed", "run_id": args.run_id, "overall_status": full_report["overall_status"]}))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ENGINE_ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
