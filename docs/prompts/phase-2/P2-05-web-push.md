# P2-05 · Web Push notifications

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 2                                                   |
| Depends on      | P1-16                                               |
| Suggested model | Sonnet                                              |
| Size            | M                                                   |
| Plan references | §21                                                 |
| ADRs            | —                                                   |
| Reviewers       | security-reviewer, rtl-i18n-reviewer, code-reviewer |

## Goal

Owners who install the portal get an instant phone notification for every new request, in their language. Email remains the reliable fallback.

## Research first

- [ ] The Web Push protocol with VAPID from a Cloudflare Worker (Web Crypto only; check for a maintained library that works in Workers), payload encryption, TTL and urgency.
- [ ] iOS Web Push (16.4+): it works only for installed home-screen web apps, and requires a permission prompt triggered by a user gesture. Android and desktop behavior.
- [ ] Subscription lifecycle: expiry, 404/410 handling, multiple devices per user.

## Requirements

### Must

- Portal:
  - an "Enable notifications" flow after install (clear bilingual explanation, gesture-triggered);
  - stores the subscription in `push_subscriptions` (migration + RLS);
  - a settings toggle per device;
  - a test notification button.
- Service worker: shows the notification (title and body in the owner's language), opens the request on click.
- Dispatcher: a `push` channel in `notification_outbox`, sent by the api Worker. Expired subscriptions are removed on 404/410. No personal details in the payload beyond "New booking request #BK-0042" (fetch details after opening).
- VAPID keys stored as Worker secrets (a human creates them and records them in the secrets inventory).

### Must not

- No personal data (names, phone numbers) in push payloads.

## Acceptance criteria

1. On an Android device and an iOS 16.4+ installed PWA (manual test, documented with screenshots), a new request triggers a notification within 10 s. Tapping it opens the request.
2. Expired subscriptions are cleaned up (unit test with a mocked 410).
3. Payloads contain no personal data (test).
4. Reviewers: "Ready" / "Safe to merge".
