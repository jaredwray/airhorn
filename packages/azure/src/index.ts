import {
	EmailClient,
	type EmailMessage,
	type EmailSendResult,
} from "@azure/communication-email";
import { SmsClient } from "@azure/communication-sms";
import {
	createAppleNotification,
	createFcmV1Notification,
	NotificationHubsClient,
} from "@azure/notification-hubs";
import {
	type AirhornProvider,
	type AirhornProviderMessage,
	type AirhornProviderSendResult,
	AirhornSendType,
} from "airhorn";

export type AirhornAzureOptions = {
	connectionString?: string;
	emailConnectionString?: string;
	smsConnectionString?: string;
	notificationHubConnectionString?: string;
	notificationHubName?: string;
	capabilities?: AirhornSendType[];
};

export class AirhornAzure implements AirhornProvider {
	public name = "azure";
	public capabilities: AirhornSendType[];

	// A send result holds the provider. A log does not show a #private field.
	#emailClient?: EmailClient;
	#smsClient?: SmsClient;
	#notificationHubClient?: NotificationHubsClient;

	constructor(options: AirhornAzureOptions) {
		const isEnabled = (type: AirhornSendType): boolean =>
			options.capabilities?.includes(type) ?? true;

		const smsConnStr = options.smsConnectionString || options.connectionString;
		if (smsConnStr && isEnabled(AirhornSendType.SMS)) {
			this.#smsClient = new SmsClient(smsConnStr);
		}

		if (
			options.notificationHubConnectionString &&
			options.notificationHubName &&
			isEnabled(AirhornSendType.MobilePush)
		) {
			this.#notificationHubClient = new NotificationHubsClient(
				options.notificationHubConnectionString,
				options.notificationHubName,
			);
		}

		const emailConnStr =
			options.emailConnectionString || options.connectionString;
		if (emailConnStr && isEnabled(AirhornSendType.Email)) {
			this.#emailClient = new EmailClient(emailConnStr);
		}

		// Airhorn sends a message to each provider that has the capability. Thus a
		// capability without a client causes failed sends.
		const configured: AirhornSendType[] = [];
		if (this.#smsClient) {
			configured.push(AirhornSendType.SMS);
		}
		if (this.#notificationHubClient) {
			configured.push(AirhornSendType.MobilePush);
		}
		if (this.#emailClient) {
			configured.push(AirhornSendType.Email);
		}

		this.capabilities = options.capabilities ?? configured;
		for (const type of this.capabilities) {
			if (!configured.includes(type)) {
				throw new Error(
					`AirhornAzure has no connection string for the capability: ${type}`,
				);
			}
		}
	}

	async send(
		message: AirhornProviderMessage,
		// biome-ignore lint/suspicious/noExplicitAny: expected
		options?: any,
	): Promise<AirhornProviderSendResult> {
		const result: AirhornProviderSendResult = {
			success: false,
			response: null,
			errors: [],
		};

		try {
			if (message.type === AirhornSendType.SMS) {
				return this.sendSMS(message, options);
			}

			if (message.type === AirhornSendType.Email) {
				return this.sendEmail(message, options);
			}

			if (message.type === AirhornSendType.MobilePush) {
				return this.sendMobilePush(message, options);
			}

			throw new Error(
				`AirhornAzure does not support message type: ${message.type}`,
			);
		} catch (error) {
			const err = error instanceof Error ? error : new Error(String(error));
			result.errors.push(err);
			result.response = {
				error: err.message,
				details: error,
			};
		}

		return result;
	}

	private async sendSMS(
		message: AirhornProviderMessage,
		// biome-ignore lint/suspicious/noExplicitAny: expected
		options?: any,
	): Promise<AirhornProviderSendResult> {
		const result: AirhornProviderSendResult = {
			success: false,
			response: null,
			errors: [],
		};

		try {
			if (!this.#smsClient) {
				throw new Error("SMS client is not configured");
			}

			if (!message.from) {
				throw new Error("From phone number is required for SMS messages");
			}

			const sendResult = await this.#smsClient.send(
				{
					from: message.from,
					to: [message.to],
					message: message.content,
				},
				options,
			);

			// Check if all messages were sent successfully
			const successfulMessages = sendResult.filter(
				// biome-ignore lint/suspicious/noExplicitAny: Azure SDK type
				(msg: any) => msg.successful,
			);
			const failedMessages = sendResult.filter(
				// biome-ignore lint/suspicious/noExplicitAny: Azure SDK type
				(msg: any) => !msg.successful,
			);

			if (failedMessages.length > 0) {
				for (const failed of failedMessages) {
					result.errors.push(
						new Error(
							`Failed to send SMS to ${failed.to}: ${failed.errorMessage}`,
						),
					);
				}
			}

			result.success = successfulMessages.length > 0;
			result.response = {
				successful: successfulMessages.length,
				failed: failedMessages.length,
				results: sendResult,
			};
		} catch (error) {
			const err = error instanceof Error ? error : new Error(String(error));
			result.errors.push(err);
			result.response = {
				error: err.message,
				details: error,
			};
		}

		return result;
	}

	private async sendEmail(
		message: AirhornProviderMessage,
		// biome-ignore lint/suspicious/noExplicitAny: expected
		options?: any,
	): Promise<AirhornProviderSendResult> {
		const result: AirhornProviderSendResult = {
			success: false,
			response: null,
			errors: [],
		};

		try {
			if (!this.#emailClient) {
				throw new Error("Email client is not configured");
			}

			if (!message.from) {
				throw new Error("From email address is required for email messages");
			}

			const emailMessage: EmailMessage = {
				senderAddress: message.from,
				recipients: {
					to: [{ address: message.to }],
					cc: options?.cc?.map((email: string) => ({ address: email })),
					bcc: options?.bcc?.map((email: string) => ({ address: email })),
				},
				content: {
					subject: message.subject || "Notification",
					plainText: message.content,
					html: options?.html || message.content,
				},
				attachments: options?.attachments,
				replyTo: options?.replyTo ? [{ address: options.replyTo }] : undefined,
				headers: options?.headers,
			};

			const poller = await this.#emailClient.beginSend(emailMessage);
			const sendResult: EmailSendResult = await poller.pollUntilDone();

			result.success = sendResult.status === "Succeeded";
			result.response = {
				id: sendResult.id,
				status: sendResult.status,
				error: sendResult.error,
			};

			if (sendResult.error) {
				result.errors.push(
					new Error(`Email send failed: ${sendResult.error.message}`),
				);
			}
		} catch (error) {
			const err = error instanceof Error ? error : new Error(String(error));
			result.errors.push(err);
			result.response = {
				error: err.message,
				details: error,
			};
		}

		return result;
	}

	private async sendMobilePush(
		message: AirhornProviderMessage,
		// biome-ignore lint/suspicious/noExplicitAny: expected
		options?: any,
	): Promise<AirhornProviderSendResult> {
		const result: AirhornProviderSendResult = {
			success: false,
			response: null,
			errors: [],
		};

		try {
			if (!this.#notificationHubClient) {
				throw new Error("Notification Hub client is not configured");
			}

			if (!message.from) {
				throw new Error("From identifier is required for mobile push messages");
			}

			if (
				!options ||
				(options.platform !== "apple" && options.platform !== "android")
			) {
				throw new Error(
					"Mobile push requires options.platform to be apple or android",
				);
			}

			const tags = options.tags;
			if (typeof tags !== "string" || tags.trim() === "") {
				throw new Error("Mobile push requires options.tags");
			}

			const payload =
				typeof message.content === "string"
					? JSON.parse(message.content)
					: message.content;
			const notification =
				options.platform === "apple"
					? createAppleNotification({
							body: JSON.stringify(payload),
							headers: options.apnsHeaders,
						})
					: createFcmV1Notification({
							// FCM v1 rejects a payload that has no message field.
							body: JSON.stringify(
								payload.message ? payload : { message: payload },
							),
						});

			const notificationResult =
				await this.#notificationHubClient.sendNotification(notification, {
					tagExpression: tags,
				});

			result.success = notificationResult.state === "Enqueued";
			result.response = {
				notificationId: notificationResult.notificationId,
				state: notificationResult.state,
				correlationId: notificationResult.correlationId,
			};

			if (notificationResult.state !== "Enqueued") {
				result.errors.push(
					new Error(
						`Notification failed with state: ${notificationResult.state}`,
					),
				);
			}
		} catch (error) {
			const err = error instanceof Error ? error : new Error(String(error));
			result.errors.push(err);
			result.response = {
				error: err.message,
				details: error,
			};
		}

		return result;
	}
}
