import {
  type Comment,
  type Document,
  type Position,
  type Root,
} from "../types.ts";
import type { YAMLSyntaxError } from "../yaml-syntax-error.ts";

export function createRoot(
  position: Position,
  children: Document[],
  comments: Comment[],
  errors: YAMLSyntaxError[],
): Root {
  return {
    type: "root",
    position,
    children,
    comments,
    errors,
  };
}
