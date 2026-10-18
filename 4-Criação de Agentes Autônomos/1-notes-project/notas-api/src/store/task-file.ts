import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, unlink } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { StorageBusyError, StorageFormatError, StorageReadError, StorageWriteError } from "../domain/errors.js";
import { validateTaskDocument, type TaskDocument } from "./task-file-schema.js";

export interface TaskFileHandle {
  writeFile(data: string): Promise<void>;
  sync(): Promise<void>;
  close(): Promise<void>;
}
export interface TaskFileIO {
  read(path: string): Promise<string>;
  openExclusive(path: string): Promise<TaskFileHandle>;
  mkdir(path: string): Promise<unknown>;
  rename(from: string, to: string): Promise<void>;
  unlink(path: string): Promise<void>;
}
export const taskFileIO: TaskFileIO = {
  read: path => readFile(path, "utf8"),
  openExclusive: path => open(path, "wx", 0o600),
  mkdir: path => mkdir(path, { recursive: true }),
  rename, unlink,
};
function hasCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

export class TaskFile {
  readonly path: string;
  constructor(path: string, private readonly io: TaskFileIO = taskFileIO) { this.path = resolve(path); }

  async read(): Promise<TaskDocument> {
    let raw: string;
    try { raw = await this.io.read(this.path); }
    catch (error) {
      if (hasCode(error, "ENOENT")) return { version: 1, tasks: [] };
      throw new StorageReadError();
    }
    let data: unknown;
    try { data = JSON.parse(raw); } catch { throw new StorageFormatError(); }
    return validateTaskDocument(data);
  }

  async mutate<T>(change: (document: TaskDocument) => { value: T; changed: boolean }): Promise<T> {
    return this.exclusive(async () => {
      const document = await this.read();
      const { value, changed } = change(document);
      if (changed) await this.replace(validateTaskDocument(document));
      return value;
    });
  }

  private async exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const lockPath = this.path + ".lock";
    const token = randomUUID() + "\n";
    let lock: TaskFileHandle;
    try { await this.io.mkdir(dirname(this.path)); }
    catch { throw new StorageWriteError(); }
    try { lock = await this.io.openExclusive(lockPath); }
    catch (error) {
      if (hasCode(error, "EEXIST")) throw new StorageBusyError();
      throw new StorageWriteError();
    }
    let failed = false;
    let initialized = false;
    try {
      try { await lock.writeFile(token); initialized = true; }
      catch { throw new StorageWriteError(); }
      return await operation();
    } catch (error) { failed = true; throw error; }
    finally {
      // Somente o proprietário remove seu lock; locks preexistentes nunca chegam aqui.
      try {
        await lock.close();
        if (!initialized || await this.io.read(lockPath) === token) await this.io.unlink(lockPath);
        else throw new StorageWriteError();
      } catch { if (!failed) throw new StorageWriteError(); }
    }
  }

  private async replace(document: TaskDocument): Promise<void> {
    const tempPath = `${this.path}.${randomUUID()}.tmp`;
    let handle: TaskFileHandle | undefined;
    let created = false;
    let replaced = false;
    try {
      handle = await this.io.openExclusive(tempPath);
      created = true;
      await handle.writeFile(JSON.stringify(document, null, 2) + "\n");
      await handle.sync();
      await handle.close();
      handle = undefined;
      await this.io.rename(tempPath, this.path);
      replaced = true;
    } catch { throw new StorageWriteError(); }
    finally {
      if (handle) await handle.close().catch(() => {});
      if (created && !replaced) await this.io.unlink(tempPath).catch(() => {});
    }
  }
}
