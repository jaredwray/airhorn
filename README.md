![Airhorn](site/logo.svg "Airhorn")

[![tests](https://github.com/jaredwray/airhorn/actions/workflows/tests.yml/badge.svg)](https://github.com/jaredwray/airhorn/actions/workflows/tests.yml)
[![codecov](https://codecov.io/gh/jaredwray/airhorn/branch/main/graph/badge.svg?token=4OJEEB67Q5)](https://codecov.io/gh/jaredwray/airhorn)
[![license](https://img.shields.io/github/license/jaredwray/airhorn)](https://github.com/jaredwray/airhorn/blob/master/LICENSE)
[![npm](https://img.shields.io/npm/dm/airhorn)](https://npmjs.com/package/airhorn)
[![npm](https://img.shields.io/npm/v/airhorn)](https://npmjs.com/package/airhorn)
[![Drydock review](https://img.shields.io/endpoint?url=https%3A%2F%2Fdrydock.org%2Fpublic%2Fbadge%2Fnpm%2Fairhorn)](https://drydock.org/diff/airhorn)

# Cloud Native Notifications Library

Airhorn makes it easy to send SMS, SMTP, Webhooks, and mobile push notifications easily using templates through your standard cloud providers. We focused on making it cloud native by default (using cloud services).

# Features

- Supports multiple notification types: SMS, Email, Mobile Push, Webhooks
- A unified API for all notification types using the `send()` method.
- Powerful **Hooks system** via [Hookified](https://hookified.org) (`BeforeSend`, `AfterSend`) for intercepting and modifying messages using `onHook` with `IHook` objects.
- Event Emitting built in by default for extendability and observability.
- Send Strategy (Round Robin, Fail Over, All) Choose the best delivery method for each notification.
- Built in Webhook support for sending notifications to external services.
- Built in support for retries and error handling on sends.
- Advanced caching on template compilation and execution.
- Load a template from a file for easy GitOps based workflows.
- Many supported providers such as Twilio (with Sendgrid), AWS, and Google Cloud.
- Robust (6+ template formats) templating via [ecto](https://github.com/jaredwray/ecto)
- Easily build your own provider with minimal effort via `AirhornProvider` interface.
- Statistics tracking for send successes, failures, and execution times (instance only).
- ESM and Typescript based supporting Nodejs 22+
- Maintained on a regular basis with updates and improvements.

# Getting Started

To get started with Airhorn, you can install the package via npm:

```bash
npm install airhorn @airhornjs/twilio
```

```typescript
import { Airhorn, AirhornSendType } from "airhorn";
import { AirhornTwilio } from "@airhornjs/twilio";

const providers = [
	new AirhornTwilio({
		accountSid: "your_account_sid",
		authToken: "your_auth_token"
	}),
];

const airhorn = new Airhorn({
	providers
});

// this will give you twilio and webhook (built in) support. Now lets create a template and send it!
const template = {
	content: "Hey <%= name %> this is a test message from Airhorn",
	templateEngine: "ejs",
}

const data = { name: "John" };

await airhorn.send("+1234567890", template, data, AirhornSendType.SMS, { from: "+12223334444" });
```

The template is just the content of your message — the recipient (`to`) and sender (`from`) belong to the send call. You can also set `from` on the template itself or fall back to your provider's default sender; the send option takes precedence.

Check out the documentation and providers to learn more!

# Packages

| Package | Description | Documentation |
|---------|-------------|---------------|
| [`airhorn`](packages/airhorn) | Core library with unified send API and webhook support | [README](packages/airhorn/README.md) |
| [`@airhornjs/twilio`](packages/twilio) | Twilio provider for SMS and Email (SendGrid) | [README](packages/twilio/README.md) |
| [`@airhornjs/aws`](packages/aws) | AWS provider for SMS (SNS), Email (SES), and Push (SNS) | [README](packages/aws/README.md) |
| [`@airhornjs/azure`](packages/azure) | Azure provider for SMS, Email, and Push | [README](packages/azure/README.md) |
| [`@airhornjs/pingram`](packages/pingram) | Pingram provider for SMS, Email, and Push | [README](packages/pingram/README.md) |

# Providers

We currently support multiple providers and you can easily add more by following the `AirhornProvider` interface. Here are the supported providers:

We currently support `twilio`, `aws`, `azure`, and `pingram` with thier offerings. Here is a chart showing what functionality is in each:

| Provider | SMS | Email | Push | Webhook |
|----------|-----|-------|------|---------|
| (built in `airhorn`) | ❌  | ❌    | ❌   | ✅      |
| `@airhornjs/twilio`   | ✅  | ✅    | ❌   | ❌      |
| `@airhornjs/aws`      | ✅  | ✅    | ✅   | ❌      |
| `@airhornjs/azure`      | ✅  | ✅    | ✅   | ❌      |
| `@airhornjs/pingram`      | ✅  | ✅    | ✅   | ❌      |

Note: We used to support firebase because of mobile push but it made more sense to focus on `aws` and `azure` because it is more comprehensive.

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

