import fs from "node:fs";
import { Cacheable, type CacheableOptions } from "cacheable";
import { Ecto } from "ecto";
import { Hookified } from "hookified";
import { Writr } from "writr";
import type {
	AirhornProvider,
	AirhornProviderMessage,
	AirhornProviderSendResult,
} from "./provider.js";
import { AirhornStatistics } from "./statistics.js";
import type { AirhornTemplate } from "./template.js";
import {
	type AirhornWebhookOptions,
	AirhornWebhookProvider,
} from "./webhook.js";

export enum AirhornSendStrategy {
	All = "All",
	FailOver = "FailOver",
	RoundRobin = "RoundRobin",
}

export enum AirhornSendType {
	SMS = "sms",
	Email = "email",
	MobilePush = "mobilepush",
	Webhook = "webhook",
}

export type AirhornSendResult = {
	/**
	 * The providers that were used to send the message.
	 */
	providers: Array<AirhornProvider>;
	/**
	 * The message that was sent.
	 */
	message?: AirhornProviderMessage;
	/**
	 * Whether the message was sent successfully.
	 */
	success: boolean;
	/**
	 * The response from the provider.
	 */
	// biome-ignore lint/suspicious/noExplicitAny: expected
	response: any;
	/**
	 * The number of extra attempts after a failed provider send.
	 * Airhorn increases this number for each extra attempt.
	 */
	retries: number;
	/**
	 * The errors that occurred while sending the message.
	 */
	errors: Array<AirhornSendResultError>;
	/**
	 * The time taken to execute the send operation.
	 */
	executionTime: number;
};

export type AirhornSendResultError = {
	/**
	 * The provider that failed to send the message.
	 */
	provider?: AirhornProvider;
	/**
	 * The error that occurred while sending the message.
	 */
	error: Error;
};

export enum AirhornEvent {
	Info = "info",
	Warning = "warning",
	Error = "error",
	SendSuccess = "send.success",
	SendFailure = "send.failure",
}

export enum AirhornHook {
	BeforeSend = "before:Send",
	AfterSend = "after:Send",
}

export type AirhornRetryFunction = (
	message: AirhornProviderMessage,
	failedProvider: AirhornProvider,
	instance: Airhorn,
) => number;

/**
 * The retry limit for one provider.
 * A number greater than 0 is the maximum number of extra attempts.
 * A function receives the message, the failed provider, and the Airhorn instance.
 * The function returns that number.
 */
export type AirhornRetryStrategy = number | AirhornRetryFunction;

export type AirhornSendOptions = {
	/**
	 * The sender of the message (e.g. phone number, email address). This will override the
	 * template's `from` value. If neither is set, providers fall back to their own defaults
	 * or report an error when a sender is required.
	 */
	from?: string;
	/**
	 * The send strategy to use when sending messages. This will override the instance send strategy.
	 * @default AirhornSendStrategy.RoundRobin
	 */
	sendStrategy?: AirhornSendStrategy;
	/**
	 * Whether to throw the errors that Airhorn finds: no provider for the type, a template error, or a hook error.
	 * A provider failure does not throw. Read `success` and `errors` on the result.
	 * This will override the instance throwOnErrors setting.
	 * @default false
	 */
	throwOnErrors?: boolean;
	/**
	 * The number of extra attempts after a provider send fails.
	 * A value of 0 sends the message one time.
	 * A function returns that number. Airhorn calls it on the first failure.
	 * @default 0
	 */
	retries?: AirhornRetryStrategy;
};

/**
 * Convert the retries option to a whole number.
 * An empty value, an invalid number, or a value below 1 means no retry.
 * The function removes the fraction from a positive number.
 */
function resolveRetries(retries?: number): number {
	if (retries === undefined || !Number.isFinite(retries) || retries <= 0) {
		return 0;
	}

	return Math.floor(retries);
}

/**
 * Remove Airhorn options before the provider call.
 * Airhorn puts `from` on the message. Airhorn uses the other removed options itself.
 */
function providerSendOptions(options?: AirhornSendOptions) {
	if (options === undefined) {
		return undefined;
	}

	const { from, retries, sendStrategy, throwOnErrors, ...providerOptions } =
		options;
	return providerOptions;
}

export type AirhornOptions = {
	/**
	 * Whether to enable caching on template generation via Ecto
	 * @default true
	 */
	cache?: boolean | CacheableOptions;
	/**
	 * Whether to collect statistics.
	 * @default false
	 */
	statistics?: boolean;
	/**
	 * The providers to add to the Airhorn instance. AirhornWebhook is added by default unless `useWebhookProvider` is set to false.
	 */
	providers?: Array<AirhornProvider>;
	/**
	 * Whether to use the built-in webhook provider.
	 * @default true
	 */
	useWebhookProvider?: boolean;
	/**
	 * The options for the built-in webhook provider.
	 */
	webhook?: AirhornWebhookOptions;
	/**
	 * The send strategy to use when sending messages.
	 * @default AirhornSendStrategy.RoundRobin
	 */
	sendStrategy?: AirhornSendStrategy;
	/**
	 * Whether to throw the errors that Airhorn finds: no provider for the type, a template error, or a hook error.
	 * A provider failure does not throw. Read `success` and `errors` on the result.
	 * By default we use emitting for errors.
	 * @default false
	 */
	throwOnErrors?: boolean;
};

export class Airhorn extends Hookified {
	private _sendStrategy: AirhornSendStrategy = AirhornSendStrategy.RoundRobin;
	private _statistics: AirhornStatistics = new AirhornStatistics();
	private _providers: Array<AirhornProvider> = [];
	private _roundRobinIndexes = new Map<AirhornSendType, number>();
	private _ecto = new Ecto({ cache: true });

	constructor(options?: AirhornOptions) {
		// biome-ignore format: long format
		super({ throwOnHookError: options?.throwOnErrors ?? false, throwOnEmptyListeners: false, throwOnEmitError: options?.throwOnErrors ?? false });

		// The initial Ecto instance has a cache with limits. Keep it when cache is true.
		if (options?.cache === false) {
			this._ecto = new Ecto({ cache: false });
		} else if (typeof options?.cache === "object") {
			this._ecto.cache = new Cacheable(options.cache);
		}

		if (options?.statistics !== undefined) {
			this._statistics.enabled = options.statistics;
		}

		// Add default webhook provider unless explicitly disabled
		if (options?.useWebhookProvider !== false) {
			this._providers.push(new AirhornWebhookProvider(options?.webhook));
		}

		if (options?.providers !== undefined) {
			this.addProviders(options.providers);
		}

		if (options?.sendStrategy !== undefined) {
			this._sendStrategy = options.sendStrategy;
		}
	}

	/**
	 * Get the cache instance.
	 * @returns {Cacheable} The cache instance.
	 */
	public get cache(): Cacheable | undefined {
		return this._ecto.cache;
	}

	/**
	 * Set the cache instance.
	 * @param {Cacheable} cache - The cache instance.
	 */
	public set cache(cache: Cacheable) {
		this._ecto.cache = cache;
	}

	/**
	 * Get the default send strategy. This can be overridden individually on send calls with options.
	 * @returns {AirhornSendStrategy} The send strategy.
	 */
	public get sendStrategy(): AirhornSendStrategy {
		return this._sendStrategy;
	}

	/**
	 * Set the default send strategy. This can be overridden individually on send calls with options.
	 * @param {AirhornSendStrategy} sendStrategy - The send strategy.
	 */
	public set sendStrategy(sendStrategy: AirhornSendStrategy) {
		this._sendStrategy = sendStrategy;
	}

	/**
	 * Get the throw on errors flag. By default this is set to false
	 * @returns {boolean} The throw on errors flag.
	 */
	public get throwOnErrors(): boolean {
		return this.throwOnEmitError;
	}

	/**
	 * Set the throw on errors flag. By default this is set to false
	 * @param {boolean} throwOnErrors - The throw on errors flag.
	 */
	public set throwOnErrors(throwOnErrors: boolean) {
		this.throwOnEmitError = throwOnErrors;
		this.throwOnHookError = throwOnErrors;
	}

	/**
	 * Get the statistics. By default it is disabled.
	 * To enable it set `statistics.enabled` to true or via options.
	 * @returns {AirhornStatistics} The statistics.
	 */
	public get statistics(): AirhornStatistics {
		return this._statistics;
	}

	/**
	 * Get the providers.
	 * @returns {Array<AirhornProvider>} The providers.
	 */
	public get providers(): Array<AirhornProvider> {
		return this._providers;
	}

	/**
	 * Set the providers.
	 * @param {Array<AirhornProvider>} providers - The providers.
	 */
	public set providers(providers: Array<AirhornProvider>) {
		this._providers = providers;
	}

	/**
	 * Send a notification using the configured send strategy.
	 * @param to
	 * @param template
	 * @param data
	 * @param {AirhornSendType} type - The type of notification to send SMS, Email, Webhook, MobilePush
	 * @param {AirhornSendOptions} options - The send options.
	 * @returns {Promise<AirhornSendResult>} - The result of the send operation.
	 */
	public async send(
		to: string,
		template: AirhornTemplate,
		// biome-ignore lint/suspicious/noExplicitAny: object
		data: Record<string, any>,
		type: AirhornSendType,
		options?: AirhornSendOptions,
	): Promise<AirhornSendResult> {
		const sendStrategy = options?.sendStrategy ?? this._sendStrategy;
		switch (sendStrategy) {
			case AirhornSendStrategy.All: {
				return this.sendAll(to, template, data, type, options);
			}
			case AirhornSendStrategy.FailOver: {
				return this.sendFailOver(to, template, data, type, options);
			}
			default: {
				return this.sendRoundRobin(to, template, data, type, options);
			}
		}
	}

	/**
	 * Send an SMS message.
	 * @param {string} to - The recipient phone number.
	 * @param {AirhornTemplate} template - The template to use.
	 * @param {Record<string, any>} data - The data to populate the template.
	 * @param {AirhornSendOptions} options - The send options.
	 * @returns {Promise<AirhornSendResult>} - The result of the send operation.
	 */
	public async sendSMS(
		to: string,
		template: AirhornTemplate,
		// biome-ignore lint/suspicious/noExplicitAny: object
		data: Record<string, any>,
		options?: AirhornSendOptions,
	): Promise<AirhornSendResult> {
		return this.send(to, template, data, AirhornSendType.SMS, options);
	}

	/**
	 * Send an email message.
	 * @param {string} to - The recipient email address.
	 * @param {AirhornTemplate} template - The template to use.
	 * @param {Record<string, any>} data - The data to populate the template.
	 * @param {AirhornSendOptions} options - The send options.
	 * @returns {Promise<AirhornSendResult>} - The result of the send operation.
	 */
	public async sendEmail(
		to: string,
		template: AirhornTemplate,
		// biome-ignore lint/suspicious/noExplicitAny: object
		data: Record<string, any>,
		options?: AirhornSendOptions,
	): Promise<AirhornSendResult> {
		return this.send(to, template, data, AirhornSendType.Email, options);
	}

	/**
	 * Send a webhook notification.
	 * @param {string} to - The webhook URL.
	 * @param {AirhornTemplate} template - The template to use.
	 * @param {Record<string, any>} data - The data to populate the template.
	 * @param {AirhornSendOptions} options - The send options.
	 * @returns {Promise<AirhornSendResult>} - The result of the send operation.
	 */
	public async sendWebhook(
		to: string,
		template: AirhornTemplate,
		// biome-ignore lint/suspicious/noExplicitAny: object
		data: Record<string, any>,
		options?: AirhornSendOptions,
	): Promise<AirhornSendResult> {
		return this.send(to, template, data, AirhornSendType.Webhook, options);
	}

	/**
	 * Send a mobile push notification.
	 * @param {string} to - The device token or push endpoint.
	 * @param {AirhornTemplate} template - The template to use.
	 * @param {Record<string, any>} data - The data to populate the template.
	 * @param {AirhornSendOptions} options - The send options.
	 * @returns {Promise<AirhornSendResult>} - The result of the send operation.
	 */
	public async sendMobilePush(
		to: string,
		template: AirhornTemplate,
		// biome-ignore lint/suspicious/noExplicitAny: object
		data: Record<string, any>,
		options?: AirhornSendOptions,
	): Promise<AirhornSendResult> {
		return this.send(to, template, data, AirhornSendType.MobilePush, options);
	}

	/**
	 * Send a notification to all providers simultaneously.
	 * @param to
	 * @param template
	 * @param data
	 * @param {AirhornSendType} type - The type of notification to send SMS, Email, Webhook, MobilePush
	 * @param {AirhornSendOptions} options - The send options.
	 * @returns {Promise<AirhornSendResult>} - The result of the send operation.
	 */
	public async sendAll(
		to: string,
		template: AirhornTemplate,
		// biome-ignore lint/suspicious/noExplicitAny: object
		data: Record<string, any>,
		type: AirhornSendType,
		options?: AirhornSendOptions,
	): Promise<AirhornSendResult> {
		const result: AirhornSendResult = {
			success: false,
			response: null,
			providers: [],
			retries: 0,
			executionTime: 0,
			errors: [],
		};

		return this.executeStrategy(
			to,
			template,
			data,
			type,
			options,
			result,
			async (providers, message) => {
				const sendPromises = providers.map(async (provider) => {
					try {
						const providerResult = await this.executeSend(
							provider,
							message,
							options,
							result,
						);
						if (!providerResult.success) {
							this.addProviderErrors(provider, providerResult, result);
						}

						return { provider, result: providerResult };
					} catch (error) {
						const err =
							error instanceof Error ? error : new Error(String(error));
						result.errors.push({ provider, error: err });
						return { provider, error: err };
					}
				});

				const results = await Promise.all(sendPromises);
				result.success = results.some(
					(r) => "result" in r && r.result?.success,
				);
				result.providers = providers;
				result.response = results;
			},
		);
	}

	/**
	 * Send a notification using fail-over strategy (tries providers in order until one succeeds).
	 * @param to
	 * @param template
	 * @param data
	 * @param {AirhornSendType} type - The type of notification to send SMS, Email, Webhook, MobilePush
	 * @param {AirhornSendOptions} options - The send options.
	 * @returns {Promise<AirhornSendResult>} - The result of the send operation.
	 */
	public async sendFailOver(
		to: string,
		template: AirhornTemplate,
		// biome-ignore lint/suspicious/noExplicitAny: object
		data: Record<string, any>,
		type: AirhornSendType,
		options?: AirhornSendOptions,
	): Promise<AirhornSendResult> {
		const result: AirhornSendResult = {
			success: false,
			response: null,
			providers: [],
			retries: 0,
			executionTime: 0,
			errors: [],
		};

		return this.executeStrategy(
			to,
			template,
			data,
			type,
			options,
			result,
			async (providers, message) => {
				for (const provider of providers) {
					try {
						const providerResult = await this.executeSend(
							provider,
							message,
							options,
							result,
						);
						if (providerResult.success) {
							result.success = true;
							result.response = providerResult;
							result.providers = [provider];
							break;
						}

						this.addProviderErrors(provider, providerResult, result);
					} catch (error) {
						const err =
							error instanceof Error ? error : new Error(String(error));
						result.errors.push({ provider, error: err });
					}
				}
			},
		);
	}

	/**
	 * Send a notification using round-robin strategy (cycles through providers).
	 * @param to
	 * @param template
	 * @param data
	 * @param {AirhornSendType} type - The type of notification to send SMS, Email, Webhook, MobilePush
	 * @param {AirhornSendOptions} options - The send options.
	 * @returns {Promise<AirhornSendResult>} - The result of the send operation.
	 */
	public async sendRoundRobin(
		to: string,
		template: AirhornTemplate,
		// biome-ignore lint/suspicious/noExplicitAny: object
		data: Record<string, any>,
		type: AirhornSendType,
		options?: AirhornSendOptions,
	): Promise<AirhornSendResult> {
		const result: AirhornSendResult = {
			success: false,
			response: null,
			providers: [],
			retries: 0,
			executionTime: 0,
			errors: [],
		};

		return this.executeStrategy(
			to,
			template,
			data,
			type,
			options,
			result,
			async (providers, message) => {
				const providerIndex =
					(this._roundRobinIndexes.get(type) ?? 0) % providers.length;
				const provider = providers[providerIndex];
				if (provider) {
					this._roundRobinIndexes.set(type, providerIndex + 1);

					try {
						const providerResult = await this.executeSend(
							provider,
							message,
							options,
							result,
						);
						result.success = providerResult.success;
						result.response = providerResult;
						result.providers = [provider];
						if (!providerResult.success) {
							this.addProviderErrors(provider, providerResult, result);
						}
					} catch (error) {
						const err =
							error instanceof Error ? error : new Error(String(error));
						result.errors.push({ provider, error: err });
					}
				}
			},
		);
	}

	public getProvidersByType(type: AirhornSendType): Array<AirhornProvider> {
		const providers: Array<AirhornProvider> = [];

		// iterate over all providers and add the ones that match the type
		for (const provider of this._providers) {
			if (provider.capabilities.includes(type)) {
				providers.push(provider);
			}
		}

		return providers;
	}

	/**
	 * Add providers to the Airhorn instance.
	 * @param {Array<AirhornProvider>} providers - The providers to add.
	 */
	public addProviders(providers: Array<AirhornProvider>): void {
		for (const provider of providers) {
			this.addProvider(provider);
		}
	}

	/**
	 * Add a provider to the Airhorn instance.
	 * @param {AirhornProvider} provider - The provider to add.
	 */
	public addProvider(provider: AirhornProvider): void {
		if (!this._providers.includes(provider)) {
			this._providers.push(provider);
		}
	}

	/**
	 * Generate a message from a template and data.
	 * @param template - The template to use.
	 * @param data - The data to populate the template.
	 * @param providerType - The type of notification the message is for.
	 * @param options - The send options. `options.from` takes precedence over `template.from`.
	 * @returns The generated message.
	 */
	public async generateMessage(
		to: string,
		template: AirhornTemplate,
		// biome-ignore lint/suspicious/noExplicitAny: object
		data: Record<string, any>,
		providerType: AirhornSendType,
		options?: AirhornSendOptions,
	): Promise<AirhornProviderMessage> {
		const message: AirhornProviderMessage = {
			to,
			from: options?.from ?? template.from ?? "",
			subject: await this._ecto.render(
				template.subject || "",
				data,
				template.templateEngine,
			),
			type: providerType,
			content: await this._ecto.render(
				template.content,
				data,
				template.templateEngine,
			),
		};

		return message;
	}

	/**
	 * Load a template from a file. This is in markdown format with specific header values
	 * @param {string} path - The path to the template file.
	 * @returns {Promise<AirhornTemplate>} The loaded template.
	 */
	public async loadTemplate(path: string): Promise<AirhornTemplate> {
		let template: AirhornTemplate = {
			from: "",
			content: "",
		};

		try {
			if (!fs.existsSync(path)) {
				throw new Error(`Template file not found: ${path}`);
			}
			const templateContent = await fs.promises.readFile(path, "utf-8");
			const writr = new Writr(templateContent);

			// Handle requiredFields as either array or comma-separated string
			let requiredFields = writr.frontMatter.requiredFields;
			if (requiredFields) {
				if (typeof requiredFields === "string") {
					requiredFields = requiredFields
						.split(",")
						.map((field: string) => field.trim());
				} else if (!Array.isArray(requiredFields)) {
					requiredFields = [requiredFields];
				}
			}

			template = {
				from: writr.frontMatter.from || "",
				subject: writr.frontMatter.subject,
				content: writr.body,
				requiredFields: requiredFields,
				templateEngine: writr.frontMatter.templateEngine,
			};
		} catch (error) {
			this.emit(AirhornEvent.Error, error as Error);
		}

		return template;
	}

	/**
	 * Execute the shared send pipeline: resolves providers, generates a message, runs hooks, invokes the
	 * strategy-specific logic, emits events, and records statistics.
	 * @param {string} to - The recipient.
	 * @param {AirhornTemplate} template - The template to use.
	 * @param {Record<string, any>} data - The data to populate the template.
	 * @param {AirhornSendType} type - The type of notification.
	 * @param {AirhornSendOptions | undefined} options - The send options.
	 * @param {AirhornSendResult} result - The result object to populate.
	 * @param {Function} strategyFn - The strategy-specific logic to execute.
	 * @returns {Promise<AirhornSendResult>} - The result of the send operation.
	 */
	private async executeStrategy(
		to: string,
		template: AirhornTemplate,
		// biome-ignore lint/suspicious/noExplicitAny: object
		data: Record<string, any>,
		type: AirhornSendType,
		options: AirhornSendOptions | undefined,
		result: AirhornSendResult,
		strategyFn: (
			providers: Array<AirhornProvider>,
			message: AirhornProviderMessage,
		) => Promise<void>,
	): Promise<AirhornSendResult> {
		const startTime = Date.now();
		const emitter = this.withThrowOnErrors(options?.throwOnErrors);

		try {
			const providers = this.getProvidersByType(type);

			if (providers.length === 0) {
				throw new Error(`No providers available for type: ${type}`);
			}

			const message = await this.generateMessage(
				to,
				template,
				data,
				type,
				options,
			);
			result.message = message;

			await emitter.hook(AirhornHook.BeforeSend, { message, options });

			await strategyFn(providers, message);

			if (result.success) {
				emitter.emit(AirhornEvent.SendSuccess, result);
			} else {
				emitter.emit(AirhornEvent.SendFailure, result);
			}

			await emitter.hook(AirhornHook.AfterSend, { result });
		} catch (error) {
			const err = error instanceof Error ? error : new Error(String(error));
			result.errors.push({ error: err });
			emitter.emit(AirhornEvent.Error, err);
		}

		result.executionTime = Date.now() - startTime;

		if (result.message) {
			this._statistics.submit({
				to: result.message.to,
				from: result.message.from,
				providerType: result.message.type,
				startTime: new Date(startTime),
				duration: result.executionTime,
				success: result.success,
			});
		}

		return result;
	}

	/**
	 * Get the object that emits events and runs hooks for one send.
	 * The object inherits from this instance, so it uses the same listeners and hooks.
	 * Its throwOnErrors value does not change this instance or a different send.
	 * @param {boolean | undefined} throwOnErrors - The value for this send.
	 * @returns {Airhorn} - This instance when there is no value for this send.
	 */
	private withThrowOnErrors(throwOnErrors?: boolean): Airhorn {
		if (throwOnErrors === undefined) {
			return this;
		}

		const emitter: Airhorn = Object.create(this);
		emitter.throwOnErrors = throwOnErrors;
		return emitter;
	}

	/**
	 * Add the errors from a failed provider result to the send result.
	 * If the provider gives no errors, Airhorn adds an error that names the provider.
	 * @param {AirhornProvider} provider - The provider that failed.
	 * @param {AirhornProviderSendResult} providerResult - The result from the provider.
	 * @param {AirhornSendResult} result - The send result to change.
	 */
	private addProviderErrors(
		provider: AirhornProvider,
		providerResult: AirhornProviderSendResult,
		result: AirhornSendResult,
	): void {
		const errors = providerResult.errors?.length
			? providerResult.errors
			: [new Error(`Provider ${provider.name} failed to send`)];
		result.errors.push(...errors.map((error) => ({ provider, error })));
	}

	/**
	 * Send a message with one provider.
	 * Airhorn tries again after a failure, up to `options.retries` extra attempts.
	 * When `retries` is a function, Airhorn calls it on the first failure.
	 * Airhorn removes its own options before the provider call.
	 * @param {AirhornProvider} provider - The provider to send with.
	 * @param {AirhornProviderMessage} message - The message to send.
	 * @param {AirhornSendOptions} options - The send options.
	 * @param {AirhornSendResult} result - The send result. Each extra attempt increases `retries`.
	 * @returns {Promise<AirhornProviderSendResult>} - The result of the send operation.
	 */
	private async executeSend(
		provider: AirhornProvider,
		message: AirhornProviderMessage,
		options: AirhornSendOptions | undefined,
		result: AirhornSendResult,
	): Promise<AirhornProviderSendResult> {
		const retries = options?.retries;
		const providerOptions = providerSendOptions(options);
		let maxRetries: number | undefined;

		const retryLimit = (): number => {
			if (maxRetries !== undefined) {
				return maxRetries;
			}

			const resolved =
				typeof retries === "function"
					? retries(message, provider, this)
					: retries;
			maxRetries = resolveRetries(resolved);
			return maxRetries;
		};

		let attempt = 0;
		while (true) {
			try {
				const providerResult = await provider.send(message, providerOptions);
				if (providerResult.success || attempt >= retryLimit()) {
					return providerResult;
				}
			} catch (error) {
				if (attempt >= retryLimit()) {
					throw error;
				}
			}

			attempt += 1;
			result.retries += 1;
		}
	}
}

export type { AirhornTemplate } from "./template.js";
export type {
	AirhornProvider,
	AirhornProviderMessage,
	AirhornProviderSendResult,
	AirhornWebhookOptions,
};
