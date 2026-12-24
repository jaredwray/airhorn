![Airhorn](https://airhorn.org/logo.svg "Airhorn")

---

[![tests](https://github.com/jaredwray/airhorn/actions/workflows/tests.yml/badge.svg)](https://github.com/jaredwray/airhorn/actions/workflows/tests.yml)
[![codecov](https://codecov.io/gh/jaredwray/airhorn/branch/main/graph/badge.svg?token=4OJEEB67Q5)](https://codecov.io/gh/jaredwray/airhorn)
[![license](https://img.shields.io/github/license/jaredwray/airhorn)](https://github.com/jaredwray/airhorn/blob/master/LICENSE)
[![npm](https://img.shields.io/npm/dm/@airhornjs/pingram)](https://npmjs.com/package/@airhornjs/pingram)
[![npm](https://img.shields.io/npm/v/@airhornjs/pingram)](https://npmjs.com/package/@airhornjs/pingram)
[![Drydock review](https://img.shields.io/endpoint?url=https%3A%2F%2Fdrydock.org%2Fpublic%2Fbadge%2Fnpm%2F%40airhornjs%2Fpingram)](https://drydock.org/diff/@airhornjs/pingram)

# @airhornjs/pingram

[Pingram](https://www.pingram.io) (formerly NotificationAPI) provider for Airhorn.

## Installation

```bash
npm install airhorn @airhornjs/pingram
```

## Features

- SMS sending via the Pingram API
- Email sending via the Pingram API
- Mobile push notifications via the Pingram API
- One API key for all channels — no per-channel infrastructure to configure
- Multi-region support (`us`, `eu`, `ca`)
- Automatic error handling and integration with Airhorn's notification system

## Usage

### SMS with Pingram

```typescript
import { Airhorn, AirhornSendType } from 'airhorn';
import { AirhornPingram } from '@airhornjs/pingram';

// Create Pingram provider
const pingramProvider = new AirhornPingram({
  apiKey: 'pingram_sk_your_api_key',
});

// Create Airhorn instance with Pingram provider
const airhorn = new Airhorn({
  providers: [pingramProvider],
});

const data = {
  orderId: '12345',
  customerName: 'John',
};

// The template is the content of the message
const template = {
  content: 'Hello <%= customerName %>!, your order #<%= orderId %> has been shipped!',
};

// Send SMS — the sender is part of the send call
const result = await airhorn.send(
  '+16175551212', // to (E.164 format)
  template,
  data,
  AirhornSendType.SMS,
  { from: '+1234567890' }, // Optional: your Pingram sender number (defaults to your provisioned number)
);
```

### Email with Pingram

```typescript
import { Airhorn, AirhornSendType } from 'airhorn';
import { AirhornPingram } from '@airhornjs/pingram';

const pingramProvider = new AirhornPingram({
  apiKey: 'pingram_sk_your_api_key',
});

const airhorn = new Airhorn({
  providers: [pingramProvider],
});

const data = {
  orderId: '656565',
  customerName: 'John',
};

// Send Email
const template = {
  subject: 'Order Confirmation: <%= orderId %>',
  content: 'Hi <%= customerName %>, your order #<%= orderId %> has been confirmed!',
};

const result = await airhorn.send(
  'recipient@example.com', // to
  template,
  data,
  AirhornSendType.Email,
  { from: 'notifications@yourdomain.com' }, // Optional: must be a verified sender in Pingram
);
```

The sender can also be set on the template itself (`template.from`) — `options.from` on the send call takes precedence, and Pingram's `sendDefaults` fill in when neither is set.

### Mobile Push Notifications with Pingram

Pingram delivers mobile push notifications to the device tokens registered for a user, so the `to` value is the Pingram user identifier. Device tokens are registered through the Pingram client SDKs in your mobile apps.

```typescript
import { Airhorn, AirhornSendType } from 'airhorn';
import { AirhornPingram } from '@airhornjs/pingram';

const pingramProvider = new AirhornPingram({
  apiKey: 'pingram_sk_your_api_key',
});

const airhorn = new Airhorn({
  providers: [pingramProvider],
});

const data = {
  orderId: '12345',
  customerName: 'John',
};

const template = {
  subject: 'New Order', // Used as the push notification title
  content: 'Hi <%= customerName %>, you have a new order #<%= orderId %>',
};

await airhorn.send(
  'user-123', // Pingram user id with registered push tokens
  template,
  data,
  AirhornSendType.MobilePush,
  { from: 'YourApp' },
);
```

### Custom Capabilities

You can specify which services to enable using the `capabilities` option:

```typescript
// SMS only
const smsProvider = new AirhornPingram({
  apiKey: 'pingram_sk_your_api_key',
  capabilities: [AirhornSendType.SMS],
});

// Email only
const emailProvider = new AirhornPingram({
  apiKey: 'pingram_sk_your_api_key',
  capabilities: [AirhornSendType.Email],
});

// All capabilities (explicit)
const allProvider = new AirhornPingram({
  apiKey: 'pingram_sk_your_api_key',
  capabilities: [AirhornSendType.SMS, AirhornSendType.Email, AirhornSendType.MobilePush],
});
```

## Configuration

### AirhornPingramOptions

- `apiKey` (required): Your Pingram API key (starts with `pingram_sk_`)
- `region` (optional): Pingram API region — `us` (default), `eu`, or `ca`
- `baseUrl` (optional): Custom base URL for the Pingram API (overrides `region`)
- `notificationType` (optional): The Pingram notification type identifier used for sends (defaults to `airhorn`). Pingram creates the notification type automatically if it does not exist
- `capabilities` (optional): Array of `AirhornSendType` values to specify which services to enable (defaults to SMS, Email, and MobilePush)
- `sendDefaults` (optional): Typed Pingram request defaults merged into every send request (e.g. `templateId`, `parameters`, or channel content defaults like `email.senderName` and `sms.from`). Message-derived values take precedence

## Send Defaults

Pingram-specific request fields are configured on the provider through `sendDefaults`, keeping the `airhorn.send()` surface generic. The defaults are fully typed against the Pingram SDK and merged into every send request beneath the message values, so the message always wins:

```typescript
const pingramProvider = new AirhornPingram({
  apiKey: 'pingram_sk_your_api_key',
  sendDefaults: {
    templateId: 'my_template',          // Use a specific Pingram template
    parameters: { plan: 'pro' },        // Pingram template merge tags
    sms: { from: '+15550001111' },      // Default SMS sender number
    email: { senderName: 'Acme Corp' }, // Default email sender name
  },
});
```

For one-off, per-message Pingram options (for example a scheduled delivery), call the provider directly — the second argument is merged into the request last and can override anything:

```typescript
await pingramProvider.send(message, {
  schedule: '2026-12-25T00:00:00Z',
});
```

## Prerequisites

1. Create a [Pingram](https://www.pingram.io) account
2. Get your API key from the Pingram dashboard
3. For SMS: use the included number or provision your own through Pingram
4. For Email: verify your sending domain (or use Pingram's shared domain)
5. For Mobile Push: register device tokens for your users via the Pingram client SDKs

## Testing

```bash
pnpm test
```

# How to Contribute

[Open an issue](https://github.com/jaredwray/airhorn/issues/new/choose) to report a bug, request a feature, or suggest a documentation change.
For bugs, include the package version, a small example, and the expected and actual results.

For questions, include the relevant code and what you tried. Remove credentials and private data.

Only maintainers and trusted collaborators can open pull requests.
[Read why Jared changed how he accepts open source contributions](https://jaredwray.com/blog/open-source-contributions).

See the [contribution guide](https://github.com/jaredwray/airhorn/blob/main/CONTRIBUTING.md) and [Code of Conduct](https://github.com/jaredwray/airhorn/blob/main/CODE_OF_CONDUCT.md).
To report a vulnerability in private, follow the [security policy](https://github.com/jaredwray/airhorn/blob/main/SECURITY.md).

# Licensing and Copyright

This project is [MIT License © Jared Wray](LICENSE)
