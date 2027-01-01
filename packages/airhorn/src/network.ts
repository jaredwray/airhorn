import dns from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";

// The IPv4 ranges that are not on the public internet.
const privateIPv4Ranges: Array<[string, number]> = [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	// Azure gives its platform services to each virtual machine at this address.
	["168.63.129.16", 32],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.0.2.0", 24],
	["192.88.99.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["198.51.100.0", 24],
	["203.0.113.0", 24],
	["224.0.0.0", 4],
	["240.0.0.0", 4],
];

// The IPv6 ranges that are not on the public internet, and the translation, 6to4,
// and Teredo ranges, which can hide a private IPv4 address.
const privateIPv6Ranges: Array<[string, number]> = [
	["::", 96],
	["::ffff:0:0:0", 96],
	["64:ff9b:1::", 48],
	["100::", 64],
	["2001::", 23],
	["2001:db8::", 32],
	["2002::", 16],
	["3fff::", 20],
	["5f00::", 16],
	["fc00::", 7],
	["fe80::", 10],
	["fec0::", 10],
	["ff00::", 8],
];

const privateAddresses = new BlockList();
for (const [range, prefix] of privateIPv4Ranges) {
	privateAddresses.addSubnet(range, prefix, "ipv4");
	// IPv4-mapped and NAT64 addresses contain an IPv4 address in the last 32 bits.
	privateAddresses.addSubnet(`::ffff:${range}`, 96 + prefix, "ipv6");
	privateAddresses.addSubnet(`64:ff9b::${range}`, 96 + prefix, "ipv6");
}

for (const [range, prefix] of privateIPv6Ranges) {
	privateAddresses.addSubnet(range, prefix, "ipv6");
}

/**
 * Tell if an IP address is on the public internet.
 * @param {string} address - The IP address, with or without an IPv6 zone.
 * @returns {boolean} False for a private address and for text that is not an IP address.
 */
export function isPublicAddress(address: string): boolean {
	const [ip = ""] = address.split("%");
	const family = isIP(ip);
	if (family === 0) {
		return false;
	}

	return !privateAddresses.check(ip, family === 6 ? "ipv6" : "ipv4");
}

/**
 * Resolve a host name, and give an error if one of its addresses is not public.
 * The socket connects to the addresses that this function examined. Thus a second
 * DNS answer cannot replace them.
 */
export const publicLookup: LookupFunction = (hostname, options, callback) => {
	dns.lookup(hostname, options, (error, address, family) => {
		if (error) {
			callback(error, address, family);
			return;
		}

		const addresses = Array.isArray(address)
			? address.map((entry) => entry.address)
			: [address];
		if (!addresses.every(isPublicAddress)) {
			callback(privateAddressError(hostname), address, family);
			return;
		}

		callback(null, address, family);
	});
};

/**
 * Make the error for a host that is not on the public internet.
 * @param {string} hostname - The host name or the IP address.
 * @returns {Error} The error.
 */
export function privateAddressError(hostname: string): Error {
	return new Error(
		`${hostname} is not a public address. Set webhook.allowPrivateNetwork to true to permit it`,
	);
}
