import { describe, expect, it } from "vitest";
import { isSaudiMobile, normaliseSaudiMobile } from "./index.ts";

const RLM = String.fromCharCode(0x200f);
const LRM = String.fromCharCode(0x200e);
const NBSP = String.fromCharCode(0x00a0);
const ALM = String.fromCharCode(0x061c);
const ZWSP = String.fromCharCode(0x200b);
const BOM = String.fromCharCode(0xfeff);
const RLO = String.fromCharCode(0x202e);
const PDF = String.fromCharCode(0x202c);
const LRE = String.fromCharCode(0x202a);

describe("normaliseSaudiMobile", () => {
  it.each([
    // AC 4
    ["0551234567", "+966551234567"],
    ["+966551234567", "+966551234567"],
    ["966551234567", "+966551234567"],
    // Other ways people write it
    ["551234567", "+966551234567"],
    ["00966551234567", "+966551234567"],
    ["+966 0551234567", "+966551234567"],
    ["+966 55 123 4567", "+966551234567"],
    ["055-123-4567", "+966551234567"],
    ["(055) 123.4567", "+966551234567"],
    [`  055${NBSP}123${NBSP}4567  `, "+966551234567"],
    [`${" ".repeat(40)}0551234567${" ".repeat(40)}`, "+966551234567"],
    [`${LRM}+966 55 123 4567${RLM}`, "+966551234567"],
    [`${ALM}+966 55 123 4567${ALM}`, "+966551234567"],
    [`${BOM}055${ZWSP}1234567`, "+966551234567"],
    // Arabic-Indic and Persian digits from Arabic keyboards
    ["٠٥٥١٢٣٤٥٦٧", "+966551234567"],
    ["+٩٦٦٥٥١٢٣٤٥٦٧", "+966551234567"],
    ["۰۵۵۱۲۳۴۵۶۷", "+966551234567"],
    // Every allocated prefix
    ["0501234567", "+966501234567"],
    ["0511234567", "+966511234567"],
    ["0531234567", "+966531234567"],
    ["0541234567", "+966541234567"],
    ["0561234567", "+966561234567"],
    ["0571234567", "+966571234567"],
    ["0579812345", "+966579812345"],
    ["0581234567", "+966581234567"],
    ["0591234567", "+966591234567"],
  ])("normalises %s to %s", (input, expected) => {
    expect(normaliseSaudiMobile(input)).toBe(expected);
    expect(isSaudiMobile(input)).toBe(true);
  });

  it.each([
    // Landlines (Jubail is 013), toll-free and unified numbers
    ["0133612345", "landline"],
    ["+966133612345", "landline"],
    ["0112345678", "landline"],
    ["8001234567", "toll-free"],
    ["920012345", "unified"],
    // Unallocated mobile ranges
    ["0521234567", "unallocated 52x"],
    ["0579912345", "unallocated 5799x"],
    // Foreign numbers
    ["+971501234567", "UAE mobile"],
    ["00971501234567", "UAE mobile"],
    ["+15551234567", "US number"],
    ["+9665512345", "too short"],
    ["05512345678", "too long"],
    ["+96655123456789", "too long"],
    // Not a number
    ["", "empty"],
    ["055123456a", "letter"],
    ["+966+551234567", "two plus signs"],
    ["055#1234567", "unknown symbol"],
    [`055 ${"1".repeat(40)}`, "very long input"],
    // Bidi overrides change what is displayed: RLO + 0551234567 shows as 7654321550
    [`${RLO}0551234567`, "right-to-left override"],
    [`055${RLO}1234567${PDF}`, "override inside the number"],
    [`${LRE}0551234567${PDF}`, "embedding"],
    // Other digit scripts fail closed
    ["０５５１２３４５６７", "fullwidth digits"],
  ])("refuses %s (%s)", (input) => {
    expect(normaliseSaudiMobile(input)).toBeNull();
    expect(isSaudiMobile(input)).toBe(false);
  });
});
