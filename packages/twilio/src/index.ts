import sgMail from "@sendgrid/mail";
import {
	type AirhornProvider,
	type AirhornProviderMessage,
	type AirhornProviderSendResult,
	AirhornSendType,
} from "airhorn";
import twilio from "twilio";

// The twilio package is CommonJS. Node cannot find its named exports from ESM.
// Use the default import, which always works for CommonJS.
const { Twilio } = twilio;

// @sendgrid/mail is CommonJS. Node exposes MailService on the default export.
type SendGridResponse = [
	{
		statusCode: number;
		headers: Record<string, string>;
		body: unknown;
	},
];

type SendGridClient = {
	setApiKey(apiKey: string): void;
	send(data: unknown): Promise<SendGridResponse>;
};

type SendGridModule = SendGridClient & {
	MailService: new () => SendGridClient;
};

const sendGridModule = sgMail as unknown as SendGridModule;

export type AirhornTwilioOptions = {
	accountSid: string;
	authToken: string;
	sendGridApiKey?: string;
	region?: string;
	edge?: string;
	/**
	 * The time limit in milliseconds for each Twilio request. Twilio uses
	 * 30000 if you do not set it. SendGrid email does not use this value.
	 */
	timeout?: number;
};

/**
 * Make an error that is safe to log. Twilio and SendGrid send with axios. When axios
 * gets no response, its error contains the request, and the request contains the
 * account credentials. An error without a request does not change.
 */
function toSafeError(error: unknown): Error {
	const source: Error & {
		code?: string;
		status?: number;
		config?: unknown;
		request?: unknown;
	} = error instanceof Error ? error : new Error(String(error));
	if (source.config === undefined && source.request === undefined) {
		return source;
	}

	const { name, message, stack, code, status } = source;
	return Object.assign(new Error(message), { name, stack, code, status });
}

export class AirhornTwilio implements AirhornProvider {
	public name = "twilio";
	public capabilities: AirhornSendType[] = [AirhornSendType.SMS];

	// A send result holds the provider. A log does not show a #private field.
	#twilioClient: twilio.Twilio;
	#sendGrid?: SendGridClient;

	constructor(options: AirhornTwilioOptions) {
		if (!options.accountSid || !options.authToken) {
			throw new Error("AirhornTwilio requires accountSid and authToken");
		}

		this.#twilioClient = new Twilio(options.accountSid, options.authToken, {
			region: options.region,
			edge: options.edge,
			timeout: options.timeout,
		});

		// Each instance keeps its own SendGrid client and key.
		if (options.sendGridApiKey) {
			this.#sendGrid = new sendGridModule.MailService();
			this.#sendGrid.setApiKey(options.sendGridApiKey);
			this.capabilities.push(AirhornSendType.Email);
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
				if (!this.#sendGrid) {
					throw new Error(
						"SendGrid is not configured. Please provide sendGridApiKey in options",
					);
				}
				return this.sendEmail(message, options, this.#sendGrid);
			}

			throw new Error(
				`AirhornTwilio does not support message type: ${message.type}`,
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
			if (!message.from) {
				throw new Error("From phone number is required for SMS messages");
			}

			const twilioMessage = await this.#twilioClient.messages.create({
				body: message.content,
				from: message.from,
				to: message.to,
				...options,
			});

			result.success = true;
			result.response = {
				sid: twilioMessage.sid,
				status: twilioMessage.status,
				dateCreated: twilioMessage.dateCreated,
				dateSent: twilioMessage.dateSent,
				to: twilioMessage.to,
				from: twilioMessage.from,
				body: twilioMessage.body,
				errorCode: twilioMessage.errorCode,
				errorMessage: twilioMessage.errorMessage,
			};
		} catch (error) {
			const err = toSafeError(error);
			result.errors.push(err);
			result.response = {
				error: err.message,
				details: err,
			};
		}

		return result;
	}

	private async sendEmail(
		message: AirhornProviderMessage,
		// biome-ignore lint/suspicious/noExplicitAny: expected
		options: any,
		sendGrid: SendGridClient,
	): Promise<AirhornProviderSendResult> {
		const result: AirhornProviderSendResult = {
			success: false,
			response: null,
			errors: [],
		};

		try {
			if (!message.from) {
				throw new Error("From email address is required for email messages");
			}

			const msg = {
				to: message.to,
				from: message.from,
				subject: message.subject || "Notification",
				text: message.content,
				html: message.content,
				...options,
			};

			const response = await sendGrid.send(msg);

			result.success = true;
			result.response = {
				accepted: response[0].statusCode === 202,
				messageId: response[0].headers["x-message-id"],
				statusCode: response[0].statusCode,
				body: response[0].body,
			};
		} catch (error) {
			const err = toSafeError(error);
			result.errors.push(err);
			result.response = {
				error: err.message,
				details: err,
			};
		}

		return result;
	}
}
