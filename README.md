# TestPilot - Website Quality & Maintenance Monitoring Platform (Local Prototype)

Tagline: Find Bugs Before Your Users Do.
Core Promise: Know your client's website still works after every update, and show them the proof.

## 1. Project Structure
- apps/frontend: React + Vite + React Router + Axios (Dark Navy/Slate SaaS Dashboard)
- apps/backend: Node.js + Express + Mongoose + JWT Auth + SSRF Validator
- apps/engine: Python 3.10 + Playwright (Chromium) + fpdf2 PDF Report Generator

## 2. How to Start All Services (Windows PowerShell)

Terminal 1 - Backend API (http://localhost:5000):
cd D:\TestPilot\apps\backend
node server.js

Terminal 2 - Frontend App (http://localhost:5173):
cd D:\TestPilot\apps\frontend
npm run dev

Open http://localhost:5173 and click "Launch Local Demo Account".

## 3. REST API Endpoints
- GET /api/health - Server & MongoDB status
- POST /api/auth/register - Create account
- POST /api/auth/login - Sign in
- POST /api/auth/demo - Local demo account sign-in
- GET /api/dashboard - Dashboard metrics, websites, recent runs, open issues
- GET /api/projects - List registered websites
- POST /api/projects - Add website (validates HTTP/HTTPS & blocks private/localhost IPs)
- GET /api/projects/:id - Website details, run history, and issues
- DELETE /api/projects/:id - Delete website and associated test runs/issues
- POST /api/projects/:id/run - Run 14-check Playwright scan + Update Guard comparison
- GET /api/runs/:runId - Retrieve single test run
- GET /api/runs/:runId/artifacts/:type - Download pdf, json, desktop, or mobile artifact
- GET /api/issues - List grouped issues filtered by status or severity

## 4. Known Limitations (Local Prototype)
- Inspects the target URL only (does not crawl multi-page sitemaps or bypass authentication).
- Observational image alt and security-header checks do not replace formal WCAG or security audits.
- Runs locally on localhost; not configured for public internet deployment.

- PATCH /api/projects/:id/schedule - Configure automated monitoring schedule (off, hourly, daily)
