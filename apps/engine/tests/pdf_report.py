import os
from datetime import datetime, timezone
from fpdf import FPDF


def safe_text(value: str) -> str:
    if not value:
        return ""
    return str(value).encode("latin-1", errors="replace").decode("latin-1")


def generate_pdf_report(report_data: dict, pdf_path: str, desktop_path: str, mobile_path: str):
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_margins(left=12, top=12, right=12)
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    page_w = 186  # 210mm A4 width - 12mm left - 12mm right

    # Header Banner
    pdf.set_fill_color(15, 23, 42)
    pdf.rect(0, 0, 210, 34, style="F")
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 17)
    pdf.set_xy(12, 8)
    pdf.cell(page_w, 8, "TestPilot - Website Quality & Maintenance Report", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.set_x(12)
    pdf.cell(page_w, 6, "Find Bugs Before Your Users Do. | Automated Browser Inspection Proof", new_x="LMARGIN", new_y="NEXT")

    # Project Metadata
    pdf.set_text_color(30, 41, 59)
    pdf.set_xy(12, 40)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(page_w, 7, safe_text(f"Project: {report_data.get('project_name', 'Website')}"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.set_x(12)
    pdf.cell(page_w, 6, safe_text(f"Target URL: {report_data.get('target_url', '')}"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_x(12)
    pdf.cell(page_w, 6, safe_text(f"Final URL: {report_data.get('final_url', '')}"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_x(12)
    pdf.cell(page_w, 6, safe_text(f"Generated (UTC): {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S')} UTC"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_x(12)
    pdf.cell(
        page_w,
        6,
        safe_text(f"Overall Result: {report_data.get('overall_status', 'UNKNOWN')}  |  Duration: {report_data.get('duration_ms', 0)} ms"),
        new_x="LMARGIN",
        new_y="NEXT",
    )

    # Summary Box
    summary = report_data.get("summary", {})
    pdf.ln(3)
    pdf.set_x(12)
    pdf.set_fill_color(241, 245, 249)
    pdf.set_font("Helvetica", "B", 10)
    summary_line = (
        f"Total Checks: {summary.get('total', 0)}   |   "
        f"Passed: {summary.get('passed', 0)}   |   "
        f"Failed: {summary.get('failed', 0)}   |   "
        f"Warnings: {summary.get('warnings', 0)}   |   "
        f"Info: {summary.get('info', 0)}"
    )
    pdf.cell(page_w, 10, summary_line, border=1, new_x="LMARGIN", new_y="NEXT", align="C", fill=True)

    # Detailed Check Findings
    pdf.ln(5)
    pdf.set_x(12)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(page_w, 8, "Detailed Check Results & Recommendations", new_x="LMARGIN", new_y="NEXT")

    for chk in report_data.get("checks", []):
        status = chk.get("status", "INFO")
        if status == "FAIL":
            pdf.set_text_color(185, 28, 28)
        elif status == "WARNING":
            pdf.set_text_color(180, 83, 9)
        elif status == "PASS":
            pdf.set_text_color(21, 128, 61)
        else:
            pdf.set_text_color(51, 65, 85)

        pdf.set_x(12)
        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(
            page_w,
            6,
            safe_text(f"[{status}] {chk.get('name', '')} ({chk.get('severity', 'Informational')})"),
            new_x="LMARGIN",
            new_y="NEXT",
        )

        pdf.set_text_color(30, 41, 59)
        pdf.set_font("Helvetica", "", 9)
        pdf.set_x(12)
        pdf.multi_cell(page_w, 5, safe_text(f"Details: {chk.get('description', '')}"), new_x="LMARGIN", new_y="NEXT")
        if chk.get("evidence"):
            pdf.set_x(12)
            pdf.multi_cell(page_w, 5, safe_text(f"Evidence: {chk.get('evidence', '')}"), new_x="LMARGIN", new_y="NEXT")
        if chk.get("recommendation"):
            pdf.set_x(12)
            pdf.set_font("Helvetica", "I", 9)
            pdf.multi_cell(page_w, 5, safe_text(f"Recommendation: {chk.get('recommendation', '')}"), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(2)

    # Visual Proof Screenshots
    pdf.add_page()
    pdf.set_x(12)
    pdf.set_font("Helvetica", "B", 13)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(page_w, 8, "Visual Proof - Captured Browser Screenshots", new_x="LMARGIN", new_y="NEXT")

    if os.path.exists(desktop_path):
        pdf.set_x(12)
        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(page_w, 6, "Desktop Viewport (1440 x 900)", new_x="LMARGIN", new_y="NEXT")
        pdf.image(desktop_path, x=12, w=184)
        pdf.ln(6)

    if os.path.exists(mobile_path):
        if pdf.get_y() > 165:
            pdf.add_page()
        pdf.set_x(12)
        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(page_w, 6, "Mobile Viewport (390 x 844)", new_x="LMARGIN", new_y="NEXT")
        pdf.image(mobile_path, x=12, w=68)
        pdf.ln(4)

    # Scope Limitations Disclaimer
    pdf.ln(4)
    pdf.set_x(12)
    pdf.set_font("Helvetica", "I", 8)
    pdf.set_text_color(100, 116, 139)
    pdf.multi_cell(page_w, 4, safe_text(f"Scope Note: {report_data.get('limitations_note', '')}"), new_x="LMARGIN", new_y="NEXT")

    pdf.output(pdf_path)
