# P2-01 · Booking Requests module

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 2                                                   |
| Depends on      | P1-16                                               |
| Suggested model | Opus                                                |
| Size            | L                                                   |
| Plan references | §4, §17, §20.1–20.4, §21                            |
| ADRs            | ADR-0006                                            |
| Reviewers       | security-reviewer, rtl-i18n-reviewer, code-reviewer |

## Goal

Visitors request a booking (service, preferred date and time, contact details, notes). Owners manage the bookings in the portal with manual confirmation: New → Contacted → Confirmed → Completed, or Cancelled. There's no real-time availability.

## Research first

- [ ] An accessible, bilingual date and time picker for static pages:
  - native `<input type="date">`/`time` behavior in Arabic locales on iOS and Android vs a library (check maintenance, RTL, bundle size);
  - Asia/Dubai time handling;
  - UAE weekend (Saturday–Sunday since 2022; confirm) and business hours from the site profile.
- [ ] How other booking-request sites handle "preferred time windows" vs exact times for trades and clinics. Keep it simple.

## Requirements

### Must

- A module definition `booking` (`requires: services`) in the registry:
  - Zod form schema;
  - statuses and transitions;
  - notifications;
  - EN/AR messages.
- A migration: `booking_details` (service reference snapshot with name `{en, ar}`, preferred date, time window, notes) plus RLS and tests. `submit_request` gains the booking type (new migration; never edit the old ones).
- Sections: `BookingForm` (standalone and on the service detail page, service preselected) and `BookingCTA`. Versioned, bilingual, screenshot-tested.
- Form rules:
  - dates in the past are rejected;
  - optional closed days from the business hours;
  - time windows (morning, afternoon, evening) or exact time, per site setting.
- Api Worker: the booking type in the forms pipeline (same protections).
- Portal: a Bookings view (filters by status and date, calendar-like list grouped by day), status actions, notes, WhatsApp and call buttons with a prefilled message including the booking details in the owner's language.
- Emails: owner "New booking request" and visitor "Booking request received (not yet confirmed)". Wording in both languages makes it clear the booking isn't confirmed yet.

### Must not

- No promise of availability. No calendar sync or payments.

## Acceptance criteria

1. E2E (EN and AR): a visitor books a service, the owner sees it, changes status to Confirmed and opens WhatsApp with a prefilled message.
2. RLS tests for `booking_details`. The concurrency and numbering tests pass with the booking type.
3. Past dates and closed days are rejected on the client **and** in the Worker (tests).
4. Emails in both languages state "request, not confirmation" (snapshot tests).
5. Reviewers: "Ready" / "Safe to merge".

## Out of scope

- Staff calendars, availability, reminders (Phase 3+).
