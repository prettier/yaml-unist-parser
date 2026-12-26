import * as YAML from "yaml";
import { attachComments } from "./attach.ts";
import { createRoot } from "./factories/root.ts";
import Context from "./transforms/context.ts";
import { transformDocuments } from "./transforms/documents.ts";
import type { ParseOptions, Root } from "./types.ts";
import { updatePositions } from "./utils/update-positions.ts";
import { YAMLSyntaxError } from "./yaml-syntax-error.ts";

export function parse(text: string, options?: ParseOptions): Root {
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
  const parsedDocuments: YAML.Document.Parsed[] = [];
  const cstTokens = [...parser.parse(text)];
  const throwOnParseErrors = options?.throwOnParseErrors ?? true;
  const errors: YAMLSyntaxError[] = [];

  for (const parsedDocument of composer.compose(cstTokens, true, text.length)) {
    for (const error of parsedDocument.errors) {
      const syntaxError = new YAMLSyntaxError(context, error);
      if (throwOnParseErrors) {
        throw syntaxError;
      }
      errors.push(syntaxError);
    }

    parsedDocuments.push(parsedDocument);
  }

  const position = context.transformRange([0, text.length]);
  const execute = throwOnParseErrors
    ? <T extends () => any>(function_: T) => function_()
    : <T extends () => any>(function_: T, onError?: T) => {
        try {
          return function_();
        } catch {
          return onError?.();
        }
      };

  const documents = execute(
    () => transformDocuments(parsedDocuments, cstTokens, context),
    () => [],
  );
  const comments = context.comments.sort(
    (commentA, commentB) =>
      commentA.position.start.offset - commentB.position.end.offset,
  );
  const root = createRoot(position, documents, comments, errors);
  execute(() => attachComments(root));
  execute(() => updatePositions(root));

  return root;
}
