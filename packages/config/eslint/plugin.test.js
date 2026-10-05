import { RuleTester } from "eslint";
import { afterAll, describe, expect, it } from "vitest";
import plugin, { findPhysicalClass } from "./plugin.js";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;
RuleTester.afterAll = afterAll;

const rule = plugin.rules["no-physical-direction-classes"];

describe("findPhysicalClass", () => {
  it.each([
    ["ml-4", "ms-4"],
    ["-mr-2", "-me-2"],
    ["pl-6", "ps-6"],
    ["md:pr-8", "md:pe-8"],
    ["left-0", "inset-s-0"],
    ["-right-1", "-inset-e-1"],
    ["text-left", "text-start"],
    ["float-right", "float-end"],
    ["rounded-l-lg", "rounded-s-lg"],
    ["rounded-tr-md", "rounded-se-md"],
    ["border-l-2", "border-s-2"],
    ["hover:border-r", "hover:border-e"],
    ["scroll-ml-4", "scroll-ms-4"],
    ["ml-[3px]", "ms-[3px]"],
    ["start-1/2", "inset-s-1/2"],
    ["-end-1", "-inset-e-1"],
    ["md:end-2", "md:inset-e-2"],
    ["data-[side=left]:left-0", "data-[side=left]:inset-s-0"],
  ])("flags %s and suggests %s", (input, expected) => {
    expect(findPhysicalClass(input)).toBe(expected);
  });

  it.each([
    "ms-4",
    "pe-2",
    "text-start",
    "inset-s-0",
    "rounded-s-lg",
    "border-e",
    "rtl:rotate-180",
    "rtl:ml-2",
    "ltr:text-left",
    "mx-auto",
    "px-4",
    "leading-6",
    "bg-[url(http://x.test/a:b)]",
    "items-start",
    "justify-end",
    "self-end",
    "col-start-2",
    "row-end-3",
    "snap-start",
    "inset-e-3",
  ])("allows %s", (input) => {
    expect(findPhysicalClass(input)).toBeNull();
  });
});

const ruleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

ruleTester.run("no-physical-direction-classes", rule, {
  valid: [
    { code: '<div className="ms-4 pe-2 text-start" />' },
    { code: '<div className="rtl:rotate-180" />' },
    { code: 'cn("px-4", isOpen && "ms-2")' },
    { code: 'other("ml-4")' },
  ],
  invalid: [
    { code: '<div className="ml-4 text-left" />', errors: 2 },
    { code: "<div className={`pl-2 ${x}`} />", errors: 1 },
    { code: 'cn("px-4", isOpen && "mr-2")', errors: 1 },
    { code: 'clsx({ "left-0": a })', errors: 1 },
  ],
});
