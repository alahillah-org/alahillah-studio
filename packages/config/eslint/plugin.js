// Local ESLint plugin for Al Ahillah Studio.
//
// Rule: no-physical-direction-classes
// Tailwind classes that hard-code left/right (ml-4, pr-2, text-left, left-0,
// rounded-l, border-r ...) break Arabic (RTL) layouts. Use logical classes
// instead (ms-4, pe-2, text-start, inset-s-0, rounded-s, border-e ...).
// Classes behind an explicit `rtl:` or `ltr:` variant are allowed, because they
// are deliberate direction-specific overrides.
// `start-*`/`end-*` are logical but deprecated since Tailwind 4.2 in favour of
// `inset-s-*`/`inset-e-*` (.claude/rules/ui-rtl.md); `shadcn add` still emits them.

const CLASS_HELPERS = new Set(["cn", "clsx", "cva", "twMerge", "tv", "classNames"]);

/** Each entry: [pattern for the utility part, suggestion builder]. */
const PHYSICAL_UTILITIES = [
  [/^(-?)m([lr])-(.+)$/, (m) => `${m[1]}m${m[2] === "l" ? "s" : "e"}-${m[3]}`],
  [/^p([lr])-(.+)$/, (m) => `p${m[1] === "l" ? "s" : "e"}-${m[2]}`],
  [/^(-?)(left|right)-(.+)$/, (m) => `${m[1]}inset-${m[2] === "left" ? "s" : "e"}-${m[3]}`],
  [/^(-?)(start|end)-(.+)$/, (m) => `${m[1]}inset-${m[2] === "start" ? "s" : "e"}-${m[3]}`],
  [/^text-(left|right)$/, (m) => `text-${m[1] === "left" ? "start" : "end"}`],
  [/^float-(left|right)$/, (m) => `float-${m[1] === "left" ? "start" : "end"}`],
  [/^clear-(left|right)$/, (m) => `clear-${m[1] === "left" ? "start" : "end"}`],
  [/^rounded-([lr])(-.+)?$/, (m) => `rounded-${m[1] === "l" ? "s" : "e"}${m[2] ?? ""}`],
  [
    /^rounded-(tl|tr|bl|br)(-.+)?$/,
    (m) => `rounded-${{ tl: "ss", tr: "se", bl: "es", br: "ee" }[m[1]]}${m[2] ?? ""}`,
  ],
  [/^border-([lr])(-.+)?$/, (m) => `border-${m[1] === "l" ? "s" : "e"}${m[2] ?? ""}`],
  [/^scroll-([mp])([lr])-(.+)$/, (m) => `scroll-${m[1]}${m[2] === "l" ? "s" : "e"}-${m[3]}`],
];

/** Split "md:hover:ml-4" into variants ["md","hover"] and utility "ml-4", ignoring ":" inside [...] */
export function splitVariants(token) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const ch of token) {
    if (ch === "[") depth += 1;
    if (ch === "]") depth = Math.max(0, depth - 1);
    if (ch === ":" && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  parts.push(current);
  const utility = (parts.pop() ?? "").replace(/^!/, "").replace(/!$/, "");
  return { variants: parts, utility };
}

/** Returns a suggestion string if the class token is a physical-direction utility, else null. */
export function findPhysicalClass(token) {
  const { variants, utility } = splitVariants(token);
  if (variants.some((v) => v === "rtl" || v === "ltr")) return null;
  for (const [pattern, suggest] of PHYSICAL_UTILITIES) {
    const match = utility.match(pattern);
    if (match) {
      const prefix = variants.length > 0 ? `${variants.join(":")}:` : "";
      return `${prefix}${suggest(match)}`;
    }
  }
  return null;
}

function collectStrings(node, out) {
  if (!node) return;
  switch (node.type) {
    case "Literal":
      if (typeof node.value === "string") out.push({ node, value: node.value });
      return;
    case "TemplateLiteral":
      for (const quasi of node.quasis) out.push({ node: quasi, value: quasi.value.cooked ?? "" });
      for (const expr of node.expressions) collectStrings(expr, out);
      return;
    case "JSXExpressionContainer":
      collectStrings(node.expression, out);
      return;
    case "ArrayExpression":
      for (const el of node.elements) collectStrings(el, out);
      return;
    case "ObjectExpression":
      for (const prop of node.properties) {
        if (prop.type !== "Property") continue;
        collectStrings(prop.key, out);
        collectStrings(prop.value, out);
      }
      return;
    case "ConditionalExpression":
      collectStrings(node.consequent, out);
      collectStrings(node.alternate, out);
      return;
    case "LogicalExpression":
      collectStrings(node.left, out);
      collectStrings(node.right, out);
      return;
    case "CallExpression":
      for (const arg of node.arguments) collectStrings(arg, out);
      return;
    default:
      return;
  }
}

const noPhysicalDirectionClasses = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow Tailwind classes that hard-code left/right (or deprecated start-/end-); use logical classes for RTL.",
    },
    messages: {
      physical:
        'Class "{{cls}}" hard-codes a direction (breaks Arabic RTL layouts) or is a deprecated inset alias. Use "{{suggestion}}" instead.',
    },
    schema: [],
  },
  create(context) {
    function check(node) {
      const strings = [];
      collectStrings(node, strings);
      for (const { node: strNode, value } of strings) {
        for (const token of value.split(/\s+/).filter(Boolean)) {
          const suggestion = findPhysicalClass(token);
          if (suggestion) {
            context.report({
              node: strNode,
              messageId: "physical",
              data: { cls: token, suggestion },
            });
          }
        }
      }
    }
    return {
      JSXAttribute(node) {
        const name = node.name && node.name.name;
        if (name === "className" || name === "class") check(node.value);
      },
      CallExpression(node) {
        if (node.callee.type === "Identifier" && CLASS_HELPERS.has(node.callee.name)) {
          check(node);
        }
      },
    };
  },
};

// Rule: pinned-intl-locale
// Plan §22 and ADR-0025: format only through @alahillah/i18n's pinned tags.
// 1. `ar-SA…` / `en-SA…` tags are refused, except the exact tags in `allowedTags`, which
//    eslint.config.js grants only to packages/i18n and the marketplace workspaces. Bare `ar-SA` gives
//    Arabic-Indic digits everywhere and Hijri dates in Safari; `en-SA` isn't a CLDR locale and
//    falls back to US month-first dates.
// 2. The "market-sa" profile name is refused outside those same places: studio code must not
//    format with Saudi conventions (ADR-0021).
// 3. An Arabic tag without `nu-latn` passed straight to Intl or toLocale*String() (e.g. "ar") is
//    refused: it can switch to Arabic-Indic digits.
// Literals only: tags built at runtime, `globalThis.Intl.X(...)` and `Intl["X"](...)` aren't seen.
// The rule is a guardrail; formatting through @alahillah/i18n is the actual requirement.

const SAUDI_TAG = /^(?:ar|en)-SA(?:-[a-z0-9]+)*$/i;
const MARKET_PROFILE = "market-sa";
const ARABIC_TAG = /^ar(?:-[a-z0-9]+)*$/i;
const LATIN_DIGITS = /-u(?:-[a-z0-9]+)*-nu-latn(?:-|$)/i;
const INTL_CONSTRUCTORS = new Set([
  "Collator",
  "DateTimeFormat",
  "DisplayNames",
  "DurationFormat",
  "ListFormat",
  "Locale",
  "NumberFormat",
  "PluralRules",
  "RelativeTimeFormat",
  "Segmenter",
]);
const TO_LOCALE_METHODS = new Set(["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]);

/** True for `Intl.X(...)`, `new Intl.X(...)` and `Intl.X.supportedLocalesOf(...)`. */
function isIntlCall(callee) {
  if (callee.type !== "MemberExpression") return false;
  const isIntlMember = (node) =>
    node.type === "MemberExpression" &&
    node.object.type === "Identifier" &&
    node.object.name === "Intl" &&
    !node.computed &&
    INTL_CONSTRUCTORS.has(node.property.name);
  if (isIntlMember(callee)) return true;
  return (
    !callee.computed && callee.property.name === "supportedLocalesOf" && isIntlMember(callee.object)
  );
}

function isToLocaleCall(callee) {
  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    TO_LOCALE_METHODS.has(callee.property.name)
  );
}

/** The string literals of a locales argument: "ar" or ["ar", "en"]. */
function localeLiterals(node) {
  if (!node) return [];
  if (node.type === "Literal" && typeof node.value === "string") return [node];
  if (node.type === "ArrayExpression") return node.elements.flatMap((el) => localeLiterals(el));
  return [];
}

const pinnedIntlLocale = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Format with @alahillah/i18n's pinned locale tags: no ar-SA/en-SA outside the market-sa profile, no Arabic tag without nu-latn in Intl calls.",
    },
    messages: {
      saudiTag:
        '"{{tag}}" is not allowed here. Format through @alahillah/i18n\'s `intlLocale()` and formatters: bare ar-SA gives Arabic-Indic digits and Hijri dates, and en-SA falls back to US dates. Marketplace code gets the full tag from the market-sa profile (ADR-0025).',
      marketProfile:
        'The "market-sa" locale profile is for marketplace workspaces only (ADR-0021, ADR-0025). Studio, site and portal code formats with the default studio-ae profile.',
      unpinnedArabic:
        '"{{tag}}" can format with Arabic-Indic digits. Use @alahillah/i18n\'s `intlLocale()` or formatters, which pin `-u-nu-latn` (plan §22).',
    },
    schema: [
      {
        type: "object",
        // Exact tags (and the "market-sa" profile name) allowed in these files.
        properties: { allowedTags: { type: "array", items: { type: "string" } } },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const allowed = new Set(context.options[0]?.allowedTags ?? []);

    function checkSaudiTag(node, value) {
      const tag = value.trim();
      if (SAUDI_TAG.test(tag) && !allowed.has(tag)) {
        context.report({ node, messageId: "saudiTag", data: { tag } });
      }
      if (tag === MARKET_PROFILE && !allowed.has(tag)) {
        context.report({ node, messageId: "marketProfile" });
      }
    }

    function checkLocalesArgument(argument) {
      for (const literal of localeLiterals(argument)) {
        const tag = literal.value.trim();
        if (ARABIC_TAG.test(tag) && !LATIN_DIGITS.test(tag) && !SAUDI_TAG.test(tag)) {
          context.report({ node: literal, messageId: "unpinnedArabic", data: { tag } });
        }
      }
    }

    function checkCall(node) {
      if (isIntlCall(node.callee) || isToLocaleCall(node.callee)) {
        checkLocalesArgument(node.arguments[0]);
      }
    }

    return {
      Literal(node) {
        if (typeof node.value === "string") checkSaudiTag(node, node.value);
      },
      TemplateElement(node) {
        checkSaudiTag(node, node.value.cooked ?? "");
      },
      CallExpression: checkCall,
      NewExpression: checkCall,
    };
  },
};

const plugin = {
  meta: { name: "eslint-plugin-alahillah", version: "0.2.0" },
  rules: {
    "no-physical-direction-classes": noPhysicalDirectionClasses,
    "pinned-intl-locale": pinnedIntlLocale,
  },
};

export default plugin;
