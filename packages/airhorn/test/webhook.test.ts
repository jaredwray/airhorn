import dns from "node:dns";
import http, {
	type IncomingHttpHeaders,
	type RequestListener,
	type ServerResponse,
} from "node:http";
import net, { type AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Airhorn, AirhornSendType } from "../src/index.js";
import type { AirhornProviderMessage } from "../src/provider.js";
import type { AirhornTemplate } from "../src/template.js";
import { AirhornWebhookProvider } from "../src/webhook.js";

type ReceivedRequest = {
	method?: string;
	headers: IncomingHttpHeaders;
	// biome-ignore lint/suspicious/noExplicitAny: JSON body
	body: any;
};

describe("AirhornWebhookProvider", () => {
	let server: http.Server;
	let port: number;
	let webhookUrl: string;
	let requests: Array<ReceivedRequest>;
	let respond: (response: ServerResponse) => void;

	const sendJson = (status: number, data: unknown) => {
		respond = (response) => {
			response.writeHead(status, { "content-type": "application/json" });
			response.end(JSON.stringify(data));
		};
	};

	const createMessage = (to = webhookUrl): AirhornProviderMessage => ({
		to,
		type: AirhornSendType.Webhook,
		content: "Test message content",
		from: "sender@example.com",
	});

	beforeEach(async () => {
		requests = [];
		sendJson(200, { success: true });
		const listener: RequestListener = async (request, response) => {
			const chunks: Array<Buffer> = [];
			for await (const chunk of request) {
				chunks.push(chunk);
			}

			requests.push({
				method: request.method,
				headers: request.headers,
				body: JSON.parse(Buffer.concat(chunks).toString()),
			});
			respond(response);
		};
		server = http.createServer(listener);
		await new Promise<void>((resolve) => {
			server.listen(0, "127.0.0.1", resolve);
		});
		port = (server.address() as AddressInfo).port;
		webhookUrl = `http://127.0.0.1:${port}/webhook`;
	});

	afterEach(async () => {
		vi.restoreAllMocks();
		server.closeAllConnections();
		await new Promise((resolve) => server.close(resolve));
	});

	test("should have the correct name and capabilities", () => {
		const provider = new AirhornWebhookProvider();
		expect(provider.name).toBe("AirhornWebhookProvider");
		expect(provider.capabilities).toEqual([AirhornSendType.Webhook]);
	});

	describe("send", () => {
		let provider: AirhornWebhookProvider;

		beforeEach(() => {
			provider = new AirhornWebhookProvider({ allowPrivateNetwork: true });
		});

		test("should post the message and return the response", async () => {
			const result = await provider.send(createMessage());

			expect(result.success).toBe(true);
			expect(result.errors).toEqual([]);
			expect(result.response).toEqual({
				status: 200,
				statusText: "OK",
				data: { success: true },
				headers: expect.objectContaining({
					"content-type": "application/json",
				}),
			});

			expect(requests).toHaveLength(1);
			expect(requests[0].method).toBe("POST");
			expect(requests[0].headers["content-type"]).toBe("application/json");
			const { from, content, timestamp } = requests[0].body;
			expect(from).toBe("sender@example.com");
			expect(content).toBe("Test message content");
			expect(new Date(timestamp).toISOString()).toBe(timestamp);
		});

		test("should send custom headers", async () => {
			await provider.send(createMessage(), {
				headers: { "X-API-Key": "test-key", "content-type": "text/plain" },
			});

			expect(requests[0].headers["x-api-key"]).toBe("test-key");
			expect(requests[0].headers["content-type"]).toBe("text/plain");
		});

		test("should fail for an HTTP error status", async () => {
			sendJson(400, { error: "Invalid payload" });

			const result = await provider.send(createMessage());

			expect(result.success).toBe(false);
			expect(result.errors).toEqual([]);
			expect(result.response).toMatchObject({
				status: 400,
				statusText: "Bad Request",
				data: { error: "Invalid payload" },
			});
		});

		test("should fail for a redirect and not follow it", async () => {
			respond = (response) => {
				response.writeHead(307, { location: `${webhookUrl}/next` }).end();
			};

			const result = await provider.send(createMessage());

			expect(result.success).toBe(false);
			expect(result.response.status).toBe(307);
			expect(requests).toHaveLength(1);
		});

		test("should succeed when the response body is not JSON", async () => {
			respond = (response) => {
				response.end("accepted");
			};

			const result = await provider.send(createMessage());

			expect(result.success).toBe(true);
			expect(result.errors).toEqual([]);
			expect(result.response.data).toEqual({});
		});

		test("should report a network error", async () => {
			respond = (response) => {
				response.destroy();
			};

			const result = await provider.send(createMessage());

			expect(result.success).toBe(false);
			expect(result.errors[0].message).toBe(
				"Webhook request failed: socket hang up",
			);
			expect(result.response).toEqual({ error: "socket hang up" });
		});

		// Node.js gives an AggregateError when each address of a host refuses the
		// connection. This error has a code and no message.
		test("should report the error code when the error has no message", async () => {
			vi.spyOn(dns, "lookup").mockImplementation(((
				_hostname: string,
				_options: unknown,
				callback: (...values: Array<unknown>) => void,
			) =>
				callback(null, [
					{ address: "127.0.0.1", family: 4 },
					{ address: "::1", family: 6 },
				])) as never);
			await new Promise((resolve) => server.close(resolve));

			const result = await provider.send(
				createMessage(`http://two-addresses.test:${port}/webhook`),
			);

			expect(result.success).toBe(false);
			expect(result.errors[0].message).toBe(
				"Webhook request failed: ECONNREFUSED",
			);
			expect(result.response).toEqual({ error: "ECONNREFUSED" });
		});

		test("should use one connection for two webhooks to one receiver", async () => {
			let connections = 0;
			server.on("connection", () => {
				connections++;
			});

			await provider.send(createMessage());
			await provider.send(createMessage());

			expect(requests).toHaveLength(2);
			expect(connections).toBe(1);
		});

		test("should use TLS for an https URL", async () => {
			const result = await provider.send(
				createMessage(webhookUrl.replace("http:", "https:")),
			);

			// The server uses plain HTTP, so a correct client cannot connect.
			expect(result.success).toBe(false);
			expect(requests).toHaveLength(0);
		});
	});

	describe("limits", () => {
		const invalidLimits = [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY];

		test.each([...invalidLimits, 2_147_483_648])(
			"should reject %s as the time limit",
			(timeout) => {
				expect(() => new AirhornWebhookProvider({ timeout })).toThrow(
					RangeError,
				);
			},
		);

		test.each(invalidLimits)(
			"should reject %s as the maximum number of response bytes",
			(maxResponseBytes) => {
				expect(() => new AirhornWebhookProvider({ maxResponseBytes })).toThrow(
					RangeError,
				);
			},
		);

		test("should accept the smallest and the largest limits", () => {
			expect(
				() => new AirhornWebhookProvider({ timeout: 1, maxResponseBytes: 1 }),
			).not.toThrow();
			expect(
				() => new AirhornWebhookProvider({ timeout: 2_147_483_647 }),
			).not.toThrow();
		});

		test("should fail when there is no response in the time limit", async () => {
			respond = () => {};
			const provider = new AirhornWebhookProvider({
				allowPrivateNetwork: true,
				timeout: 100,
			});

			const result = await provider.send(createMessage());

			expect(result.success).toBe(false);
			expect(result.errors[0].message).toBe(
				"Webhook request failed: No response in 100 ms",
			);
		});

		test("should fail when the receiver changes the protocol", async () => {
			const receiver = net.createServer((socket) => {
				socket.on("error", () => {});
				socket.once("data", () => {
					socket.write(
						"HTTP/1.1 101 Switching Protocols\r\nUpgrade: x\r\nConnection: Upgrade\r\n\r\n",
					);
				});
			});
			await new Promise<void>((resolve) => {
				receiver.listen(0, "127.0.0.1", resolve);
			});
			const { port: receiverPort } = receiver.address() as AddressInfo;
			const provider = new AirhornWebhookProvider({
				allowPrivateNetwork: true,
				timeout: 100,
			});

			const result = await provider.send(
				createMessage(`http://127.0.0.1:${receiverPort}/webhook`),
			);
			receiver.close();

			expect(result.success).toBe(false);
			expect(result.errors[0].message).toBe(
				"Webhook request failed: The connection closed with no response",
			);
		});

		// The receiver accepted the webhook. A failure can cause a second delivery.
		test("should stop the read of a body that does not end", async () => {
			respond = (response) => {
				response.writeHead(200);
				response.write("{");
			};
			const provider = new AirhornWebhookProvider({
				allowPrivateNetwork: true,
				timeout: 200,
			});

			const result = await provider.send(createMessage());

			expect(result.success).toBe(true);
			expect(result.response.data).toEqual({});
		});

		test("should read a body only to the byte limit", async () => {
			const body = JSON.stringify({ id: "123" });
			respond = (response) => {
				response.end(body);
			};
			const sendWithLimit = (maxResponseBytes: number) =>
				new AirhornWebhookProvider({
					allowPrivateNetwork: true,
					maxResponseBytes,
				}).send(createMessage());

			const atLimit = await sendWithLimit(body.length);
			expect(atLimit.response.data).toEqual({ id: "123" });

			const overLimit = await sendWithLimit(body.length - 1);
			expect(overLimit.success).toBe(true);
			expect(overLimit.response.data).toEqual({});
		});
	});

	describe("private network", () => {
		test.each([
			"127.0.0.1",
			"localhost",
			"2130706433",
			"0.0.0.0",
			"[::ffff:127.0.0.1]",
		])("should not connect to %s by default", async (host) => {
			const provider = new AirhornWebhookProvider();

			const result = await provider.send(
				createMessage(`http://${host}:${port}/webhook`),
			);

			expect(result.success).toBe(false);
			expect(result.errors[0].message).toContain("is not a public address");
			expect(requests).toHaveLength(0);
		});

		test("should not use a connection that permits a private address", async () => {
			const url = `http://localhost:${port}/webhook`;
			const permitted = await new AirhornWebhookProvider({
				allowPrivateNetwork: true,
			}).send(createMessage(url));
			expect(permitted.success).toBe(true);

			const result = await new AirhornWebhookProvider().send(
				createMessage(url),
			);

			expect(result.success).toBe(false);
			expect(result.errors[0].message).toContain("is not a public address");
			expect(requests).toHaveLength(1);
		});

		test("should reject a protocol that is not HTTP", async () => {
			const provider = new AirhornWebhookProvider();

			const result = await provider.send(createMessage("file:///etc/passwd"));

			expect(result.success).toBe(false);
			expect(result.errors[0].message).toContain(
				"The protocol file: is not http: or https:",
			);
		});
	});

	describe("Airhorn", () => {
		const template: AirhornTemplate = { content: "Hello" };

		test("should protect the default provider and apply the webhook options", async () => {
			const blocked = await new Airhorn().sendWebhook(webhookUrl, template, {});
			expect(blocked.success).toBe(false);
			expect(requests).toHaveLength(0);

			const permitted = await new Airhorn({
				webhook: { allowPrivateNetwork: true },
			}).sendWebhook(webhookUrl, template, {});
			expect(permitted.success).toBe(true);
			expect(requests).toHaveLength(1);
		});

		test("should send a template from a file", async () => {
			const airhorn = new Airhorn({ webhook: { allowPrivateNetwork: true } });
			const fileTemplate = await airhorn.loadTemplate(
				"./test/fixtures/webhook-simple.md",
			);
			expect(fileTemplate.requiredFields).toEqual([
				"name",
				"age",
				"vegetables",
			]);

			const result = await airhorn.sendWebhook(webhookUrl, fileTemplate, {
				name: "John Doe",
				age: 30,
				vegetables: ["carrots", "broccoli", "spinach"],
			});

			expect(result.success).toBe(true);
			expect(result.message?.subject).toBe("User Profile Update");
			expect(requests[0].body.from).toBe("webhook@notifications.com");
			const content = JSON.parse(requests[0].body.content);
			expect(content.event).toBe("user.profile.updated");
			expect(content.user.name).toBe("John Doe");
			expect(content.user.age).toBe(30);
			expect(content.user.preferences.favoriteVegetables).toEqual([
				"carrots",
				"broccoli",
				"spinach",
			]);
		});
	});
});
