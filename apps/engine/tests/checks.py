import ipaddress
import socket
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


def run_all_checks(playwright, url: str, desktop_path: str, mobile_path: str):
    start_ts = time.time()
    checks = []
    console_errors = []
    failed_requests = []
    final_url = url
    http_status = None
    response_headers = {}

    if not is_safe_public_url(url):
        raise ValueError("Blocked unsafe or non-public URL inside testing engine.")

    browser = playwright.chromium.launch(headless=True)
    try:
        # --- DESKTOP CONTEXT (1440x900) ---
        desktop_ctx = browser.new_context(
            viewport={"width": 1440, "height": 900},
            user_agent="TestPilot-QualityMonitor/1.0 (+LocalPrototype)"
        )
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
            # Fallback to domcontentloaded for sites with long-polling scripts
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
                req = Request(link, method="HEAD", headers={"User-Agent": "TestPilot-LinkChecker/1.0"})
                with urlopen(req, timeout=6) as resp:
                    if resp.status >= 400:
                        broken_links.append(f"{resp.status} {link}")
            except HTTPError as he:
                if he.code == 405:
                    try:
                        req_get = Request(link, method="GET", headers={"User-Agent": "TestPilot-LinkChecker/1.0"})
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

        # 8. Desktop screenshot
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
        desktop_ctx.close()

        # --- MOBILE CONTEXT (390x844) ---
        mobile_ctx = browser.new_context(
            viewport={"width": 390, "height": 844},
            is_mobile=True,
            device_scale_factor=2,
            user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 TestPilot/1.0"
        )
        m_page = mobile_ctx.new_page()
        try:
            m_page.goto(final_url, wait_until="networkidle", timeout=25000)
        except Exception:
            m_page.goto(final_url, wait_until="domcontentloaded", timeout=25000)

        # 9. Mobile viewport screenshot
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
        meta_info = {
            "description": "",
            "lang": "",
        }
        # Re-read from response or simple check
        with browser.new_context(viewport={"width": 1280, "height": 720}) as meta_ctx:
            mp = meta_ctx.new_page()
            try:
                mp.goto(final_url, wait_until="domcontentloaded", timeout=15000)
                meta_info = mp.evaluate(
                    """() => ({
                        description: (document.querySelector('meta[name="description"]')?.getAttribute('content') || '').trim(),
                        lang: (document.documentElement.getAttribute('lang') || '').trim()
                    })"""
                )
            except Exception:
                pass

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

    finally:
        browser.close()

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
            "They do not replace full WCAG accessibility audits, penetration testing, or authenticated user workflows."
        ),
    }
