import argparse
import json
import os
from PIL import Image, ImageChops, ImageDraw, ImageStat


def compare_screenshots(baseline_path: str, current_path: str, diff_output_path: str, threshold_percent: float = 1.0):
    if not baseline_path or not os.path.exists(baseline_path):
        return {
            "status": "NO_BASELINE",
            "diff_percent": 0.0,
            "threshold_percent": threshold_percent,
            "changed_pixels": 0,
            "total_pixels": 0,
            "diff_file": None,
            "changed_regions": [],
            "note": "No approved baseline image exists yet for this viewport."
        }

    if not current_path or not os.path.exists(current_path):
        raise FileNotFoundError(f"Current screenshot not found: {current_path}")

    base_img = Image.open(baseline_path).convert("RGB")
    curr_img = Image.open(current_path).convert("RGB")

    # Normalize dimensions if page height changed slightly
    target_w = max(base_img.width, curr_img.width)
    target_h = max(base_img.height, curr_img.height)
    if base_img.size != (target_w, target_h):
        padded_base = Image.new("RGB", (target_w, target_h), (255, 255, 255))
        padded_base.paste(base_img, (0, 0))
        base_img = padded_base
    if curr_img.size != (target_w, target_h):
        padded_curr = Image.new("RGB", (target_w, target_h), (255, 255, 255))
        padded_curr.paste(curr_img, (0, 0))
        curr_img = padded_curr

    diff = ImageChops.difference(base_img, curr_img)
    gray = diff.convert("L")
    # Ignore minor sub-pixel anti-aliasing noise (< 18 intensity delta)
    mask = gray.point(lambda p: 255 if p > 18 else 0)

    hist = mask.histogram()
    changed_pixels = hist[255] if len(hist) > 255 else 0
    total_pixels = target_w * target_h
    diff_percent = round((changed_pixels / max(1, total_pixels)) * 100.0, 3)

    # Detect grid cells with visual changes to draw bounding boxes
    grid_cols, grid_rows = 12, 8
    cell_w = max(1, target_w // grid_cols)
    cell_h = max(1, target_h // grid_rows)
    changed_regions = []

    overlay = curr_img.convert("RGBA")
    tint = Image.new("RGBA", (target_w, target_h), (220, 38, 38, 0))
    tint_draw = ImageDraw.Draw(tint)

    for r in range(grid_rows):
        for c in range(grid_cols):
            x0 = c * cell_w
            y0 = r * cell_h
            x1 = target_w if c == grid_cols - 1 else (c + 1) * cell_w
            y1 = target_h if r == grid_rows - 1 else (r + 1) * cell_h
            cell_crop = mask.crop((x0, y0, x1, y1))
            stat = ImageStat.Stat(cell_crop)
            if stat.mean[0] > 4.0:
                changed_regions.append({"x": x0, "y": y0, "width": x1 - x0, "height": y1 - y0})
                tint_draw.rectangle([x0, y0, x1 - 1, y1 - 1], fill=(239, 68, 68, 65), outline=(220, 38, 38, 220), width=2)

    composited = Image.alpha_composite(overlay, tint).convert("RGB")
    os.makedirs(os.path.dirname(os.path.abspath(diff_output_path)), exist_ok=True)
    composited.save(diff_output_path, format="PNG")

    status = "DIFF_DETECTED" if diff_percent > float(threshold_percent) else "PASS"
    return {
        "status": status,
        "diff_percent": diff_percent,
        "threshold_percent": float(threshold_percent),
        "changed_pixels": changed_pixels,
        "total_pixels": total_pixels,
        "diff_file": os.path.basename(diff_output_path),
        "changed_regions": changed_regions[:24],
        "note": f"Visual difference: {diff_percent}% (threshold {threshold_percent}%)."
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="TestPilot Visual Diff Utility")
    parser.add_argument("--baseline", required=True)
    parser.add_argument("--current", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--threshold", type=float, default=1.0)
    args = parser.parse_args()
    res = compare_screenshots(args.baseline, args.current, args.output, args.threshold)
    print(json.dumps(res))
