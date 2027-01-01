// The consumer check (scripts/consumer-check.ts) runs this file with plain
// Node.js. The file uses the published package and the real AWS packages.
// It makes no network request.
import { AirhornAws } from "@airhornjs/aws";

const provider = new AirhornAws({
	region: "us-east-1",
	accessKeyId: "consumer-check-key",
	secretAccessKey: "consumer-check-secret",
});

if (provider.name !== "aws") {
	throw new Error(`The provider name is not correct: ${provider.name}`);
}

// A send result holds the provider. While a request is in progress, the SDK
// clients hold its access key ID and its session token. Thus a log of the result
// must not show the SDK clients.
const shown = Reflect.ownKeys(provider).join();
if (shown !== "name,capabilities") {
	throw new Error(`The provider shows its SDK clients: ${shown}`);
}
