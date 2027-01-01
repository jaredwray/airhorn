// biome-ignore-all lint/suspicious/noExplicitAny: test file
import { inspect } from "node:util";
import { AirhornSendType } from "airhorn";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AirhornTwilio } from "../src/index";
import {
	mockSgSend,
	mockSgSetApiKey,
	mockTwilioCreate,
	sendGridSendKeys,
	TwilioMock,
} from "./setup";

describe("AirhornTwilio", () => {
	let provider: AirhornTwilio;
	const mockOptions = {
		accountSid: "AC1234567890",
		authToken: "test-auth-token",
	};

	beforeEach(() => {
		vi.clearAllMocks();
		provider = new AirhornTwilio(mockOptions);
	});

	describe("constructor", () => {
		it("should have only the SMS capability without a SendGrid key", () => {
			expect(provider.name).toBe("twilio");
			expect(provider.capabilities).toEqual([AirhornSendType.SMS]);
		});

		it("should configure SendGrid when API key is provided", () => {
			vi.clearAllMocks();
			const providerWithEmail = new AirhornTwilio({
				...mockOptions,
				sendGridApiKey: "SG.test-api-key",
			});

			expect(providerWithEmail.capabilities).toContain(AirhornSendType.SMS);
			expect(providerWithEmail.capabilities).toContain(AirhornSendType.Email);
			expect(mockSgSetApiKey).toHaveBeenCalledWith("SG.test-api-key");
		});

		it("should pass region, edge, and timeout to the Twilio client", () => {
			vi.clearAllMocks();
			new AirhornTwilio({
				...mockOptions,
				region: "au1",
				edge: "sydney",
				timeout: 5000,
			});

			expect(TwilioMock).toHaveBeenCalledWith(
				mockOptions.accountSid,
				mockOptions.authToken,
				{ region: "au1", edge: "sydney", timeout: 5000 },
			);
		});

		it("should throw error when accountSid is missing", () => {
			expect(() => {
				new AirhornTwilio({
					accountSid: "",
					authToken: "token",
				});
			}).toThrowError("AirhornTwilio requires accountSid and authToken");
		});

		it("should throw error when authToken is missing", () => {
			expect(() => {
				new AirhornTwilio({
					accountSid: "AC123",
					authToken: "",
				});
			}).toThrowError("AirhornTwilio requires accountSid and authToken");
		});
	});

	describe("SMS sending", () => {
		const mockMessage = {
			to: "+0987654321",
			from: "+1234567890",
			content: "Test SMS message",
			type: AirhornSendType.SMS,
		};

		it("should send SMS successfully", async () => {
			mockTwilioCreate.mockResolvedValueOnce({
				sid: "SM123",
				status: "sent",
				dateCreated: new Date(),
				dateSent: new Date(),
				to: mockMessage.to,
				from: mockMessage.from,
				body: mockMessage.content,
				errorCode: null,
				errorMessage: null,
			});

			const result = await provider.send(mockMessage);

			expect(result.success).toBe(true);
			expect(result.response).toHaveProperty("sid", "SM123");
			expect(result.response).toHaveProperty("status", "sent");
			expect(result.errors).toHaveLength(0);
		});

		it("should require from phone number in message", async () => {
			const messageWithoutFrom = { ...mockMessage, from: "" };
			const result = await provider.send(messageWithoutFrom);

			expect(result.success).toBe(false);
			expect(result.errors).toHaveLength(1);
			expect(result.errors[0].message).toContain(
				"From phone number is required for SMS messages",
			);
		});

		it("should handle SMS send errors", async () => {
			const errorMessage = "Invalid phone number";
			mockTwilioCreate.mockRejectedValueOnce(new Error(errorMessage));

			const result = await provider.send(mockMessage);

			expect(result.success).toBe(false);
			expect(result.errors).toHaveLength(1);
			expect(result.errors[0].message).toBe(errorMessage);
		});
	});

	describe("Email sending", () => {
		let providerWithEmail: AirhornTwilio;
		const mockEmailMessage = {
			to: "recipient@example.com",
			from: "sender@example.com",
			subject: "Test Email",
			content: "<p>Test email content</p>",
			type: AirhornSendType.Email,
		};

		beforeEach(() => {
			vi.clearAllMocks();
			providerWithEmail = new AirhornTwilio({
				...mockOptions,
				sendGridApiKey: "SG.test-api-key",
			});
		});

		it("should send email successfully via SendGrid", async () => {
			mockSgSend.mockResolvedValueOnce([
				{
					statusCode: 202,
					headers: {
						"x-message-id": "msg-123",
					},
					body: "",
				},
			]);

			const result = await providerWithEmail.send(mockEmailMessage);

			expect(result.success).toBe(true);
			expect(result.response).toHaveProperty("accepted", true);
			expect(result.response).toHaveProperty("messageId", "msg-123");
			expect(result.response).toHaveProperty("statusCode", 202);
			expect(result.errors).toHaveLength(0);

			expect(mockSgSend).toHaveBeenCalledWith({
				to: mockEmailMessage.to,
				from: mockEmailMessage.from,
				subject: mockEmailMessage.subject,
				text: mockEmailMessage.content,
				html: mockEmailMessage.content,
			});
		});

		it("should require from email in message", async () => {
			const messageWithoutFrom = { ...mockEmailMessage, from: "" };
			const result = await providerWithEmail.send(messageWithoutFrom);

			expect(result.success).toBe(false);
			expect(result.errors).toHaveLength(1);
			expect(result.errors[0].message).toContain(
				"From email address is required for email messages",
			);
		});

		it("should use default subject when not provided", async () => {
			mockSgSend.mockResolvedValueOnce([
				{
					statusCode: 202,
					headers: { "x-message-id": "msg-789" },
					body: "",
				},
			]);

			const messageWithoutSubject = { ...mockEmailMessage, subject: undefined };
			const result = await providerWithEmail.send(messageWithoutSubject);

			expect(result.success).toBe(true);
			expect(mockSgSend).toHaveBeenCalledWith(
				expect.objectContaining({
					subject: "Notification",
				}),
			);
		});

		it("should handle email send errors", async () => {
			const errorMessage = "Invalid API key";
			mockSgSend.mockRejectedValueOnce(new Error(errorMessage));

			const result = await providerWithEmail.send(mockEmailMessage);

			expect(result.success).toBe(false);
			expect(result.errors).toHaveLength(1);
			expect(result.errors[0].message).toBe(errorMessage);
		});

		it("should keep a separate SendGrid key on each instance", async () => {
			sendGridSendKeys.length = 0;
			const first = new AirhornTwilio({
				...mockOptions,
				sendGridApiKey: "SG.first-key",
			});
			const second = new AirhornTwilio({
				...mockOptions,
				sendGridApiKey: "SG.second-key",
			});
			const accepted = [
				{
					statusCode: 202,
					headers: { "x-message-id": "msg-accepted" },
					body: "",
				},
			];
			mockSgSend
				.mockResolvedValueOnce(accepted)
				.mockResolvedValueOnce(accepted);

			const firstResult = await first.send(mockEmailMessage);
			const secondResult = await second.send(mockEmailMessage);

			expect(firstResult.success).toBe(true);
			expect(secondResult.success).toBe(true);
			expect(sendGridSendKeys).toEqual(["SG.first-key", "SG.second-key"]);
		});

		it("should throw error when trying to send email without SendGrid configured", async () => {
			const result = await provider.send(mockEmailMessage);

			expect(result.success).toBe(false);
			expect(result.errors).toHaveLength(1);
			expect(result.errors[0].message).toContain("SendGrid is not configured");
		});

		it("should require from email for email messages", async () => {
			const providerWithoutFromEmail = new AirhornTwilio({
				...mockOptions,
				sendGridApiKey: "SG.test-api-key",
			});

			const messageWithoutFrom = { ...mockEmailMessage, from: "" };
			const result = await providerWithoutFromEmail.send(messageWithoutFrom);

			expect(result.success).toBe(false);
			expect(result.errors).toHaveLength(1);
			expect(result.errors[0].message).toContain(
				"From email address is required",
			);
		});
	});

	describe("Error credentials", () => {
		// This error has the shape of the axios error for a request without a response.
		const createAxiosError = (authorization: string) =>
			Object.assign(new Error("connect ETIMEDOUT"), {
				name: "AxiosError",
				code: "ETIMEDOUT",
				config: { headers: { Authorization: authorization } },
				request: { _header: `Authorization: ${authorization}` },
			});

		it.each([
			{
				type: AirhornSendType.SMS,
				mock: mockTwilioCreate,
				secret: "Basic QUM6c2VjcmV0",
			},
			{
				type: AirhornSendType.Email,
				mock: mockSgSend,
				secret: "Bearer SG.secret",
			},
		])(
			"should not put the credentials in a failed $type result",
			async ({ type, mock, secret }) => {
				mock.mockRejectedValueOnce(createAxiosError(secret));
				const emailProvider = new AirhornTwilio({
					...mockOptions,
					sendGridApiKey: "SG.secret",
				});

				const result = await emailProvider.send({
					to: "recipient",
					from: "sender",
					content: "Test",
					type,
				});

				expect(result.success).toBe(false);
				expect(
					inspect(result, { depth: null, showHidden: true }),
				).not.toContain(secret);
				expect(result.errors[0]).toMatchObject({
					name: "AxiosError",
					message: "connect ETIMEDOUT",
					code: "ETIMEDOUT",
				});
				expect(result.response.details.code).toBe("ETIMEDOUT");
			},
		);

		it.each([
			{ thrown: "boom", message: "boom" },
			{ thrown: null, message: "null" },
		])(
			"should make an Error from the thrown value $thrown",
			async ({ thrown, message }) => {
				mockTwilioCreate.mockRejectedValueOnce(thrown);

				const result = await provider.send({
					to: "recipient",
					from: "sender",
					content: "Test",
					type: AirhornSendType.SMS,
				});

				expect(result.success).toBe(false);
				expect(result.errors[0]).toBeInstanceOf(Error);
				expect(result.errors[0].message).toBe(message);
				expect(result.response.error).toBe(message);
			},
		);

		it("should keep the details of an API error", async () => {
			const apiError = Object.assign(new Error("Invalid 'To' number"), {
				status: 400,
				code: 21211,
				moreInfo: "https://www.twilio.com/docs/errors/21211",
			});
			mockTwilioCreate.mockRejectedValueOnce(apiError);

			const result = await provider.send({
				to: "recipient",
				from: "sender",
				content: "Test",
				type: AirhornSendType.SMS,
			});

			expect(result.response.details).toBe(apiError);
		});
	});

	describe("Unsupported message types", () => {
		it("should reject unsupported message types", async () => {
			const unsupportedMessage = {
				to: "test",
				from: "test",
				content: "test",
				type: AirhornSendType.MobilePush,
			};

			const result = await provider.send(unsupportedMessage);

			expect(result.success).toBe(false);
			expect(result.errors).toHaveLength(1);
			expect(result.errors[0].message).toContain(
				"AirhornTwilio does not support message type",
			);
		});
	});

	describe("Additional options", () => {
		it("should pass additional options to Twilio SMS", async () => {
			mockTwilioCreate.mockResolvedValueOnce({
				sid: "SM789",
				status: "sent",
			});

			const message = {
				to: "+0987654321",
				from: "+1234567890",
				content: "Test",
				type: AirhornSendType.SMS,
			};

			const additionalOptions = {
				statusCallback: "https://example.com/callback",
				maxPrice: "0.50",
			};

			await provider.send(message, additionalOptions);

			expect(mockTwilioCreate).toHaveBeenCalledWith({
				body: message.content,
				from: message.from,
				to: message.to,
				...additionalOptions,
			});
		});

		it("should pass additional options to SendGrid email", async () => {
			mockSgSend.mockResolvedValueOnce([
				{
					statusCode: 202,
					headers: { "x-message-id": "msg-custom" },
					body: "",
				},
			]);

			const providerWithEmail = new AirhornTwilio({
				...mockOptions,
				sendGridApiKey: "SG.test-api-key",
			});

			const message = {
				to: "recipient@example.com",
				from: "sender@example.com",
				subject: "Test",
				content: "Test content",
				type: AirhornSendType.Email,
			};

			const additionalOptions = {
				replyTo: "reply@example.com",
				categories: ["test", "notification"],
			};

			await providerWithEmail.send(message, additionalOptions);

			expect(mockSgSend).toHaveBeenCalledWith({
				to: message.to,
				from: message.from,
				subject: message.subject,
				text: message.content,
				html: message.content,
				...additionalOptions,
			});
		});
	});
});
