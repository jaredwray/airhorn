![Airhorn](https://airhorn.org/logo.svg "Airhorn")

---

[![tests](https://github.com/jaredwray/airhorn/actions/workflows/tests.yml/badge.svg)](https://github.com/jaredwray/airhorn/actions/workflows/tests.yml)
[![codecov](https://codecov.io/gh/jaredwray/airhorn/branch/main/graph/badge.svg?token=4OJEEB67Q5)](https://codecov.io/gh/jaredwray/airhorn)
[![license](https://img.shields.io/github/license/jaredwray/airhorn)](https://github.com/jaredwray/airhorn/blob/master/LICENSE)
[![npm](https://img.shields.io/npm/dm/@airhornjs/aws)](https://npmjs.com/package/@airhornjs/aws)
[![npm](https://img.shields.io/npm/v/@airhornjs/aws)](https://npmjs.com/package/@airhornjs/aws)
[![Drydock review](https://img.shields.io/endpoint?url=https%3A%2F%2Fdrydock.org%2Fpublic%2Fbadge%2Fnpm%2F%40airhornjs%2Faws)](https://drydock.org/diff/@airhornjs/aws)

# @airhornjs/aws

AWS SNS and SES provider for Airhorn.

## Installation

```bash
npm install airhorn @airhornjs/aws
```

## Features

- SMS sending via Amazon SNS (Simple Notification Service)
- Email sending via Amazon SES (Simple Email Service)
- Automatic error handling and retry support
- Integration with Airhorn's notification system
- Support for AWS credentials from environment variables or explicit configuration

## Usage

### SMS with Amazon SNS

```typescript
import { Airhorn, AirhornSendType } from 'airhorn';
import { AirhornAws } from '@airhornjs/aws';

// Create AWS provider for SMS
const awsProvider = new AirhornAws({
  region: 'us-east-1',
  accessKeyId: 'your-access-key', // Optional, uses AWS SDK credential chain
  secretAccessKey: 'your-secret-key', // Optional, uses AWS SDK credential chain
});

// Create Airhorn instance with AWS provider
const airhorn = new Airhorn({
  providers: [awsProvider],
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
  { from: '+1234567890' }, // Your sender ID or phone number
);
```

### Email with Amazon SES

```typescript
import { Airhorn } from 'airhorn';
import { AirhornAws } from '@airhornjs/aws';

// Create AWS provider with SES support
const awsProvider = new AirhornAws({
  region: 'us-east-1',
  accessKeyId: 'your-access-key', // Optional
  secretAccessKey: 'your-secret-key', // Optional
});

// Create Airhorn instance
const airhorn = new Airhorn({
  providers: [awsProvider],
});

const data = {
  orderId: '656565',
  customerName: 'John',
};

// Send Email
const template = {
  subject: 'Order <%= orderId %> Confirmation',
  content: '<h1>Hello <%= customerName %></h1><p>Your order #<%= orderId %> has been confirmed!</p>',
};

const result = await airhorn.send(
  'recipient@example.com', // to
  template,
  data,
  AirhornSendType.Email,
  { from: 'sender@example.com' }, // Must be verified in SES
);
```

The sender can also be set on the template itself (`template.from`) — `options.from` on the send call takes precedence.

### Both SMS and Email

By default, the provider supports both SMS and email notifications:

```typescript
const provider = new AirhornAws({
  region: 'us-east-1',
  // AWS credentials can be provided explicitly or loaded from environment
  accessKeyId: 'your-access-key',
  secretAccessKey: 'your-secret-key',
  sessionToken: 'your-session-token', // Optional for temporary credentials
});

// Provider capabilities will include both 'sms' and 'email' by default
console.log(provider.capabilities); // ['sms', 'email']
```

### Custom Capabilities

You can specify which services to enable using the `capabilities` option:

```typescript
// SMS only
const smsProvider = new AirhornAws({
  region: 'us-east-1',
  capabilities: [AirhornSendType.SMS],
});

// Email only
const emailProvider = new AirhornAws({
  region: 'us-east-1',
  capabilities: [AirhornSendType.Email],
});

// Both (explicit)
const bothProvider = new AirhornAws({
  region: 'us-east-1',
  capabilities: [AirhornSendType.SMS, AirhornSendType.Email],
});
```

### Push Notifications to Mobile Devices (iOS/Android)

Amazon SNS can send push notifications to mobile devices through platform application endpoints. Here's how to send notifications to Apple (APNs) and Android (FCM/GCM) devices:

```typescript
import { Airhorn } from 'airhorn';
import { AirhornAws } from '@airhornjs/aws';

const awsProvider = new AirhornAws({
  region: 'us-east-1',
  capabilities: [AirhornSendType.MobilePush], // SNS handles mobile push
});

const airhorn = new Airhorn({
  providers: [awsProvider],
});

const data = {
  orderId: '12345',
};

// Send to iOS device via APNs — the template is the content of the notification
const template = {
  content: JSON.stringify({
    aps: {
      alert: {
        title: 'New Order',
        body: 'You have a new order #<%= orderId %>',
      },
      badge: 1,
      sound: 'default',
    },
    // Custom data
    orderId: '12345',
  }),
};

// Send to Apple device endpoint ARN
await airhorn.send(
  'arn:aws:sns:us-east-1:123456789012:endpoint/APNS/YourApp/abc123', // iOS endpoint ARN
  template,
  data,
  AirhornSendType.MobilePush,
  { from: 'YourApp' }, // Sender ID
);
```

**Note**: Before sending push notifications, you need to:
1. Create platform applications in SNS for APNs/FCM
2. Register device tokens and create platform endpoints
3. Optionally create SNS topics for broadcasting
4. Configure proper IAM permissions for SNS platform endpoints

## Configuration

### AirhornAwsOptions

- `region` (required): AWS region (e.g., 'us-east-1', 'eu-west-1')
- `accessKeyId` (optional): AWS access key ID (uses AWS SDK credential chain if not provided)
- `secretAccessKey` (optional): AWS secret access key (uses AWS SDK credential chain if not provided)
- `sessionToken` (optional): AWS session token for temporary credentials
- `capabilities` (optional): Array of `AirhornSendType` values to specify which services to enable (defaults to both SMS and Email)

## Additional Options

For provider-specific options, call the provider directly with a message — the second parameter is passed through to SNS / SES:

### Amazon SNS Options

```typescript
await awsProvider.send(message, {
  smsType: 'Promotional', // or 'Transactional' (default)
  maxPrice: '0.50', // Maximum price in USD
  MessageStructure: 'json', // For platform-specific mobile push payloads
  // ... other SNS PublishCommand options
});
```

For an SMS message, Airhorn puts `smsType` and `maxPrice` in `MessageAttributes`. You can also supply `MessageAttributes`. Airhorn adds your attributes to its own.

### Amazon SES Options

```typescript
await awsProvider.send(message, {
  ccAddresses: ['cc@example.com'],
  bccAddresses: ['bcc@example.com'],
  replyToAddresses: ['reply@example.com'],
  returnPath: 'bounces@example.com',
  configurationSetName: 'my-configuration-set',
  tags: [
    { Name: 'campaign', Value: 'summer-sale' },
    { Name: 'customer', Value: 'vip' }
  ],
  // ... other SES SendEmailCommand options
});
```

## Prerequisites

### AWS Credentials

The AWS SDK will automatically look for credentials in the following order:

1. Credentials passed explicitly in `AirhornAwsOptions`
2. Environment variables (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`)
3. Shared credentials file (`~/.aws/credentials`)
4. IAM role (when running on EC2, ECS, Lambda, etc.)

### Amazon SNS Setup

1. Ensure your AWS account has SNS permissions
2. Configure SMS settings in SNS console if needed
3. Note that SMS capabilities and pricing vary by region

### Amazon SES Setup

1. Verify your sender email address or domain in SES
2. Request production access (SES starts in sandbox mode)
3. Configure any necessary SES settings (configuration sets, etc.)

## IAM Permissions

Minimum required IAM permissions:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "sns:Publish"
      ],
      "Resource": "*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "ses:SendEmail"
      ],
      "Resource": "*"
    }
  ]
}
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