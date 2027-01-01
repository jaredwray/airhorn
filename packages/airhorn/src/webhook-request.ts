import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import {
	isPublicAddress,
	privateAddressError,
	publicLookup,
} from "./network.js";

export type WebhookRequest = {
	headers: Record<string, string>;
	body: string;
	allowPrivateNetwork: boolean;
	timeout: number;
	maxResponseBytes: number;
};

export type WebhookResponse = {
	status: number;
	statusText: string;
	// biome-ignore lint/suspicious/noExplicitAny: the receiver selects the shape
	data: any;
	headers: Record<string, string>;
};

// Node.js uses these settings for its global agent.
const agentOptions = { keepAlive: true, timeout: 5000 };

// Each socket of these agents connects to an address that publicLookup examined.
const publicAgents = {
	"http:": new http.Agent({ ...agentOptions, lookup: publicLookup }),
	"https:": new https.Agent({ ...agentOptions, lookup: publicLookup }),
};

// A request with allowPrivateNetwork uses these agents. Thus a guarded request
// cannot get a socket that publicLookup did not examine.
const privateAgents = {
	"http:": new http.Agent(agentOptions),
	"https:": new https.Agent(agentOptions),
};

/**
 * Send a POST request to a webhook. This function does not follow a redirect.
 * @param {string} to - The webhook URL.
 * @param {WebhookRequest} request - The request and its limits.
 * @returns {Promise<WebhookResponse>} The response.
 */
export async function postWebhook(
	to: string,
	request: WebhookRequest,
): Promise<WebhookResponse> {
	const url = new URL(to);
	const { protocol } = url;
	if (protocol !== "http:" && protocol !== "https:") {
		throw new Error(`The protocol ${protocol} is not http: or https:`);
	}

	// Node.js does not call the lookup function for an IP address.
	const hostname = url.hostname.replace(/^\[|\]$/g, "");
	if (
		!request.allowPrivateNetwork &&
		isIP(hostname) !== 0 &&
		!isPublicAddress(hostname)
	) {
		throw privateAddressError(hostname);
	}

	const signal = AbortSignal.timeout(request.timeout);
	const response = await new Promise<IncomingMessage>((resolve, reject) => {
		const client = protocol === "https:" ? https : http;
		const agents = request.allowPrivateNetwork ? privateAgents : publicAgents;
		client
			.request(url, {
				method: "POST",
				headers: request.headers,
				agent: agents[protocol],
				signal,
			})
			.on("response", resolve)
			.on("error", (error) => {
				reject(
					signal.aborted
						? new Error(`No response in ${request.timeout} ms`)
						: error,
				);
			})
			// A 101 response closes the request with no response event and no error event.
			.on("close", () => {
				reject(new Error("The connection closed with no response"));
			})
			.end(request.body);
	});

	return {
		status: response.statusCode as number,
		statusText: response.statusMessage as string,
		data: await readJson(response, request.maxResponseBytes),
		headers: Object.fromEntries(
			Object.entries(response.headers).map(([name, value]) => [
				name,
				String(value),
			]),
		),
	};
}

/**
 * Read a JSON body. The status already tells if the receiver accepted the webhook.
 * Thus a body that is too large, too slow, or not JSON gives an empty object and not
 * an error, because an error can cause a second delivery.
 */
async function readJson(response: IncomingMessage, maxBytes: number) {
	const chunks: Array<Buffer> = [];
	let size = 0;
	try {
		for await (const chunk of response) {
			size += chunk.length;
			if (size > maxBytes) {
				return {};
			}

			chunks.push(chunk);
		}

		return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)));
	} catch {
		return {};
	}
}
