import { constants } from "node:fs";
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { gzip } from "node:zlib";
import { promisify } from "node:util";

const gzipAsync = promisify(gzip);
const safeSegment = /^[0-9a-f-]{36}$/i;
const safeHash = /^[0-9a-f]{64}$/;

export interface StoredSnapshot {
  readonly key: string;
  readonly storedByteLength: number;
}

export interface RawSnapshotStorage {
  store(
    organizationId: string,
    workspaceId: string,
    contentHash: string,
    content: Buffer,
  ): Promise<StoredSnapshot>;
}

export class LocalGzipSnapshotStorage implements RawSnapshotStorage {
  public constructor(private readonly rootDirectory: string) {}

  public async store(
    organizationId: string,
    workspaceId: string,
    contentHash: string,
    content: Buffer,
  ): Promise<StoredSnapshot> {
    if (
      !safeSegment.test(organizationId) ||
      !safeSegment.test(workspaceId) ||
      !safeHash.test(contentHash)
    ) {
      throw new Error("Unsafe snapshot storage identifier.");
    }
    const key = path.posix.join(
      organizationId,
      workspaceId,
      contentHash.slice(0, 2),
      `${contentHash}.html.gz`,
    );
    const absolutePath = path.resolve(this.rootDirectory, key);
    const resolvedRoot = path.resolve(this.rootDirectory);
    if (!absolutePath.startsWith(`${resolvedRoot}${path.sep}`)) {
      throw new Error("Snapshot storage path escaped its configured root.");
    }
    const compressed = await gzipAsync(content, { level: 9 });
    await mkdir(path.dirname(absolutePath), { recursive: true });
    try {
      await writeFile(absolutePath, compressed, { flag: "wx", mode: 0o600 });
    } catch (error: unknown) {
      if (
        typeof error !== "object" ||
        error === null ||
        !("code" in error) ||
        error.code !== "EEXIST"
      ) {
        throw error;
      }
      await access(absolutePath, constants.R_OK);
    }
    return { key, storedByteLength: compressed.byteLength };
  }
}
