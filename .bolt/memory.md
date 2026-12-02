# Project memory

## Product intent & audience

- Public-facing business website with quote/contact form and customer reviews.
- Admin owner manages site content, WhatsApp contact, quote inbox, and review approvals.
- Admin account: samsonadeoba16@gmail.com (only this account can edit).

## Brand personality & voice

- Not yet inferred.

## Visual design & UX direction

- Floating WhatsApp button on public site; only renders after a number is saved in admin panel.
- Admin panel accessible by appending `#admin` to the site URL.
- Admin panel sections: content editors, WhatsApp settings, Quote Requests Inbox, Customer Review Approvals, Form Notifications.
- Contact form surfaces a clear message when saved but email notification fails (not a generic error).

## Decisions, constraints & rationale

- Framework: Vite + React.
- Database was empty; all setup/migration files now applied (reviews table → admin setup → admin rules → storage).
- Quote requests are persisted to an inbox table regardless of email success, so leads are never lost.
- Email edge function deployed; sender validates/guards against fake or invalid input.
- Reviews: public visitors see only approved reviews; admin approves or deletes submissions.
- Auth: any visitor can sign up, but only the explicitly marked admin account can save changes.
- Email notifications only send once the admin adds a recipient address in Form Notifications.

## Open questions & assumptions

- Brand personality, palette, typography, and layout direction not yet specified.
- Exact content sections/pages on the public site are not yet documented.
- Email service/provider configuration details not fully captured.