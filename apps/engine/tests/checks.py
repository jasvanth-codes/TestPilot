import ipaddress
import os
import re
import shutil
import socket
import tempfile
import time
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError


def is_safe_public_url(target_url: str) -> bool:
    try:
        parsed = urlparse(target_url)
        if parsed.scheme not in ("http", "https"):
            return False
        host = (parsed.hostname or "").lower()
        if not host or host == "localhost" or host.endswith(".localhost") or host.endswith(".local"):
            return False
        infos = socket.getaddrinfo(host, None)
        for info in infos:
            ip_str = info[4][0]
            ip_obj = ipaddress.ip_address(ip_str)
            if (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_multicast
                or ip_obj.is_reserved
                or ip_obj.is_unspecified
            ):
                return False
        return True
    except Exception:
        return False


def make_check(key, name, status, description, evidence, severity="Informational", recommendation=""):
    return {
        "key": key,
        "name": name,
        "status": status,
        "description": description,
        "evidence": evidence,
        "severity": severity,
        "recommendation": recommendation,
    }


def stabilize_dynamic_content(pg, mask_selectors):
    try:
        pg.add_style_tag(content='*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition-duration: 0s !important; caret-color: transparent !important; }')
        for sel in (mask_selectors or []):
            pg.evaluate("(s) => document.querySelectorAll(s).forEach(el => { el.style.visibility = 'hidden'; })", sel)
    except Exception:
        pass

def run_all_checks(playwright, url: str, desktop_path: str, mobile_path: str, video_path: str = None, mask_selectors=None):
    start_ts = time.time()
    checks = []
    console_errors = []
    failed_requests = []
    final_url = url
    http_status = None
    response_headers = {}

    if not is_safe_public_url(url):
        raise ValueError("Blocked unsafe or non-public URL inside testing engine.")

    temp_video_dir = tempfile.mkdtemp(prefix="testpilot_vid_") if video_path else None
    browser = playwright.chromium.launch(headless=True)
    recorded_video_file = None

    try:
        # --- DESKTOP CONTEXT (1440x900) + OPTIONAL VIDEO RECORDING ---
        ctx_kwargs = {
            "viewport": {"width": 1440, "height": 900},
            "user_agent": "TestPilot-QualityMonitor/2.0 (+AutomatedInspection)",
        }
        if temp_video_dir:
            ctx_kwargs["record_video_dir"] = temp_video_dir
            ctx_kwargs["record_video_size"] = {"width": 1280, "height": 800}

        desktop_ctx = browser.new_context(**ctx_kwargs)
        page = desktop_ctx.new_page()

        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: console_errors.append(str(err)))
        page.on(
            "response",
            lambda res: failed_requests.append(f"{res.status} {res.url[:110]}")
            if res.status >= 400 and res.url != url
            else None,
        )
        page.on(
            "requestfailed",
            lambda req: failed_requests.append(
                f"FAILED ({req.failure or 'network error'}) {req.url[:110]}"
            ),
        )

        load_start = time.time()
        try:
            response = page.goto(url, wait_until="networkidle", timeout=25000)
        except Exception:
            response = page.goto(url, wait_until="domcontentloaded", timeout=25000)
        load_ms = int((time.time() - load_start) * 1000)

        final_url = page.url
        if not is_safe_public_url(final_url):
            raise ValueError(f"Redirected to blocked destination: {final_url}")

        if response:
            http_status = response.status
            response_headers = {k.lower(): v for k, v in response.headers.items()}

        # 1. Website availability
        if response and http_status and http_status < 500:
            checks.append(
                make_check(
                    "website_availability",
                    "Website Availability",
                    "PASS",
                    "Target website loaded in Chromium browser.",
                    f"Loaded {final_url} in {load_ms} ms.",
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "website_availability",
                    "Website Availability",
                    "FAIL",
                    "Website failed to return a valid response.",
                    f"HTTP status: {http_status or 'No response'}",
                    "Critical",
                    "Verify server uptime, DNS configuration, and SSL certificate.",
                )
            )

        # 2. HTTP response status
        if http_status and 200 <= http_status < 300:
            checks.append(
                make_check(
                    "http_status",
                    "HTTP Response Status",
                    "PASS",
                    "Server returned a successful 2xx HTTP status code.",
                    f"HTTP {http_status} OK",
                    "Informational",
                )
            )
        elif http_status and 300 <= http_status < 400:
            checks.append(
                make_check(
                    "http_status",
                    "HTTP Response Status",
                    "WARNING",
                    "Server responded with a redirect status.",
                    f"HTTP {http_status} -> {final_url}",
                    "Low",
                    "Ensure direct canonical URLs avoid unnecessary redirect chains.",
                )
            )
        else:
            checks.append(
                make_check(
                    "http_status",
                    "HTTP Response Status",
                    "FAIL",
                    "Server returned an error HTTP status code.",
                    f"HTTP {http_status or 'None'}",
                    "Critical",
                    "Inspect web server logs and routing configuration.",
                )
            )

        # 3. Page title
        title = (page.title() or "").strip()
        if title:
            checks.append(
                make_check(
                    "page_title",
                    "Page Title Presence",
                    "PASS",
                    "Document defines a non-empty <title> element.",
                    f'Title: "{title[:100]}" ({len(title)} chars)',
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "page_title",
                    "Page Title Presence",
                    "FAIL",
                    "Page is missing a <title> tag or it is empty.",
                    "document.title returned empty string.",
                    "Medium",
                    "Add a descriptive <title> tag in <head> for usability and SEO.",
                )
            )

        # 4. Broken internal links (safe read-only check of up to 15 unique internal links)
        base_netloc = urlparse(final_url).netloc
        raw_hrefs = page.eval_on_selector_all(
            "a[href]",
            "els => els.map(e => e.getAttribute('href')).filter(Boolean)"
        )
        internal_links = []
        seen_links = set()
        for href in raw_hrefs:
            if href.startswith(("#", "mailto:", "tel:", "javascript:")):
                continue
            abs_url = urljoin(final_url, href).split("#")[0]
            parsed_l = urlparse(abs_url)
            if parsed_l.scheme in ("http", "https") and parsed_l.netloc == base_netloc and abs_url not in seen_links:
                seen_links.add(abs_url)
                internal_links.append(abs_url)
            if len(internal_links) >= 15:
                break

        broken_links = []
        for link in internal_links:
            if not is_safe_public_url(link):
                continue
            try:
                req = Request(link, method="HEAD", headers={"User-Agent": "TestPilot-LinkChecker/2.0"})
                with urlopen(req, timeout=6) as resp:
                    if resp.status >= 400:
                        broken_links.append(f"{resp.status} {link}")
            except HTTPError as he:
                if he.code == 405:
                    try:
                        req_get = Request(link, method="GET", headers={"User-Agent": "TestPilot-LinkChecker/2.0"})
                        with urlopen(req_get, timeout=6) as resp2:
                            if resp2.status >= 400:
                                broken_links.append(f"{resp2.status} {link}")
                    except Exception as e2:
                        broken_links.append(f"ERR {link} ({e2})")
                elif he.code >= 400:
                    broken_links.append(f"{he.code} {link}")
            except (URLError, Exception) as ex:
                broken_links.append(f"ERR {link} ({str(ex)[:60]})")

        if not broken_links:
            checks.append(
                make_check(
                    "broken_internal_links",
                    "Broken Internal Links",
                    "PASS",
                    f"Checked {len(internal_links)} unique internal link(s); none returned error codes.",
                    f"{len(internal_links)} internal links verified.",
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "broken_internal_links",
                    "Broken Internal Links",
                    "FAIL",
                    f"Detected {len(broken_links)} broken internal link(s).",
                    "; ".join(broken_links[:5]),
                    "High",
                    "Fix or remove broken href targets so visitors do not hit 404 pages.",
                )
            )

        # 5. Broken images & 12. Missing image alt attributes
        img_stats = page.evaluate(
            """() => {
                const imgs = Array.from(document.querySelectorAll('img'));
                const broken = [];
                const missingAlt = [];
                for (const img of imgs) {
                    const src = img.currentSrc || img.getAttribute('src') || '(inline/no-src)';
                    if (img.complete && img.naturalWidth === 0 && src !== '(inline/no-src)') {
                        broken.push(src.slice(0, 100));
                    }
                    const alt = img.getAttribute('alt');
                    if (alt === null) {
                        missingAlt.push(src.slice(0, 100));
                    }
                }
                return { total: imgs.length, broken, missingAlt };
            }"""
        )

        if not img_stats["broken"]:
            checks.append(
                make_check(
                    "broken_images",
                    "Broken Images",
                    "PASS",
                    f"All {img_stats['total']} rendered <img> elements loaded properly.",
                    f"0 broken images out of {img_stats['total']} images.",
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "broken_images",
                    "Broken Images",
                    "FAIL",
                    f"{len(img_stats['broken'])} image(s) failed to load (naturalWidth = 0).",
                    "; ".join(img_stats["broken"][:5]),
                    "High",
                    "Verify image file paths, CDN URLs, and permissions.",
                )
            )

        # 6. JavaScript console errors
        if not console_errors:
            checks.append(
                make_check(
                    "js_console_errors",
                    "JavaScript Console Errors",
                    "PASS",
                    "No uncaught JavaScript runtime or console.error messages detected.",
                    "0 console errors recorded during load.",
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "js_console_errors",
                    "JavaScript Console Errors",
                    "FAIL",
                    f"Detected {len(console_errors)} JavaScript console/runtime error(s).",
                    " | ".join(console_errors[:4])[:350],
                    "High",
                    "Inspect browser DevTools console and fix uncaught script exceptions.",
                )
            )

        # 7. Failed network requests
        if not failed_requests:
            checks.append(
                make_check(
                    "failed_network_requests",
                    "Failed Network Requests",
                    "PASS",
                    "All subresource network requests succeeded.",
                    "0 failed HTTP >=400 or aborted subresources.",
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "failed_network_requests",
                    "Failed Network Requests",
                    "WARNING",
                    f"{len(failed_requests)} subresource request(s) failed or returned 4xx/5xx.",
                    " | ".join(failed_requests[:4])[:350],
                    "Medium",
                    "Check missing scripts, stylesheets, fonts, or blocked third-party calls.",
                )
            )

        # --- NEW V2 PERFORMANCE, ACCESSIBILITY, SEO, SECURITY & FORM CHECKS ON LIVE PAGE ---
        perf_and_audit = page.evaluate(
            """() => {
                const nav = performance.getEntriesByType('navigation')[0];
                const ttfb = nav ? Math.max(0, Math.round(nav.responseStart - nav.requestStart)) : null;
                const domLoaded = nav ? Math.max(0, Math.round(nav.domContentLoadedEventEnd - nav.startTime)) : null;

                const fcpEntry = performance.getEntriesByName('first-contentful-paint')[0];
                const fcp = fcpEntry ? Math.round(fcpEntry.startTime) : null;

                let cls = 0;
                const shifts = performance.getEntriesByType('layout-shift') || [];
                for (const s of shifts) {
                    if (!s.hadRecentInput) cls += s.value;
                }
                cls = Math.round(cls * 1000) / 1000;

                const resources = performance.getEntriesByType('resource') || [];
                let totalBytes = nav && nav.transferSize ? nav.transferSize : 0;
                for (const r of resources) {
                    if (r.transferSize) totalBytes += r.transferSize;
                }

                // Accessibility controls & landmarks
                const buttons = Array.from(document.querySelectorAll('button, [role="button"]'));
                const unlabeledButtons = buttons.filter(b => {
                    const txt = (b.innerText || b.textContent || '').trim();
                    const aria = (b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
                    return !txt && !aria;
                }).length;

                const inputs = Array.from(document.querySelectorAll('input:not([type="hidden"]), select, textarea'));
                const unlabeledInputs = inputs.filter(inp => {
                    const id = inp.getAttribute('id');
                    const hasForLabel = id ? Boolean(document.querySelector(`label[for="${CSS.escape(id)}"]`)) : false;
                    const wrappedLabel = Boolean(inp.closest('label'));
                    const aria = (inp.getAttribute('aria-label') || inp.getAttribute('placeholder') || '').trim();
                    return !hasForLabel && !wrappedLabel && !aria;
                }).length;

                const hasMain = Boolean(document.querySelector('main, [role="main"]'));

                // Favicon & Open Graph / Canonical
                const favicon = document.querySelector('link[rel~="icon"], link[rel="shortcut icon"]');
                const ogTitle = (document.querySelector('meta[property="og:title"]')?.getAttribute('content') || '').trim();
                const ogDesc = (document.querySelector('meta[property="og:description"]')?.getAttribute('content') || '').trim();
                const canonical = (document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '').trim();

                // Mixed content check
                const isHttps = window.location.protocol === 'https:';
                const mixedUrls = [];
                if (isHttps) {
                    document.querySelectorAll('img[src^="http://"], script[src^="http://"], link[href^="http://"], iframe[src^="http://"]').forEach(el => {
                        const u = el.getAttribute('src') || el.getAttribute('href');
                        if (u) mixedUrls.push(u.slice(0, 90));
                    });
                }

                // Public forms & search inputs
                const forms = Array.from(document.querySelectorAll('form'));
                const searchInputs = Array.from(document.querySelectorAll('input[type="search"], input[name*="search" i], input[placeholder*="search" i]'));

                return {
                    ttfb,
                    domLoaded,
                    fcp,
                    cls,
                    resourceCount: resources.length,
                    totalKb: Math.round(totalBytes / 1024),
                    unlabeledButtons,
                    unlabeledInputs,
                    hasMain,
                    hasFavicon: Boolean(favicon),
                    faviconHref: favicon ? (favicon.getAttribute('href') || '') : '',
                    ogTitle,
                    ogDesc,
                    canonical,
                    isHttps,
                    mixedUrls,
                    formCount: forms.length,
                    searchInputCount: searchInputs.length,
                    htmlSample: document.documentElement.innerHTML.slice(0, 120000)
                };
            }"""
        )

        # Safe non-destructive empty/special-character probe on public search inputs (if present)
        form_probe_note = f"{perf_and_audit['formCount']} form(s), {perf_and_audit['searchInputCount']} search input(s) inspected."
        form_probe_failed = False
        if perf_and_audit["searchInputCount"] > 0:
            try:
                search_loc = page.locator('input[type="search"], input[name*="search" i], input[placeholder*="search" i]').first
                if search_loc.is_visible(timeout=1500):
                    before_errs = len(console_errors)
                    search_loc.fill("")
                    search_loc.fill("TestPilot_Probe_@#%_தமிழ்")
                    page.wait_for_timeout(400)
                    search_loc.fill("")
                    if len(console_errors) > before_errs:
                        form_probe_failed = True
                        form_probe_note = "Search input triggered JS console error during empty/Unicode boundary probe."
                    else:
                        form_probe_note = "Tested empty & special-character/Unicode input resilience on public search field with 0 errors."
            except Exception:
                pass

        # 8. Desktop screenshot (with dynamic content stabilization)
        stabilize_dynamic_content(page, mask_selectors)
        page.screenshot(path=desktop_path, full_page=False)
        checks.append(
            make_check(
                "desktop_screenshot",
                "Desktop Viewport Screenshot",
                "PASS",
                "Captured 1440x900 desktop visual snapshot.",
                "Desktop screenshot saved.",
                "Informational",
            )
        )

        # Desktop horizontal overflow check
        desktop_overflow = page.evaluate(
            "() => document.documentElement.scrollWidth > document.documentElement.clientWidth"
        )

        # Close desktop context to finalize .webm video file
        video_obj = page.video if temp_video_dir else None
        desktop_ctx.close()
        if video_obj and video_path:
            try:
                raw_vid = video_obj.path()
                if raw_vid and os.path.exists(raw_vid):
                    shutil.move(raw_vid, video_path)
                    recorded_video_file = os.path.basename(video_path)
            except Exception:
                pass

        # --- MOBILE CONTEXT (390x844) ---
        mobile_ctx = browser.new_context(
            viewport={"width": 390, "height": 844},
            is_mobile=True,
            device_scale_factor=2,
            user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 TestPilot/2.0"
        )
        m_page = mobile_ctx.new_page()
        try:
            m_page.goto(final_url, wait_until="networkidle", timeout=25000)
        except Exception:
            m_page.goto(final_url, wait_until="domcontentloaded", timeout=25000)

        # 9. Mobile viewport screenshot (with dynamic content stabilization)
        stabilize_dynamic_content(m_page, mask_selectors)
        m_page.screenshot(path=mobile_path, full_page=False)
        checks.append(
            make_check(
                "mobile_screenshot",
                "Mobile Viewport Screenshot",
                "PASS",
                "Captured 390x844 mobile visual snapshot.",
                "Mobile screenshot saved.",
                "Informational",
            )
        )

        # 10. Basic mobile responsiveness
        mobile_info = m_page.evaluate(
            """() => {
                const vp = document.querySelector('meta[name="viewport"]');
                const content = vp ? (vp.getAttribute('content') || '') : '';
                const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
                return {
                    hasViewport: Boolean(vp),
                    content,
                    overflow,
                    scrollWidth: document.documentElement.scrollWidth,
                    clientWidth: document.documentElement.clientWidth
                };
            }"""
        )

        # 13. Basic page metadata (collected directly from mobile/live page without extra context)
        meta_info = m_page.evaluate(
            """() => ({
                description: (document.querySelector('meta[name="description"]')?.getAttribute('content') || '').trim(),
                lang: (document.documentElement.getAttribute('lang') || '').trim()
            })"""
        )
        mobile_ctx.close()

        if mobile_info["hasViewport"] and not mobile_info["overflow"]:
            checks.append(
                make_check(
                    "mobile_responsiveness",
                    "Basic Mobile Responsiveness",
                    "PASS",
                    "Viewport meta tag is present and mobile layout fits within 390px width.",
                    f'viewport="{mobile_info["content"]}"',
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "mobile_responsiveness",
                    "Basic Mobile Responsiveness",
                    "WARNING",
                    "Mobile viewport tag is missing or content exceeds mobile screen width.",
                    f"hasViewport={mobile_info['hasViewport']}, scrollWidth={mobile_info['scrollWidth']}px vs {mobile_info['clientWidth']}px",
                    "Medium",
                    "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> and use responsive CSS.",
                )
            )

        # 11. Horizontal overflow detection
        if not desktop_overflow and not mobile_info["overflow"]:
            checks.append(
                make_check(
                    "horizontal_overflow",
                    "Horizontal Overflow Detection",
                    "PASS",
                    "No unwanted horizontal scrolling detected on desktop or mobile viewports.",
                    "scrollWidth <= clientWidth on both 1440px and 390px viewports.",
                    "Informational",
                )
            )
        else:
            where = []
            if desktop_overflow:
                where.append("Desktop (1440px)")
            if mobile_info["overflow"]:
                where.append(f"Mobile ({mobile_info['scrollWidth']}px > {mobile_info['clientWidth']}px)")
            checks.append(
                make_check(
                    "horizontal_overflow",
                    "Horizontal Overflow Detection",
                    "WARNING",
                    "Horizontal layout overflow detected.",
                    "Overflow on: " + ", ".join(where),
                    "Medium",
                    "Inspect fixed-width containers or wide elements causing horizontal scrollbars.",
                )
            )

        # 12. Missing image alt attributes
        if not img_stats["missingAlt"]:
            checks.append(
                make_check(
                    "missing_image_alt",
                    "Image Alt Attributes",
                    "PASS",
                    "All inspected <img> tags include an alt attribute.",
                    f"{img_stats['total']} image(s) checked. Note: automated checks verify attribute presence, not full accessibility.",
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "missing_image_alt",
                    "Image Alt Attributes",
                    "WARNING",
                    f"{len(img_stats['missingAlt'])} image(s) lack an alt attribute.",
                    "Examples: " + "; ".join(img_stats["missingAlt"][:4]),
                    "Low",
                    "Add meaningful alt text (or alt=\"\" for purely decorative images).",
                )
            )

        # 13. Basic page metadata
        if meta_info["description"] and meta_info["lang"]:
            checks.append(
                make_check(
                    "page_metadata",
                    "Basic Page Metadata",
                    "PASS",
                    "HTML lang attribute and meta description are both present.",
                    f'lang="{meta_info["lang"]}", description="{meta_info["description"][:90]}"',
                    "Informational",
                )
            )
        else:
            missing_parts = []
            if not meta_info["lang"]:
                missing_parts.append("html[lang]")
            if not meta_info["description"]:
                missing_parts.append('meta[name="description"]')
            checks.append(
                make_check(
                    "page_metadata",
                    "Basic Page Metadata",
                    "WARNING",
                    "One or more standard metadata attributes are missing.",
                    "Missing: " + ", ".join(missing_parts),
                    "Low",
                    "Set <html lang=\"en\"> and add a concise <meta name=\"description\"> tag.",
                )
            )

        # 14. Basic security-header observations
        expected_headers = [
            "strict-transport-security",
            "content-security-policy",
            "x-frame-options",
            "x-content-type-options",
        ]
        present_headers = [h for h in expected_headers if h in response_headers]
        missing_headers = [h for h in expected_headers if h not in response_headers]

        if not missing_headers:
            checks.append(
                make_check(
                    "security_headers",
                    "Basic Security-Header Observations",
                    "PASS",
                    "Common HTTP hardening headers were observed in the main response.",
                    "Observed: " + ", ".join(present_headers),
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "security_headers",
                    "Basic Security-Header Observations",
                    "INFO",
                    "Some common HTTP hardening headers were not observed (observational check only; not a security audit).",
                    f"Missing: {', '.join(missing_headers)} | Present: {', '.join(present_headers) or 'none'}",
                    "Informational",
                    "Consider configuring CSP, HSTS, X-Frame-Options, and X-Content-Type-Options on your web server.",
                )
            )

        # 15. Server Response Time & Navigation Timing (TTFB)
        ttfb = perf_and_audit["ttfb"]
        dom_loaded = perf_and_audit["domLoaded"]
        if ttfb is not None and ttfb <= 1500:
            checks.append(
                make_check(
                    "navigation_timing_ttfb",
                    "Server Response Time (TTFB)",
                    "PASS",
                    "Server initial response time (TTFB) is within healthy threshold (<= 1500 ms).",
                    f"TTFB: {ttfb} ms | DOMContentLoaded: {dom_loaded} ms",
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "navigation_timing_ttfb",
                    "Server Response Time (TTFB)",
                    "WARNING",
                    "High server response latency (TTFB > 1500 ms) or cold-start delay observed.",
                    f"TTFB: {ttfb} ms | DOMContentLoaded: {dom_loaded} ms",
                    "Medium",
                    "Enable edge caching, optimize backend cold starts, or use CDN static delivery.",
                )
            )

        # 16. Core Web Vitals (FCP & Cumulative Layout Shift)
        fcp = perf_and_audit["fcp"]
        cls = perf_and_audit["cls"]
        if (fcp is None or fcp <= 2500) and cls <= 0.1:
            checks.append(
                make_check(
                    "core_web_vitals",
                    "Core Web Vitals (FCP & CLS)",
                    "PASS",
                    "First Contentful Paint and Cumulative Layout Shift meet good UX thresholds.",
                    f"FCP: {fcp if fcp is not None else 'N/A'} ms | CLS: {cls}",
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "core_web_vitals",
                    "Core Web Vitals (FCP & CLS)",
                    "WARNING",
                    "Render speed or layout stability exceeded recommended thresholds (FCP <= 2500ms, CLS <= 0.1).",
                    f"FCP: {fcp if fcp is not None else 'N/A'} ms | CLS: {cls}",
                    "Low",
                    "Reserve explicit width/height on images and defer non-critical render-blocking scripts.",
                )
            )

        # 17. Page Weight & Subresource Budget
        total_kb = perf_and_audit["totalKb"]
        res_count = perf_and_audit["resourceCount"]
        if total_kb <= 3500:
            checks.append(
                make_check(
                    "page_weight_budget",
                    "Page Transfer Weight & Asset Count",
                    "PASS",
                    "Total initial page transfer size is within the 3.5 MB performance budget.",
                    f"Transferred: {total_kb} KB across {res_count} subresource(s).",
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "page_weight_budget",
                    "Page Transfer Weight & Asset Count",
                    "WARNING",
                    "Initial page weight exceeds 3.5 MB, which may slow mobile connections.",
                    f"Transferred: {total_kb} KB across {res_count} subresource(s).",
                    "Low",
                    "Compress hero images to WebP/AVIF and code-split large JavaScript bundles.",
                )
            )

        # 18. Accessibility Controls & Landmarks
        unlabeled_btns = perf_and_audit["unlabeledButtons"]
        unlabeled_inps = perf_and_audit["unlabeledInputs"]
        has_main = perf_and_audit["hasMain"]
        if unlabeled_btns == 0 and unlabeled_inps == 0 and has_main:
            checks.append(
                make_check(
                    "accessibility_controls",
                    "Accessibility Controls & Landmarks",
                    "PASS",
                    "Interactive buttons, form fields, and <main> landmark expose accessible names.",
                    f"0 unlabeled buttons, 0 unlabeled inputs, <main> landmark present.",
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "accessibility_controls",
                    "Accessibility Controls & Landmarks",
                    "WARNING",
                    "One or more interactive controls or landmarks lack accessible labels.",
                    f"Unlabeled buttons: {unlabeled_btns} | Unlabeled inputs: {unlabeled_inps} | <main> present: {has_main}",
                    "Low",
                    "Add aria-label to icon-only buttons, associate <label> tags with inputs, and wrap primary content in <main>.",
                )
            )

        # 19. Favicon & App Icon Presence
        if perf_and_audit["hasFavicon"]:
            checks.append(
                make_check(
                    "favicon_presence",
                    "Favicon & Browser Icon",
                    "PASS",
                    "Document declares a browser favicon link element.",
                    f'Icon href: "{perf_and_audit["faviconHref"][:90]}"',
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "favicon_presence",
                    "Favicon & Browser Icon",
                    "WARNING",
                    "No <link rel=\"icon\"> element found in document head.",
                    "Missing favicon declaration.",
                    "Low",
                    "Include <link rel=\"icon\" href=\"/favicon.ico\"> so browser tabs and bookmarks display brand identity.",
                )
            )

        # 20. Open Graph & Canonical SEO Tags
        og_title = perf_and_audit["ogTitle"]
        og_desc = perf_and_audit["ogDesc"]
        canonical = perf_and_audit["canonical"]
        if og_title and og_desc:
            checks.append(
                make_check(
                    "social_canonical_seo",
                    "Open Graph & Social Preview Tags",
                    "PASS",
                    "Open Graph social preview metadata (og:title and og:description) is configured.",
                    f'og:title="{og_title[:60]}" | canonical="{canonical or "not set"}"',
                    "Informational",
                )
            )
        else:
            missing_og = []
            if not og_title:
                missing_og.append("og:title")
            if not og_desc:
                missing_og.append("og:description")
            checks.append(
                make_check(
                    "social_canonical_seo",
                    "Open Graph & Social Preview Tags",
                    "INFO",
                    "Social sharing Open Graph tags are incomplete (observational SEO check).",
                    f"Missing: {', '.join(missing_og)} | canonical=\"{canonical or 'not set'}\"",
                    "Informational",
                    "Add og:title, og:description, and rel=\"canonical\" tags for rich link previews.",
                )
            )

        # 21. HTTPS & Mixed Content Check
        if perf_and_audit["isHttps"] and not perf_and_audit["mixedUrls"]:
            checks.append(
                make_check(
                    "https_mixed_content",
                    "HTTPS & Mixed Content Integrity",
                    "PASS",
                    "Site is served over HTTPS with zero insecure HTTP subresources.",
                    f"Scheme: https | Mixed content URLs: 0",
                    "Informational",
                )
            )
        elif not perf_and_audit["isHttps"]:
            checks.append(
                make_check(
                    "https_mixed_content",
                    "HTTPS & Mixed Content Integrity",
                    "FAIL",
                    "Target website loaded over unencrypted HTTP instead of HTTPS.",
                    f"Loaded URL: {final_url}",
                    "High",
                    "Enforce HTTPS with TLS certificates and automatic HTTP-to-HTTPS redirects.",
                )
            )
        else:
            checks.append(
                make_check(
                    "https_mixed_content",
                    "HTTPS & Mixed Content Integrity",
                    "WARNING",
                    "HTTPS page references insecure http:// assets.",
                    "Mixed URLs: " + "; ".join(perf_and_audit["mixedUrls"][:3]),
                    "Medium",
                    "Upgrade all script, image, and stylesheet references to HTTPS.",
                )
            )

        # 22. Client-Side Exposed Secret Pattern Scan
        secret_patterns = [
            (r"sk_live_[0-9a-zA-Z]{16,}", "Stripe Live Secret Key"),
            (r"AKIA[0-9A-Z]{16}", "AWS Access Key ID"),
            (r"-----BEGIN (?:RSA |EC )?PRIVATE KEY-----", "Private Cryptographic Key"),
            (r"mongodb\+srv://[^\"'\s<>]+:[^\"'\s<>]+@", "MongoDB Connection URI with Credentials"),
        ]
        exposed_matches = []
        html_blob = perf_and_audit["htmlSample"]
        for pattern, label in secret_patterns:
            if re.search(pattern, html_blob):
                exposed_matches.append(label)

        if not exposed_matches:
            checks.append(
                make_check(
                    "exposed_secret_scan",
                    "Client-Side Secret Exposure Scan",
                    "PASS",
                    "No hardcoded API secret keys, private keys, or database URIs detected in public HTML.",
                    "Scanned public DOM for common credential patterns (0 matches).",
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "exposed_secret_scan",
                    "Client-Side Secret Exposure Scan",
                    "FAIL",
                    "Potential sensitive credential pattern detected in public client markup.",
                    "Detected: " + ", ".join(exposed_matches),
                    "Critical",
                    "Immediately rotate exposed credentials and move secrets to server-side environment variables.",
                )
            )

        # 23. Public Form & Edge-Case Input Resilience
        if not form_probe_failed:
            checks.append(
                make_check(
                    "form_edge_case_resilience",
                    "Public Form & Edge-Case Resilience",
                    "PASS",
                    "Public form controls and search inputs handled inspection without runtime errors.",
                    form_probe_note,
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "form_edge_case_resilience",
                    "Public Form & Edge-Case Resilience",
                    "WARNING",
                    "Public input field raised console errors during boundary/Unicode probe.",
                    form_probe_note,
                    "Medium",
                    "Sanitize and guard client-side search/filter handlers against empty and special characters.",
                )
            )

        # 24. Video Defect Proof Capture
        if recorded_video_file:
            checks.append(
                make_check(
                    "session_video_recording",
                    "Browser Session Video Recording",
                    "PASS",
                    "Recorded full Chromium inspection session video (.webm) for defect replay.",
                    f"Saved video file: {recorded_video_file}",
                    "Informational",
                )
            )
        else:
            checks.append(
                make_check(
                    "session_video_recording",
                    "Browser Session Video Recording",
                    "INFO",
                    "Video recording was not enabled for this CLI invocation.",
                    "Static PNG screenshots captured.",
                    "Informational",
                )
            )

    finally:
        browser.close()
        if temp_video_dir and os.path.exists(temp_video_dir):
            shutil.rmtree(temp_video_dir, ignore_errors=True)

    duration_ms = int((time.time() - start_ts) * 1000)
    passed = sum(1 for c in checks if c["status"] == "PASS")
    failed = sum(1 for c in checks if c["status"] == "FAIL")
    warnings = sum(1 for c in checks if c["status"] == "WARNING")
    info = sum(1 for c in checks if c["status"] == "INFO")

    if failed > 0:
        overall_status = "FAIL"
    elif warnings > 0:
        overall_status = "WARNING"
    else:
        overall_status = "PASS"

    return {
        "final_url": final_url,
        "overall_status": overall_status,
        "duration_ms": duration_ms,
        "video_recording": recorded_video_file,
        "summary": {
            "passed": passed,
            "failed": failed,
            "warnings": warnings,
            "info": info,
            "total": len(checks),
        },
        "checks": checks,
        "limitations_note": (
            "Browser-based checks inspect public pages at a single point in time. "
            "They do not replace full WCAG accessibility audits, authenticated workflow suites, or server-side database/unit tests."
        ),
    }

