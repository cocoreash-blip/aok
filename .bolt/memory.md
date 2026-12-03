# Project memory

## Product intent & audience

- Public-facing business website for **AOK Universal Nig Ltd** (rebranded from prior "Forgewell"/metal-co identity) with quote/contact form, customer reviews, and product catalog.
- Admin owner manages site content, WhatsApp contact, quote inbox, review approvals, and product catalog via `#admin` panel.
- Admin account: samsonadeoba16@gmail.com (only this account can save edits).

## Brand personality & voice

- Industrial/metalwork identity: brand red + dark steel visuals, sparks/welding motifs.
- Branding driven by admin-editable "legal name" content; browser-tab title and intro animation text both follow the legal name set in the admin panel.

## Visual design & UX direction

- Floating WhatsApp button on public site; renders only after a number is saved in admin.
- Admin panel at `#admin`; sections: content editors, Brand & Logo, WhatsApp settings, Product Catalog, Quote Requests Inbox, Customer Review Approvals, Form Notifications.
- Nav and footer can show logo with or without business name beside it (admin toggle, applies instantly).
- Footer wording pattern: "{Legal name}. All rights reserved."
- Product cards show image, name, description, optional spec-sheet download button (only when a PDF exists), and an Enquire link beside it.
- **Intro animation (plasma-cut reveal)**: glowing red cutting point travels across two dark steel plates with orange sparks; plates split with a flash to reveal brand name (red/white, "AOK Universal Nig Ltd" beneath, red underline sweep), then scene fades into site. Plays once per session; Skip button; skipped entirely for prefers-reduced-motion users; uses live admin brand name.
- **Hero atmosphere layers** over the hero photo (not obscuring it, no video): drifting weld-spark embers rising from bottom (brand red, low-opacity, fade out) and a slow light sweep/sheen across the photo every few seconds. Both respect reduced-motion.

## Decisions, constraints & rationale

- Framework: Vite + React.
- Database fully migrated (reviews, admin setup/rules, storage). Quote requests persist to inbox regardless of email success, so leads are never lost.
- Email edge function deployed; validates input; sends only after admin sets a recipient in Form Notifications. Contact form shows a specific "saved but email failed" message, not a generic error.
- Reviews: public sees approved only; admin approves/deletes.
- Auth: anyone can sign up; only the marked admin account can save changes.
- Product Catalog (replaced old Products editor):
  - Master toggle to show/hide the whole public catalog section; admin-editable eyebrow, title, accent title, description.
  - Per-product publish toggle (unpublish hides publicly but keeps data).
  - Spec-sheet PDFs: PDF-only, max 10 MB, secure storage, admin-only upload; customizable download-link text; public button appears only when a sheet exists, opens PDF in new tab.
- Admin panel uses auto-save with "Saved/Saving" indicator throughout.
- Rebrand applied without overwriting admin's custom AOK text; only missing settings added and footer wording cleaned.
- Intro and hero animations implemented with CSS/JS (no video asset needed) so they don't obstruct the hero image.
- Production build verified passing.

## Open questions & assumptions

- Typography still unspecified; palette largely brand red + dark steel via intro/hero work.
- Full public-site page/section inventory not yet documented.
- Email service/provider configuration details not fully captured.
- Intro animation timing/spark colors may need tuning per user feedback.