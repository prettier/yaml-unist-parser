import * as YAML from "yaml";
import { attachComments } from "./attach.ts";
import { createRoot } from "./factories/root.ts";
import Context from "./transforms/context.ts";
import { transformDocuments } from "./transforms/documents.ts";
import type { ParseOptions, ParseResult, Root } from "./types.ts";
import { updatePositions } from "./utils/update-positions.ts";
import { YAMLSyntaxError } from "./yaml-syntax-error.ts";

export function parse(text: string, options?: ParseOptions): Root {
  const composed = compose(text, options);
  const [error] = composed.errors;
  if (error) {
    throw error;
  }

  return transform(composed);
}

/**
 * Parses `text` without throwing on YAML errors.
 *
 * `errors` and `warnings` list every error and warning from every document,
 * document by document. `root` is the tree `yaml` recovered despite the errors, or
 * `undefined` when the input has errors and the tree cannot be built from it.
 */
export function parseWithErrors(
  text: string,
  options?: ParseOptions,
): ParseResult {
  const composed = compose(text, options);
  const { errors, warnings } = composed;

  let root: Root | undefined;
  try {
    root = transform(composed);
  } catch (error) {
    if (errors.length === 0) {
      throw error;
    }
  }

  return { root, errors, warnings };
}

interface Composed {
  text: string;
  context: Context;
  cstTokens: YAML.CST.Token[];
  documents: YAML.Document.Parsed[];
  errors: YAMLSyntaxError[];
  warnings: YAMLSyntaxError[];
}

function compose(text: string, options: ParseOptions | undefined): Composed {
  const lineCounter = new YAML.LineCounter();
  const context = new Context(text, lineCounter);
  const parser = new YAML.Parser(lineCounter.addNewLine);
  const composer = new YAML.Composer({
    keepSourceTokens: true,
    // Intentionally to not cast to boolean, so user can pass a function (undocumented)
    // https://eemeli.org/yaml/#options
    uniqueKeys: options?.uniqueKeys,
    lineCounter,
    merge: true,
  });
  const cstTokens = [...parser.parse(text)];
  const documents = [...composer.compose(cstTokens, true, text.length)];

  const toSyntaxError = (error: YAML.YAMLError) =>
    new YAMLSyntaxError(context, error);

  return {
    text,
    context,
    cstTokens,
    documents,
    errors: documents.flatMap(document => document.errors.map(toSyntaxError)),
    warnings: documents.flatMap(document =>
      document.warnings.map(toSyntaxError),
    ),
  };
}

function transform({
  text,
  context,
  cstTokens,
  documents: parsedDocuments,
}: Composed): Root {
  const documents = transformDocuments(parsedDocuments, cstTokens, context);
  const comments = context.comments.sort(
    (commentA, commentB) =>
      commentA.position.start.offset - commentB.position.end.offset,
  );

  const root = createRoot(
    context.transformRange([0, text.length]),
    documents,
    comments,
  );

  attachComments(root);
  updatePositions(root);

  return root;
}
