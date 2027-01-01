// The consumer check (scripts/consumer-check.ts) runs this file with plain
// Node.js. The file uses the published package and the real Twilio and
// SendGrid packages. It makes no network request.
import { AirhornTwilio } from "@airhornjs/twilio";

const provider = new AirhornTwilio({
	accountSid: `AC${"0".repeat(32)}`,
	authToken: "consumer-check-token",
	sendGridApiKey: "SG.consumer-check-key",
});

if (provider.name !== "twilio") {
	throw new Error(`The provider name is not correct: ${provider.name}`);
}

// A send result holds the provider. Thus a log of the result must not show a
// credential. This check reads each own property that a log can show.
const credentials = ["consumer-check-token", "SG.consumer-check-key"];
const examined = new Set<unknown>();
const showsCredential = (value: unknown): boolean => {
	if (typeof value === "string") {
		return credentials.some((credential) => value.includes(credential));
	}

	if (typeof value !== "object" || value === null || examined.has(value)) {
		return false;
	}

	examined.add(value);
	return Reflect.ownKeys(value).some((key) =>
		showsCredential(Object.getOwnPropertyDescriptor(value, key)?.value),
	);
};

if (showsCredential(provider)) {
	throw new Error("The provider shows a credential");
}
