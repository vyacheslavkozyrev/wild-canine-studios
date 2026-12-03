// Local rule: a client component in `web` (a file starting with "use client")
// never imports `@wcs/server`, by name, subpath or relative path (architecture.md §1).
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";

const serverPackage = "@wcs/server";
const serverFolder = resolve(import.meta.dirname, "../packages/server");

function isServerImport(value, filename) {
  if (value === serverPackage || value.startsWith(`${serverPackage}/`)) {
    return true;
  }
  if (!value.startsWith(".")) {
    return false;
  }
  const fromServer = relative(serverFolder, resolve(dirname(filename), value));
  return !(
    fromServer === ".." ||
    fromServer.startsWith(`..${sep}`) ||
    isAbsolute(fromServer)
  );
}

function sourceText(source) {
  if (source?.type === "Literal" && typeof source.value === "string") {
    return source.value;
  }
  if (source?.type === "TemplateLiteral" && source.expressions.length === 0) {
    return source.quasis[0].value.cooked;
  }
  return undefined;
}

function isClientFile(program) {
  for (const statement of program.body) {
    if (
      statement.type !== "ExpressionStatement" ||
      typeof statement.directive !== "string"
    ) {
      return false;
    }
    if (statement.directive === "use client") {
      return true;
    }
  }
  return false;
}

export default {
  meta: {
    type: "problem",
    docs: {
      description: `Forbid importing ${serverPackage} from a "use client" file.`,
    },
    schema: [],
    messages: {
      serverInClient: `A "use client" file must not import ${serverPackage}; server code never reaches the browser.`,
    },
  },
  create(context) {
    let client = false;

    function check(node, source) {
      const value = sourceText(source);
      if (
        client &&
        value !== undefined &&
        isServerImport(value, context.filename)
      ) {
        context.report({ node, messageId: "serverInClient" });
      }
    }

    return {
      Program(node) {
        client = isClientFile(node);
      },
      ImportDeclaration(node) {
        check(node, node.source);
      },
      ExportNamedDeclaration(node) {
        check(node, node.source);
      },
      ExportAllDeclaration(node) {
        check(node, node.source);
      },
      ImportExpression(node) {
        check(node, node.source);
      },
      TSExternalModuleReference(node) {
        check(node, node.expression);
      },
      CallExpression(node) {
        if (
          node.callee.type === "Identifier" &&
          node.callee.name === "require"
        ) {
          check(node, node.arguments[0]);
        }
      },
    };
  },
};
