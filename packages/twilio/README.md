![Airhorn](https://airhorn.org/logo.svg "Airhorn")

---

[![tests](https://github.com/jaredwray/airhorn/actions/workflows/tests.yml/badge.svg)](https://github.com/jaredwray/airhorn/actions/workflows/tests.yml)
[![codecov](https://codecov.io/gh/jaredwray/airhorn/branch/main/graph/badge.svg?token=4OJEEB67Q5)](https://codecov.io/gh/jaredwray/airhorn)
[![license](https://img.shields.io/github/license/jaredwray/airhorn)](https://github.com/jaredwray/airhorn/blob/master/LICENSE)
[![npm](https://img.shields.io/npm/dm/@airhornjs/twilio)](https://npmjs.com/package/@airhornjs/twilio)
[![npm](https://img.shields.io/npm/v/@airhornjs/twilio)](https://npmjs.com/package/@airhornjs/twilio)
[![Drydock review](https://img.shields.io/endpoint?url=https%3A%2F%2Fdrydock.org%2Fpublic%2Fbadge%2Fnpm%2F%40airhornjs%2Ftwilio)](https://drydock.org/diff/@airhornjs/twilio)

# @airhornjs/twilio

Twilio SMS and SendGrid Email provider for the Airhorn notification system.

## Installation

```bash
npm install airhorn @airhornjs/twilio
```

## Features

- SMS sending via Twilio API
- Email sending via SendGrid API
- Automatic error handling and retry support
- Integration with Airhorn's notification system

## Usage

### SMS with Twilio

```typescript
import { Airhorn, AirhornSendType } from 'airhorn';
import { AirhornTwilio } from '@airhornjs/twilio';

// Create Twilio provider for SMS only
const twilioProvider = new AirhornTwilio({
  accountSid: 'your-account-sid',
  authToken: 'your-auth-token',
});

// Create Airhorn instance with Twilio provider
const airhorn = new Airhorn({
  providers: [twilioProvider],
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
  '+0987654321', // to
  template,
  data,
  AirhornSendType.SMS,
  { from: '+1234567890' }, // your Twilio phone number
);
```

### Email with SendGrid

```typescript
import { Airhorn, AirhornSendType } from 'airhorn';
import { AirhornTwilio } from '@airhornjs/twilio';

// Create Twilio provider with SendGrid support
const twilioProvider = new AirhornTwilio({
  accountSid: 'your-account-sid',
  authToken: 'your-auth-token',
  sendGridApiKey: 'your-sendgrid-api-key', // Enables email support
});

// Create Airhorn instance
const airhorn = new Airhorn({
  providers: [twilioProvider],
});

const data = {
  orderId: '656565',
  customerName: 'John',
};

// Send Email
const template = {
  subject: 'Order Confirmation',
  content: '<h1>Hello <%= customerName %></h1><p>Your order #<%= orderId %> has been confirmed!</p>',
};

const result = await airhorn.send(
  'recipient@example.com', // to
  template,
  data,
  AirhornSendType.Email,
  { from: 'sender@example.com' }, // verified SendGrid sender
);
```

The sender can also be set on the template itself (`template.from`) — `options.from` on the send call takes precedence.

### Both SMS and Email

When configured with both Twilio and SendGrid credentials, the provider supports both SMS and email notifications:

```typescript
const provider = new AirhornTwilio({
  // Twilio SMS configuration
  accountSid: 'your-account-sid',
  authToken: 'your-auth-token',
  
  // SendGrid Email configuration
  sendGridApiKey: 'your-sendgrid-api-key',
  
  // Optional Twilio configuration
  region: 'sydney',
  edge: 'sydney',
  timeout: 10000, // milliseconds
});

// Provider capabilities will include both 'sms' and 'email'
console.log(provider.capabilities); // ['sms', 'email']
```

## Configuration

### AirhornTwilioOptions

- `accountSid` (required): Your Twilio Account SID
- `authToken` (required): Your Twilio Auth Token
- `sendGridApiKey` (optional): Your SendGrid API key (enables email support). Each AirhornTwilio instance stores its own SendGrid key.
- `region` (optional): Twilio region
- `edge` (optional): Twilio edge location
- `timeout` (optional): The time limit in milliseconds for each Twilio request. Twilio uses 30000 if you do not set it. SendGrid email does not use this value.

## Additional Options

For provider-specific options, call the provider directly with a message — the second parameter is passed through to Twilio / SendGrid:

### Twilio SMS Options

```typescript
await twilioProvider.send(message, {
  statusCallback: 'https://example.com/callback',
  maxPrice: '0.50',
  validityPeriod: 14400,
  // ... other Twilio message options
});
```

### SendGrid Email Options

```typescript
await twilioProvider.send(message, {
  replyTo: 'reply@example.com',
  categories: ['transactional', 'order-confirmation'],
  trackingSettings: {
    clickTracking: { enable: true },
    openTracking: { enable: true },
  },
  // ... other SendGrid mail options
});
```

# How to Contribute 

Now that you've set up your workspace, you're ready to contribute changes to the `airhorn` repository you can refer to the [CONTRIBUTING](CONTRIBUTING.md) guide. If you have any questions please feel free to ask by creating an issue and label it `question`.

# Licensing and Copyright

This project is [MIT License © Jared Wray](LICENSE)
