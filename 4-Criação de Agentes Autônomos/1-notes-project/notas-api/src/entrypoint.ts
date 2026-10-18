import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function isEntrypoint(moduleUrl: string): boolean {
  return process.argv[1] !== undefined && pathToFileURL(resolve(process.argv[1])).href === moduleUrl;
}
