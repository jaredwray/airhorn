import dns from "node:dns";
import { afterEach, describe, expect, test, vi } from "vitest";
import { isPublicAddress, publicLookup } from "../src/network.js";

describe("isPublicAddress", () => {
	test.each([
		"8.8.8.8",
		"100.63.255.255",
		"100.128.0.1",
		"168.63.129.15",
		"168.63.129.17",
		"172.15.255.255",
		"172.32.0.1",
		"192.88.98.1",
		"192.88.100.1",
		"198.17.255.255",
		"198.20.0.1",
		"2001:200::1",
		"2001:4860:4860::8888",
		"2606:4700:4700::1111",
		"::ffff:8.8.8.8",
		"64:ff9b::8.8.8.8",
	])("should accept the public address %s", (address) => {
		expect(isPublicAddress(address)).toBe(true);
	});

	test.each([
		"0.0.0.0",
		"10.0.0.1",
		"100.64.0.1",
		"127.0.0.1",
		"168.63.129.16",
		"169.254.169.254",
		"172.16.0.1",
		"172.31.255.255",
		"192.0.0.1",
		"192.0.2.1",
		"192.88.99.1",
		"192.168.1.1",
		"198.18.0.1",
		"198.19.255.255",
		"198.51.100.1",
		"203.0.113.1",
		"224.0.0.1",
		"255.255.255.255",
		"::",
		"::1",
		"::ffff:169.254.169.254",
		"::ffff:a9fe:a9fe",
		"::ffff:168.63.129.16",
		"::ffff:0:127.0.0.1",
		"64:ff9b::10.0.0.1",
		"64:ff9b:1::1",
		"100::1",
		"2001::1",
		"2001:20::1",
		"2001:1ff:ffff::1",
		"2001:db8::1",
		"2002:7f00:1::",
		"3fff::1",
		"3fff:fff::1",
		"5f00::1",
		"fd00:ec2::254",
		"fe80::1",
		"fe80::1%eth0",
		"fec0::1",
		"ff02::1",
		"not-an-address",
	])("should reject the address %s", (address) => {
		expect(isPublicAddress(address)).toBe(false);
	});
});

describe("publicLookup", () => {
	const publicEntry = { address: "8.8.8.8", family: 4 };

	// biome-ignore lint/suspicious/noExplicitAny: the DNS answer has two shapes
	const lookup = (...answer: Array<any>) => {
		vi.spyOn(dns, "lookup").mockImplementation(((
			_hostname: string,
			_options: unknown,
			callback: (...values: Array<unknown>) => void,
		) => callback(...answer)) as never);
		const callback = vi.fn();
		publicLookup("hooks.example.com", {}, callback);
		return callback;
	};

	afterEach(() => {
		vi.restoreAllMocks();
	});

	test("should give the public addresses to the socket", () => {
		expect(lookup(null, "8.8.8.8", 4)).toHaveBeenCalledWith(null, "8.8.8.8", 4);
		expect(lookup(null, [publicEntry])).toHaveBeenCalledWith(
			null,
			[publicEntry],
			undefined,
		);
	});

	test("should give an error when one address is private", () => {
		const callback = lookup(null, [
			publicEntry,
			{ address: "169.254.169.254", family: 4 },
		]);

		expect(callback.mock.calls[0][0].message).toContain(
			"hooks.example.com is not a public address",
		);
	});

	test("should give the DNS error", () => {
		const error = new Error("ENOTFOUND");
		expect(lookup(error).mock.calls[0][0]).toBe(error);
	});
});
