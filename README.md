# TestPilot V3 — Multi-Tenant Website Quality, Uptime & Visual Regression SaaS

**Find Bugs Before Your Users Do.**  
TestPilot V3 is a full-stack website monitoring, automated QA inspection, and visual regression platform built with **React (Vite)**, **Node.js / Express**, **MongoDB**, and a **Python Playwright + Pillow** inspection engine.

---

## Architecture Overview

-- **Frontend (`apps/frontend`):** React 19 + Vite SaaS dashboard (Dashboard, Projects, Uptime, Issues, AI Analyzer, Analytics, Visual Regression, Team & RBAC, Subscription, Alert Settings).
-- **Backend (`apps/backend`):** Node.js + Express + MongoDB with 1m uptime ticker, cron scan schedulers, SSRF DNS/IP validator, Nodemailer HTML alerts with cooldown deduplication, weighted Health Score (0–100) analytics, PII/secret sanitized AI analyzer (OpenAI / Gemini / local diagnostic fallback), multi-tenant RBAC (Owner, Admin, Member, Viewer), and Free/Pro plan quotas.
-- **Inspection Engine (`apps/engine`)z** Python 3.11 + Playwright (Chromium) + Pillow + FPDF2 executing 24 automated functional, SEO, a11y, CWV & security checks, desktop (1440x900) & mobile (390x844) captures, pixel-diff bounding boxes, selector masking, and PDF/JSON reports.

---

## Key Capabilities

1. **24-Point Automated Website Inspection (`apps/engine`)** - HTTP status, page titles, internal links, broken images, JS console errors, failed network requests, desktop/mobile viewport responsiveness, horizontal overflow, image alt accessibility, SEO meta/canonical/OG tags, security headers, TTFB, Core Web Vitals (FCP, CLS), page weight, ARIA landmarks, favicons, HTTPS/mixed content, client-side secret exposure, form resilience, and Update Guard regression diffs.
2. **Continuous Uptime Monitoring (`/uptime`)** - 5, 15, 30, and 60-minute HTTP probes, automatic incident open/recovery windows, latency charts, and 24h/7d/30d uptime SLA %.
3. **Smart Email Notifications (`/settings`)** - Nodemailer SMTP HTML alerts (with local preview logging fallback) and cooldown deduplication.
4. **Website Health Analytics (`/analytics`)** - Time-series trends, weighted Health Score (0–100), top failing checks, and CSV/JSON exports.
5. **AI-Powered Bug Analyzer (`/ai-analyzer`)** - Pluggable OpenAI/Gemini providers + local diagnostic engine with automatic PII/token/URI redaction.
6. **Visual Regression Testing (`/visual-regression`)** - Pillow pixel-diff comparisons with bounding-box highlights, CSS animation freeze, selector masking, and manual baseline approval.
7. **Team Collaboration & SaaS Subscriptions (`/team`, `/subscription`)** - Owner/Admin/Member/Viewer RBAC, member invites, issue assignments, comments, audit logs, and Free/Pro quota enforcement.

---

## Quick Start & Verification

1. **Backend (`http://localhost:5000`):** `cd apps/backend && npm install && npm start`
2. **Engine (`apps/engine`):** `python -m venv .venv && .venv\Scripts\pip install -r requirements.txt && .venv\Scripts\playwright install chromium`
3. **Frontend (`http://localhost:5173`):** `cd apps/frontend && npm install && npm run dev`
4. **R2E Verification:** `cd apps/backend && node verify_e2e.js`
