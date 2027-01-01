![Airhorn](https://airhorn.org/logo.svg "Airhorn")

---

[![tests](https://github.com/jaredwray/airhorn/actions/workflows/tests.yml/badge.svg)](https://github.com/jaredwray/airhorn/actions/workflows/tests.yml)
[![codecov](https://codecov.io/gh/jaredwray/airhorn/branch/main/graph/badge.svg?token=4OJEEB67Q5)](https://codecov.io/gh/jaredwray/airhorn)
[![license](https://img.shields.io/github/license/jaredwray/airhorn)](https://github.com/jaredwray/airhorn/blob/master/LICENSE)
[![npm](https://img.shields.io/npm/dm/@airhornjs/azure)](https://npmjs.com/package/@airhornjs/azure)
[![npm](https://img.shields.io/npm/v/@airhornjs/azure)](https://npmjs.com/package/@airhornjs/azure)
[![Drydock review](https://img.shields.io/endpoint?url=https%3A%2F%2Fdrydock.org%2Fpublic%2Fbadge%2Fnpm%2F%40airhornjs%2Fazure)](https://drydock.org/diff/@airhornjs/azure)

# @airhornjs/azure

Azure Communication Services and Notification Hubs provider for Airhorn.

## Installation

```bash
npm install airhorn @airhornjs/azure
```

## Features

- SMS sending via Azure Communication Services
- Email sending via Azure Communication Services
- Mobile push notifications to iOS and Android devices via Azure Notification Hubs
- Automatic error handling and retry support
- Integration with Airhorn's notification system
- Support for multiple connection strings

## Usage

### SMS with Azure Communication Services

```typescript
import { Airhorn, AirhornSendType } from 'airhorn';
import { AirhornAzure } from '@airhornjs/azure';

// Create Azure provider for SMS
const azureProvider = new AirhornAzure({
  connectionString: 'endpoint=https://your-service.communication.azure.com/;accesskey=your-key',
});

// Create Airhorn instance with Azure provider
const airhorn = new Airhorn({
  providers: [azureProvider],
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
  { from: '+1234567890' }, // Your sender phone number (must be provisioned in Azure)
);
```

### Email with Azure Communication Services

```typescript
import { Airhorn } from 'airhorn';
import { AirhornAzure } from '@airhornjs/azure';

// Create Azure provider with email support
const azureProvider = new AirhornAzure({
  connectionString: 'endpoint=https://your-service.communication.azure.com/;accesskey=your-key',
});

// Create Airhorn instance
const airhorn = new Airhorn({
  providers: [azureProvider],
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
  { from: 'DoNotReply@yourdomain.com' }, // Must be verified domain in Azure
);
```

The sender can also be set on the template itself (`template.from`) — `options.from` on the send call takes precedence.

### Mobile Push Notifications with Azure Notification Hubs

```typescript
import { Airhorn } from 'airhorn';
import { AirhornAzure } from '@airhornjs/azure';

const azureProvider = new AirhornAzure({
  notificationHubConnectionString: 'Endpoint=sb://your-namespace.servicebus.windows.net/;SharedAccessKeyName=DefaultFullSharedAccessSignature;SharedAccessKey=your-key',
  notificationHubName: 'your-hub-name',
});

const airhorn = new Airhorn({
  providers: [azureProvider],
});

const data = {
  orderId: '12345',
  customerName: 'John',
};

// Send to iOS device via APNs — the template is the content of the notification
const template = {
  content: JSON.stringify({
    aps: {
      alert: {
        title: 'New Order',
        body: 'Hi <%= customerName %>, you have a new order #<%= orderId %>',
      },
      badge: 1,
      sound: 'default',
    },
    // Custom data
    orderId: '12345',
  }),
};

// platform and tags are required. The recipient does not select the platform.
await airhorn.send(
  'device-1',
  template,
  data,
  AirhornSendType.MobilePush,
  {
    from: 'YourApp',
    platform: 'apple',
    tags: 'user:john-doe && ios',
  },
);
```

Set `platform` to `apple` or `android`. Set `tags` to the tag expression. Airhorn does not read the recipient to choose the platform. A send with no tags does not go to the hub.

For Android, Airhorn sends an FCM v1 notification. Google stopped the FCM legacy API in 2024. The template content is the FCM v1 `message` object:

```typescript
const androidTemplate = {
  content: JSON.stringify({
    notification: { title: 'New Order', body: 'You have a new order' },
    data: { orderId: '12345' },
  }),
};
```

You can also put this object in a `message` field. FCM v1 does not accept the legacy fields, for example `priority` at the top level. Use `android.priority` as an alternative.

### Custom Capabilities

By default, the provider enables each service that has a connection string. You can specify which services to enable using the `capabilities` option. The constructor throws an error if a service in `capabilities` has no connection string.

```typescript
// SMS only
const smsProvider = new AirhornAzure({
  connectionString: 'your-connection-string',
  capabilities: [AirhornSendType.SMS],
});

// Email only
const emailProvider = new AirhornAzure({
  connectionString: 'your-connection-string',
  capabilities: [AirhornSendType.Email],
});

// Mobile Push only
const pushProvider = new AirhornAzure({
  notificationHubConnectionString: 'your-hub-connection-string',
  notificationHubName: 'your-hub-name',
  capabilities: [AirhornSendType.MobilePush],
});

// All capabilities (explicit)
const allProvider = new AirhornAzure({
  connectionString: 'your-communication-services-connection-string',
  notificationHubConnectionString: 'your-hub-connection-string',
  notificationHubName: 'your-hub-name',
  capabilities: [AirhornSendType.SMS, AirhornSendType.Email, AirhornSendType.MobilePush],
});
```

## Configuration

### AirhornAzureOptions

- `connectionString` (optional): Azure Communication Services connection string (used for both SMS and Email if specific strings not provided)
- `emailConnectionString` (optional): Specific connection string for Email service
- `smsConnectionString` (optional): Specific connection string for SMS service
- `notificationHubConnectionString` (optional): Azure Notification Hub connection string
- `notificationHubName` (optional): Azure Notification Hub name
- `capabilities` (optional): Array of `AirhornSendType` values to specify which services to enable (defaults to the services that have a connection string)

## Additional Options

For provider-specific options, call the provider directly with a message — the second parameter is passed through to Azure:

### SMS Options

```typescript
await azureProvider.send(message, {
  // Additional SMS options from Azure Communication Services
  deliveryReportTimeoutInSeconds: 300,
  tag: 'custom-tag',
});
```

## Prerequisites

### Azure Communication Services

1. Create an Azure Communication Services resource in Azure Portal
2. Get your connection string from the resource
3. For SMS: Provision a phone number through the Azure Portal
4. For Email: Verify your sending domain

### Azure Notification Hubs

1. Create a Notification Hub namespace and hub in Azure Portal
2. Configure platform credentials (APNs for iOS, FCM v1 for Android)
3. Get your connection string and hub name
4. Implement device registration in your mobile apps. Register Android devices with the FCM v1 platform (`fcmv1`).

## Azure RBAC Permissions

Minimum required permissions for the service principal or managed identity:

### For Communication Services:
- `Azure Communication Services Contributor` role
- Or specific permissions:
  - `Microsoft.Communication/CommunicationServices/read`
  - `Microsoft.Communication/CommunicationServices/write`

### For Notification Hubs:
- `Azure Notification Hubs Contributor` role
- Or specific permissions:
  - `Microsoft.NotificationHubs/Namespaces/NotificationHubs/read`
  - `Microsoft.NotificationHubs/Namespaces/NotificationHubs/write`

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