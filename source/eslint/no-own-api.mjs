// Local rule: the code of `web` never calls `fetch` on the site's own `/api`
// routes; pages and components call the read functions of `server` directly
// (F-07 AC-018, architecture.md decision 30).

const ownApi = /^\/api(?:[/?#]|$)/;

function addressStart(node) {
  if (node?.type === "Literal" && typeof node.value === "string") {
    return node.value;
  }
  if (node?.type === "TemplateLiteral") {
    return node.quasis[0].value.cooked;
  }
  if (
    node?.type === "NewExpression" &&
    ["URL", "Request"].includes(node.callee.name)
  ) {
    return addressStart(node.arguments[0]);
  }
  return undefined;
}

function isFetch(callee) {
  if (callee.type === "Identifier") {
    return callee.name === "fetch";
  }
  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.property.name === "fetch" &&
    callee.object.type === "Identifier" &&
    ["globalThis", "window", "self"].includes(callee.object.name)
  );
}

export default {
  meta: {
    type: "problem",
    docs: {
      description: "Forbid calling fetch on the site's own /api routes.",
    },
    schema: [],
    messages: {
      ownApi:
        "Do not fetch the site's own /api; call the read functions of @wcs/server (architecture.md decision 30).",
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        const start = addressStart(node.arguments[0]);
        if (isFetch(node.callee) && start !== undefined && ownApi.test(start)) {
          context.report({ node, messageId: "ownApi" });
        }
      },
    };
  },
};
