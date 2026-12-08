# TestPilot V3 - Website Quality, Uptime & Visual Monitoring Platform

Full-stack multi-tenant website monitoring and QA inspection platform built with React (Vite), Node.js/Express, MongoDB, and a Python Playwright + Pillow engine.

## Modules
- **24-Point Automated Website Inspection**: HTTP status, links, broken images, JS console errors, network failures, desktop/mobile screenshots, responsiveness, accessibility, SEO, security headers, Core Web Vitals, HTTPS/mixed content, client secret scan, and PDF/JSON reports with Update Guard regression diffing.
- **Uptime Monitoring**: 5, 15, 30, and 60-minute HTTP availability checks, incident open/recovery logs, latency charts, and 24h/7d/30d uptime metrics.
- **Smart Email Notifications**: Nodemailer HTML email alerts (with local preview logging fallback) for Website Down, Recovery, New Critical Issue, Repeated Issue, and Scheduled Failure with anti-spam cooldown deduplication.
- **Website Health Analytics**: Daily/weekly/monthly trends, transparent weighted Health Score (0-100), top failing checks, and CSV/JSON exports.
- **AI Bug Analyzer**: Modular OpenAI/Gemini provider support with local diagnostic fallback and automatic PII/token/URI redaction.
- **Visual Regression Testing**: Pillow pixel-diff comparisons with changed-region bounding boxes, CSS animation stabilization, selector masking, and manual baseline approval.
- **Team Collaboration & SaaS Subscriptions**: Project-level RBAC (Owner, Admin, Member, Viewer), member invites, issue assignments, comments, audit logs, and Free/Pro tier quota enforcement.

## Verification
1. Backend E2E QA Suite: cd apps/backend && node verify_e2e.js
2. Frontend Build: cd apps/frontend && npm run build
