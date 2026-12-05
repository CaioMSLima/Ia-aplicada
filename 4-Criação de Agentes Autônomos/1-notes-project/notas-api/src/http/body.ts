import type { IncomingMessage } from "node:http";
import { HttpError } from "./errors.js";

export const MAX_BODY_BYTES = 16 * 1024;

export async function readJson(req: IncomingMessage, options: { allowRawCurlJson?: boolean } = {}): Promise<unknown> {
  const mediaType = req.headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
  // curl -d sem -H envia este media type mesmo quando o conteúdo é JSON bruto.
  // A exceção é opt-in apenas para /chat; não decodifica formulários.
  const rawCurlJson = options.allowRawCurlJson && (!mediaType || mediaType === "application/x-www-form-urlencoded");
  if (mediaType !== "application/json" && !rawCurlJson) {
    throw new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "Envie Content-Type: application/json.");
  }
  const body = await new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const cleanup = () => {
      req.off("data", onData);
      req.off("end", onEnd);
      req.off("error", onError);
      req.off("aborted", onAborted);
    };
    const onError = (error: Error) => { cleanup(); reject(error); };
    const onAborted = () => onError(new HttpError(400, "INVALID_BODY", "Requisição interrompida."));
    const onData = (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        cleanup();
        req.resume();
        reject(new HttpError(413, "BODY_TOO_LARGE", "Corpo excede 16 KiB.", { Connection: "close" }));
        return;
      }
      chunks.push(chunk);
    };
    const onEnd = () => { cleanup(); resolve(Buffer.concat(chunks).toString("utf8")); };
    req.on("data", onData);
    req.once("end", onEnd);
    req.once("error", onError);
    req.once("aborted", onAborted);
  });
  try { return JSON.parse(body) as unknown; }
  catch { throw new HttpError(400, "INVALID_JSON", "Corpo JSON inválido."); }
}
