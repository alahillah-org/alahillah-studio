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

const plugin = {
  meta: { name: "eslint-plugin-alahillah", version: "0.1.0" },
  rules: { "no-physical-direction-classes": noPhysicalDirectionClasses },
};

export default plugin;
