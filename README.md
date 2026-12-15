# bye_emails

A micro agent that watches your inbox so you don't have to. Important stuff goes straight to your Telegram — everything else is archived automatically.

```
New email arrives → Jev picks a rule → Telegram notification → Auto-archived
                                              ↓
                          OTP codes extracted, travel added to calendar,
                          newsletters summarized, spam silently archived
```

## Why

Email is a todo list that anyone can add to. Most of it doesn't need you. OTP codes, newsletters, booking confirmations, notifications — they just need to be acknowledged and archived.

bye_emails connects to your inbox via IMAP. Jev decides which of your rules matches, and Haiku 5.5 pulls out codes, trip details, and summaries when the rule needs them. You get a Telegram message with just the important bits. Your inbox stays empty.

## Features

- **Responsive monitoring** — IMAP IDLE with a fallback inbox scan so missed pushes are picked up quickly
- **Smart triage** — GitHub and Linear are matched on the sender. Every other email is scored against your rules by Jev, and an unclear score stays in the inbox
- **Operational filing** — Netdata monitoring alerts and Apple App Store / Google Play submission status changes are briefly notified and then archived
- **OTP extraction** — security codes and action links pulled out and sent directly
- **Newsletter summaries** — financial newsletters broken down by company with bull/bear thesis
- **Travel to calendar** — flights, hotels, trains auto-added via CalDAV (iCloud, Google, Nextcloud). Handles multi-leg flights, timezones, and booking updates without creating duplicates
- **Attachments forwarded** — email attachments sent to Telegram alongside notifications
- **Action buttons** — important emails get "Open email" + "Archive" buttons in Telegram
- **Multi-account** — monitor as many inboxes as you want
- **Stateless** — no database. Uses Gmail labels / IMAP flags to track what's processed
- **Extensible** — plugin system for actions, channel system for notification targets

## Quick start

### You'll need

- [Bun](https://bun.sh)
- A [Telegram bot](https://t.me/botfather)
- A [TypeSafe API key](https://console.typesafe.ai/keys) for Jev
- An [Anthropic API key](https://console.anthropic.com/) for Haiku 5.5
- Gmail IMAP credentials. For Google Workspace, use an app password only if your admin settings allow it.

### Setup

```bash
git clone https://github.com/vincelwt/bye_emails.git
cd bye_emails
bun install
cp config.example.yaml config.yaml
```

Create a `.env`:

```env
TYPESAFE_API_KEY=<typesafe-api-key>
ANTHROPIC_API_KEY=<anthropic-api-key>
GMAIL_USER=you@gmail.com
GMAIL_APP_PASSWORD=<gmail-app-password>
CLDSTART_GMAIL_USER=you@cldstart.com
CLDSTART_GMAIL_APP_PASSWORD=<workspace-gmail-app-password>
TELEGRAM_BOT_TOKEN=<telegram-bot-token>
TELEGRAM_CHAT_ID=<telegram-chat-id>
```

> **Telegram chat ID**: message your bot, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` to find it.

### Run

```bash
bun run start
```

## Configuration

Everything lives in `config.yaml`. Rules are plain English. Jev reads each description and says how well the email matches it.

```yaml
rules:
  - name: github
    description: >
      Emails sent by GitHub, including repository activity, pull requests,
      issues, Actions, Dependabot, and account notifications.
    action: notify_and_archive

  - name: security
    description: >
      OTP codes, login verification, 2FA codes, password reset links,
      security alerts, login notifications.
    action: extract_and_archive

  - name: netdata_alert
    description: >
      Netdata monitoring health, anomaly, threshold, and recovery alerts.
    action: notify_and_archive

  - name: app_store_submission_status
    description: >
      App Store Connect submission and TestFlight review state changes,
      including approval, rejection, review, processing, and release status.
    action: notify_and_archive

  - name: play_store_submission_status
    description: >
      Google Play Console release submission, review, publishing, rollout,
      and availability state changes.
    action: notify_and_archive

  - name: newsletters
    description: >
      Newsletters, especially financial ones. Investment analysis,
      market commentary, stock picks.
    action: summarize_and_archive

  - name: spam-like
    description: >
      Marketing, promotions, social notifications, automated emails
      that don't need action.
    action: notify_and_archive

  - name: receipts
    description: >
      Receipts, invoices, billing statements, payment confirmations,
      subscription receipts, vendor invoices, and bookkeeping copies
      that only need to be filed.
    action: notify_and_archive

  - name: travel
    description: >
      Flight confirmations, hotel reservations, train tickets,
      booking modifications.
    action: calendar_and_archive

  - name: needs_attention
    description: >
      Emails from real people needing a response, important business
      emails, anything requiring direct action.
    action: notify_keep
```

GitHub sender addresses (`@github.com` and its subdomains) are matched before Jev and always use `notify_and_archive`, even when a custom config omits the `github` rule.

Linear sender addresses (`@linear.app` and its subdomains) are archived with `archive_silently` after triage: no Telegram message and no forwarded attachments. The one exception is email the classifier marks as `extract_and_archive`, so Linear login codes still arrive.

### Actions

| Action | What happens |
|--------|-------------|
| `notify_and_archive` | Brief silent notification, auto-archive |
| `extract_and_archive` | Extract OTP/links, notify, auto-archive |
| `summarize_and_archive` | Detailed silent summary, auto-archive |
| `calendar_and_archive` | Add to calendar via CalDAV (or attach .ics), auto-archive |
| `notify_keep` | Full notification with Open + Archive buttons, stays in inbox |
| `archive_silently` | Auto-archive with no notification or attachments |

### Multiple accounts

```yaml
accounts:
  - name: personal
    host: imap.gmail.com
    auth:
      user_env: GMAIL_USER
      pass_env: GMAIL_APP_PASSWORD

  - name: cldstart
    host: imap.gmail.com
    auth:
      user_env: CLDSTART_GMAIL_USER
      pass_env: CLDSTART_GMAIL_APP_PASSWORD
```

The shipped Docker config already includes the `cldstart` account. Set `CLDSTART_GMAIL_USER` to the full Google Workspace address, for example `you@cldstart.com`, and `CLDSTART_GMAIL_APP_PASSWORD` to that account's app password.

### Google Workspace app password

Use this for `CLDSTART_GMAIL_APP_PASSWORD` if your Workspace account can create app passwords.

1. In Google Admin, turn on IMAP:
   `Apps > Google Workspace > Gmail > End User Access > POP and IMAP access > Enable IMAP access for all users`.
2. Sign in as the mailbox user, then make sure 2-Step Verification is enabled.
3. Go to `https://myaccount.google.com/apppasswords` and create a Mail app password.
4. Store the generated 16-character password as `CLDSTART_GMAIL_APP_PASSWORD`.

App passwords are usually set once per app or device, but Google can revoke them when the account password changes. If the App Passwords page is unavailable, check whether the account is under Advanced Protection, is restricted to security-key-only 2-Step Verification, or has an organization policy that blocks app passwords.

### Calendar (CalDAV)

Works with iCloud, Google Calendar, Nextcloud, Fastmail — anything that speaks CalDAV.

Events are deduplicated: if a booking is modified (flight delay, room change), the existing calendar event is updated rather than duplicated. When CalDAV isn't configured, an `.ics` file is attached to the Telegram message instead.

```yaml
plugins:
  calendar:
    provider: icloud
    server_url: https://caldav.icloud.com
    auth_method: Basic
    credentials:
      username: CALDAV_USERNAME
      password: CALDAV_PASSWORD
    calendar_name: Travel
```

<details>
<summary>Google Calendar setup</summary>

```yaml
plugins:
  calendar:
    provider: google
    server_url: https://apidata.googleusercontent.com/caldav/v2/
    auth_method: Oauth
    credentials:
      tokenUrl: GOOGLE_TOKEN_URL
      username: GOOGLE_EMAIL
      refreshToken: GOOGLE_REFRESH_TOKEN
      clientId: GOOGLE_CLIENT_ID
      clientSecret: GOOGLE_CLIENT_SECRET
```

Create OAuth credentials in [Google Cloud Console](https://console.cloud.google.com/), enable CalDAV API, get a refresh token via the OAuth playground.
</details>

## Deploy

### Docker

```bash
docker build -t bye_emails .
docker run -d --env-file .env -v $(pwd)/config.yaml:/app/config.yaml bye_emails
```

### Docker Compose

```yaml
services:
  bye_emails:
    build: .
    env_file: .env
    volumes:
      - ./config.yaml:/app/config.yaml
    restart: unless-stopped
```

### Dokku

```bash
dokku apps:create bye-emails
dokku builder:set bye-emails selected dockerfile
dokku proxy:disable bye-emails
dokku checks:disable bye-emails
dokku config:set bye-emails \
  TYPESAFE_API_KEY=... \
  ANTHROPIC_API_KEY=... \
  GMAIL_USER=you@gmail.com \
  GMAIL_APP_PASSWORD=... \
  CLDSTART_GMAIL_USER=you@cldstart.com \
  CLDSTART_GMAIL_APP_PASSWORD=... \
  TELEGRAM_BOT_TOKEN=... \
  TELEGRAM_CHAT_ID=...
git remote add dokku dokku@your-server:bye-emails
git push dokku main
```

## Extending

### Custom plugin

```typescript
import type { Plugin, PluginContext } from "../types";

export const myPlugin: Plugin = {
  name: "my-plugin",
  async execute(ctx: PluginContext) {
    // ctx.email — parsed email with attachments
    // ctx.classification — rule, confidence, and extracted fields
    // ctx.channels — send notifications
    // ctx.archiveEmail() — archive via IMAP
  },
};
```

Register in `src/index.ts` → `ACTION_TO_PLUGIN`.

### Custom channel

Implement the `Channel` interface — `start()`, `stop()`, `send()`, `sendDocument()`.

## Stack

- [Bun](https://bun.sh) runtime
- [ImapFlow](https://github.com/postalsys/imapflow) for IMAP + IDLE
- [Jev](https://docs.typesafe.ai/) (`@typesafe-ai/sdk`) to choose the rule
- [pi-ai](https://github.com/badlogic/pi-mono/tree/main/packages/ai) for Haiku extraction and summaries
- [tsdav](https://github.com/natelindev/tsdav) for CalDAV
- Telegram Bot API (direct HTTP, no library)

## License

MIT

### Optional downstream Gmail filing

Set `GMAIL_FILING_AFTER` to a UTC timestamp to delegate automatic Gmail filing
after that instant. First create the Gmail label `bye_emails/file`. Completed
plugins request filing with this label alongside the processed label. The
downstream service decides whether to remove INBOX. Category overrides and
automatic moves of processed mail stop. An explicit Archive button still works.

Set `GMAIL_PRODUCT_DOMAINS` to a comma-separated list of recipient domains or
exact addresses handled downstream. For a shared domain, use an address such
as `support@example.org` to keep other mail on that domain in notifications.
After the same cutoff these messages bypass
classification and notifications. Automated service senders still use the
notification plugins. Leave the timestamp unset for standalone operation.
