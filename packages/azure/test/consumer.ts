// The consumer check (scripts/consumer-check.ts) runs this file with plain
// Node.js. The file uses the published package and the real Azure packages.
// It makes no network request.
import { AirhornAzure } from "@airhornjs/azure";

const provider = new AirhornAzure({
	connectionString:
		"endpoint=https://consumer-check.communication.azure.com/;accesskey=Y29uc3VtZXI=",
	notificationHubConnectionString:
		"Endpoint=sb://consumer-check.servicebus.windows.net/;SharedAccessKeyName=consumer;SharedAccessKey=Y29uc3VtZXI=",
	notificationHubName: "consumer-check",
});

if (provider.name !== "azure") {
	throw new Error(`The provider name is not correct: ${provider.name}`);
}

// A send result holds the provider. Thus a log of the result must not show a
// credential. This check reads each own property that a log can show.
const credentials = ["Y29uc3VtZXI="];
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
