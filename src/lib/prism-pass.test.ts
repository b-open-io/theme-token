import { describe, expect, test } from "bun:test";
import {
	formatValidity,
	PRISM_PASS,
	passPeriod,
	periodCounts,
} from "./prism-pass";

const at = (iso: string) => new Date(iso);

describe("Prism Pass periods", () => {
	test("a year pass counts from the day it is bought to the end of the year", () => {
		expect(periodCounts("2027", at("2026-12-22T00:00:00.000Z"))).toBe(true);
		expect(periodCounts("2027", at("2027-01-01T00:00:00.000Z"))).toBe(true);
		expect(periodCounts("2027", at("2027-12-31T23:59:59.999Z"))).toBe(true);
		expect(periodCounts("2027", at("2028-01-01T00:00:00.000Z"))).toBe(false);
	});

	test("another year or a month pass works the same way", () => {
		expect(periodCounts("2028", at("2028-06-01T00:00:00Z"))).toBe(true);
		expect(periodCounts("2028-02", at("2028-01-20T00:00:00Z"))).toBe(true);
		expect(periodCounts("2028-02", at("2028-02-29T23:59:59Z"))).toBe(true);
		expect(periodCounts("2028-02", at("2028-03-01T00:00:00Z"))).toBe(false);
		expect(periodCounts("2027-12", at("2028-01-01T00:00:00Z"))).toBe(false);
	});

	test("anything else never counts", () => {
		const now = at("2027-05-05T00:00:00Z");
		for (const period of ["", "2", "202", "2027-", "2027-5", "2027-13", 2027]) {
			expect(periodCounts(period, now)).toBe(false);
		}
	});

	test("reads the Period trait, and none when there are two", () => {
		const period = { name: "Period", value: "2027" };
		expect(passPeriod([{ name: "Type", value: "Annual" }, period])).toBe(
			"2027",
		);
		expect(passPeriod([period, { name: "Period", value: "2028" }])).toBeNull();
		expect(passPeriod([])).toBeNull();
		expect(passPeriod({ Period: "2027" })).toBeNull();
	});

	test("the pass on sale says when it is valid", () => {
		expect(formatValidity(PRISM_PASS.validThrough)).toBe(
			"through December 31, 2027",
		);
	});
});
