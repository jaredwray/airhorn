import { vi } from "vitest";

// Create mock functions
const mockTwilioCreate = vi.fn();
const mockSgSend = vi.fn();
const mockSgSetApiKey = vi.fn();

type SendGridTestClient = {
	apiKey?: string;
	setApiKey: (apiKey: string) => void;
	send: (message: unknown) => Promise<unknown>;
};

// Each send adds the API key of its client to this list.
export const sendGridSendKeys: Array<string | undefined> = [];

// Mock Twilio constructor
const TwilioMock = vi.fn(function Twilio() {
	return {
		messages: {
			create: mockTwilioCreate,
		},
	};
});

// Mock SendGrid. Node exposes a default client and MailService on that object.
function createSendGridClient(): SendGridTestClient {
	return {
		apiKey: undefined,
		setApiKey(apiKey: string) {
			this.apiKey = apiKey;
			mockSgSetApiKey(apiKey);
		},
		send(message: unknown) {
			sendGridSendKeys.push(this.apiKey);
			return mockSgSend(message);
		},
	};
}

const sgMail = createSendGridClient() as SendGridTestClient & {
	MailService: new () => SendGridTestClient;
};
sgMail.MailService = vi.fn(function MailService() {
	return createSendGridClient();
});

// Mock the modules. Node gives twilio (CommonJS) to ESM as a default export
// only, so the mock has no named Twilio export.
vi.mock("twilio", () => ({
	default: { Twilio: TwilioMock },
}));

// Node gives @sendgrid/mail (CommonJS) to ESM as a default export and a
// MailService export. The default export also has MailService.
vi.mock("@sendgrid/mail", () => ({
	default: sgMail,
	MailService: sgMail.MailService,
}));

// Export for tests to use
export { mockSgSend, mockSgSetApiKey, mockTwilioCreate, TwilioMock };
