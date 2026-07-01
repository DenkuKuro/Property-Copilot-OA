import { describe, expect, test } from "vitest";
import { filterProperties, parseFilter } from "../backend/src/filter";
import { SEED_PROPERTIES } from "../backend/src/seed-data";
import type { Property } from "../backend/src/types";

// Seed data lacks geo attributes; tests here do not need them.
const PROPERTIES = SEED_PROPERTIES as Property[];

describe("filterProperties", () => {
  test("rent range is inclusive on both ends", () => {
    const result = filterProperties(PROPERTIES, { minRent: 2000, maxRent: 3000 });
    expect(result.length).toBeGreaterThan(0);
    for (const p of result) {
      expect(p.rent).toBeGreaterThanOrEqual(2000);
      expect(p.rent).toBeLessThanOrEqual(3000);
    }
  });

  test("bedrooms filter is a minimum", () => {
    const result = filterProperties(PROPERTIES, { bedrooms: 3 });
    expect(result.every((p) => p.bedrooms >= 3)).toBe(true);
  });

  test("bathrooms filter is a minimum", () => {
    const result = filterProperties(PROPERTIES, { bathrooms: 2 });
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((p) => p.bathrooms >= 2)).toBe(true);
  });

  test("property type matches exactly", () => {
    const result = filterProperties(PROPERTIES, { propertyType: "condo" });
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((p) => p.propertyType === "condo")).toBe(true);
  });

  test("city matches exactly", () => {
    const result = filterProperties(PROPERTIES, { city: "Burnaby" });
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((p) => p.city === "Burnaby")).toBe(true);
  });

  test("filters compose: combining rent and bedrooms narrows the result", () => {
    const rentOnly = filterProperties(PROPERTIES, { maxRent: 3000 });
    const both = filterProperties(PROPERTIES, { maxRent: 3000, bedrooms: 2 });
    expect(both.length).toBeLessThanOrEqual(rentOnly.length);
    expect(both.every((p) => p.rent <= 3000 && p.bedrooms >= 2)).toBe(true);
  });

  test("filters compose across all dimensions", () => {
    const cityOnly = filterProperties(PROPERTIES, { city: "Vancouver" });
    const narrowed = filterProperties(PROPERTIES, {
      city: "Vancouver",
      bathrooms: 2,
      propertyType: "apartment",
    });
    expect(narrowed.length).toBeLessThanOrEqual(cityOnly.length);
    expect(
      narrowed.every(
        (p) => p.city === "Vancouver" && p.bathrooms >= 2 && p.propertyType === "apartment"
      )
    ).toBe(true);
  });

  test("no filters returns everything", () => {
    expect(filterProperties(PROPERTIES, {})).toHaveLength(PROPERTIES.length);
  });
});

describe("parseFilter", () => {
  test("parses valid query params", () => {
    expect(
      parseFilter({
        minRent: "1500",
        maxRent: "3000",
        bedrooms: "2",
        bathrooms: "2",
        propertyType: "house",
        city: "Richmond",
      })
    ).toEqual({
      minRent: 1500,
      maxRent: 3000,
      bedrooms: 2,
      bathrooms: 2,
      propertyType: "house",
      city: "Richmond",
    });
  });

  test("ignores invalid property type, city, and absent fields", () => {
    expect(parseFilter({ propertyType: "castle", city: "Toronto" })).toEqual({});
    expect(parseFilter({})).toEqual({});
  });
});
