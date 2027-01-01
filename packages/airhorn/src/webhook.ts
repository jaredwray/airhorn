import { AirhornSendType } from "./index.js";
import type {
	AirhornProvider,
	AirhornProviderMessage,
	AirhornProviderSendResult,
} from "./provider.js";
import { postWebhook } from "./webhook-request.js";

export type AirhornWebhookOptions = {
	/**
	 * Whether to permit a webhook to a private address, for example localhost or 10.0.0.1.
	 * Do not set this to true if a user can supply the webhook URL.
	 * @default false
	 */
	allowPrivateNetwork?: boolean;
	/**
	 * The time limit in milliseconds for the full request.
	 * @default 30000
	 */
	timeout?: number;
	/**
	 * The maximum number of bytes to read from the response body.
	 * For a larger body, `data` on the response is an empty object.
	 * @default 1048576
	 */
	maxResponseBytes?: number;
};

export class AirhornWebhookProvider implements AirhornProvider {
	private _name: string;
	private _capabilities: Array<AirhornSendType>;
	private _options: Required<AirhornWebhookOptions>;

	constructor(options?: AirhornWebhookOptions) {
		this._options = {
			allowPrivateNetwork: options?.allowPrivateNetwork ?? false,
			timeout: options?.timeout ?? 30_000,
			maxResponseBytes: options?.maxResponseBytes ?? 1_048_576,
		};
		this._name = "AirhornWebhookProvider";
		this._capabilities = [AirhornSendType.Webhook];
	}

	// biome-ignore format: disable for this function
	public async send(message: AirhornProviderMessage, options?: { headers?: Record<string, string> }): Promise<AirhornProviderSendResult> {
		const errors: Array<Error> = [];
		// biome-ignore lint/suspicious/noExplicitAny: webhook response
		let response: any = {};
		let success = false;

		try {
			const payload = {
				from: message.from,
				content: message.content,
				timestamp: new Date().toISOString(),
			};

			response = await postWebhook(message.to, {
				...this._options,
				headers: {
					Accept: "*/*",
					"User-Agent": "node",
					"Content-Type": "application/json",
					...options?.headers,
				},
				body: JSON.stringify(payload),
			});
			success = response.status >= 200 && response.status < 300;
		} catch (error) {
			// An AggregateError from a host with two addresses has no message.
			const { message: text, code } = error as NodeJS.ErrnoException;
			const reason = text || code;
			errors.push(new Error(`Webhook request failed: ${reason}`));
			response = { error: reason };
		}

		return {
			success,
			response,
			errors,
		};
	}

	public get name(): string {
		return this._name;
	}

	public get capabilities(): Array<AirhornSendType> {
		return this._capabilities;
	}
}
