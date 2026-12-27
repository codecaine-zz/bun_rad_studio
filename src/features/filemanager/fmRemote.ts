/**
 * Remote SFTP & WebDAV Profiles, Directory Browser & File Transfer.
 *
 * - Stores profiles in `ctx.dataDir/remote_profiles.json` written atomically with owner-only `0o600` permissions.
 * - Never logs or returns plaintext passwords (`remote/profiles-list` returns `hasPassword: boolean` only).
 * - WebDAV uses `fetch` with `PROPFIND` / `GET` / `PUT`, XML parsing without `eval`, and strict timeouts & size caps.
 * - SFTP uses `Bun.spawn` argv arrays with `sftp -b -` batch mode (zero shell interpolation) and validates host,
 *   username, port, and remote paths against option injection or control characters.
 */
import { randomBytes } from "crypto";
import * as fs from "fs";
import { promises as fsp } from "fs";
import { tmpdir } from "os";
import * as nodePath from "path";
import {
  absolutePath,
  assertCreatable,
  assertFolder,
  pathApi,
  type FmContext,
} from "./fmCore";
import { FmError, uniqueName, validateName } from "./fmPaths";

/** Maximum file size transferred over WebDAV/SFTP per request (100 MiB). */
export const MAX_REMOTE_TRANSFER_BYTES = 100 * 1024 * 1024;
/** Default network timeout for remote listing and transfers (ms). */
export const REMOTE_LIST_TIMEOUT_MS = 15_000;
export const REMOTE_TRANSFER_TIMEOUT_MS = 60_000;
const MAX_PROFILES = 64;

/** Remote connection protocol. */
export type RemoteProtocol = "sftp" | "webdav";
/** Remote authentication mode. */
export type RemoteAuthMode = "key" | "agent" | "password" | "none";

interface StoredRemoteProfile {
  id: string;
  name: string;
  protocol: RemoteProtocol;
  host: string;
  port: number;
  username: string;
  basePath: string;
  authMode: RemoteAuthMode;
  keyPath?: string;
  password?: string;
  updatedAt: string;
}

/** Public (redacted) remote profile shape returned over RPC — never includes plaintext password. */
export interface PublicRemoteProfile {
  id: string;
  name: string;
  protocol: RemoteProtocol;
  host: string;
  port: number;
  username: string;
  basePath: string;
  authMode: RemoteAuthMode;
  keyPath?: string;
  hasPassword: boolean;
  updatedAt: string;
}

/** Single entry returned by `listRemoteEntries`. */
export interface RemoteEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  mtimeMs: number;
}

/** Result returned by `listRemoteEntries`. */
export interface RemoteListResult {
  profileId: string;
  protocol: RemoteProtocol;
  path: string;
  parent: string | null;
  entries: RemoteEntry[];
}

/** Path to the owner-only JSON file holding saved remote profiles. */
export const remoteProfilesFile = (ctx: FmContext) =>
  nodePath.join(ctx.dataDir, "remote_profiles.json");

function redact(p: StoredRemoteProfile): PublicRemoteProfile {
  const { password, ...rest } = p;
  return {
    ...rest,
    hasPassword: Boolean(password && password.length > 0),
  };
}

function cleanRemotePath(raw: unknown, fallback = "/"): string {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return fallback;
  if (/[\0\r\n]/.test(text)) {
    throw new FmError(
      "BAD_PATH",
      "Remote path contains invalid control characters.",
    );
  }
  const normalized = nodePath.posix.normalize(
    text.startsWith("/") ? text : `/${text}`,
  );
  return normalized.startsWith("/") ? normalized : `/${normalized}`;
}

function validateHost(protocol: RemoteProtocol, raw: unknown): string {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new FmError("BAD_REQUEST", "Enter a host name or URL.");
  }
  const host = raw.trim();
  if (/[\0\r\n\s]/.test(host) || host.startsWith("-")) {
    throw new FmError("BAD_REQUEST", "Host name contains invalid characters.");
  }
  if (protocol === "webdav") {
    const withScheme = /^https?:\/\//i.test(host) ? host : `https://${host}`;
    let parsed: URL;
    try {
      parsed = new URL(withScheme);
    } catch {
      throw new FmError(
        "BAD_REQUEST",
        "Enter a valid WebDAV http:// or https:// URL.",
      );
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new FmError(
        "BAD_REQUEST",
        "WebDAV only supports http:// and https:// URLs.",
      );
    }
    // Strip embedded credentials from URLs.
    parsed.username = "";
    parsed.password = "";
    return parsed.toString().replace(/\/+$/, "");
  }
  if (!/^[A-Za-z0-9._:[\]-]+$/.test(host)) {
    throw new FmError(
      "BAD_REQUEST",
      "SFTP host name contains invalid characters.",
    );
  }
  return host;
}

function validateUsername(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const u = raw.trim();
  if (!u) return "";
  if (/[\0\r\n\s@]/.test(u) || u.startsWith("-")) {
    throw new FmError("BAD_REQUEST", "Username contains invalid characters.");
  }
  return u.slice(0, 128);
}

async function loadProfilesRaw(ctx: FmContext): Promise<StoredRemoteProfile[]> {
  let text: string;
  try {
    text = await fsp.readFile(remoteProfilesFile(ctx), "utf8");
  } catch (err: any) {
    if (err?.code === "ENOENT") return [];
    throw new FmError("READ_FAILED", "Couldn't read saved remote profiles.");
  }
  try {
    const data = JSON.parse(text);
    const list = Array.isArray(data?.profiles) ? data.profiles : [];
    return list.filter(
      (x: any): x is StoredRemoteProfile =>
        x &&
        typeof x.id === "string" &&
        typeof x.name === "string" &&
        (x.protocol === "sftp" || x.protocol === "webdav") &&
        typeof x.host === "string",
    );
  } catch {
    return [];
  }
}

async function saveProfilesRaw(
  ctx: FmContext,
  profiles: StoredRemoteProfile[],
): Promise<void> {
  await fsp.mkdir(ctx.dataDir, { recursive: true });
  const file = remoteProfilesFile(ctx);
  const tmp = `${file}.${randomBytes(4).toString("hex")}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify({ version: 1, profiles }, null, 2), {
    mode: 0o600,
  });
  await fsp.chmod(tmp, 0o600).catch(() => {});
  await fsp.rename(tmp, file);
}

/** Lists saved remote profiles with passwords redacted. */
export async function listRemoteProfiles(
  ctx: FmContext,
): Promise<{ profiles: PublicRemoteProfile[] }> {
  const list = await loadProfilesRaw(ctx);
  return { profiles: list.map(redact) };
}

/** Creates or updates a remote SFTP/WebDAV profile (atomic `0o600` JSON write). */
export async function saveRemoteProfile(
  ctx: FmContext,
  input: Record<string, any>,
): Promise<{ profile: PublicRemoteProfile }> {
  const protocol: RemoteProtocol =
    input.protocol === "webdav"
      ? "webdav"
      : input.protocol === "sftp"
        ? "sftp"
        : (() => {
            throw new FmError(
              "BAD_REQUEST",
              'Protocol must be "sftp" or "webdav".',
            );
          })();
  const name =
    typeof input.name === "string"
      ? input.name
          .replace(/[\0\r\n]/g, " ")
          .trim()
          .slice(0, 80)
      : "";
  if (!name)
    throw new FmError("BAD_NAME", "Give the remote connection a name.");

  const host = validateHost(protocol, input.host);
  const defaultPort =
    protocol === "sftp" ? 22 : host.startsWith("http://") ? 80 : 443;
  const rawPort = Number(input.port ?? defaultPort);
  const port =
    Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535
      ? rawPort
      : defaultPort;
  const username = validateUsername(input.username);
  const basePath = cleanRemotePath(input.basePath, "/");
  const authMode: RemoteAuthMode =
    input.authMode === "key" ||
    input.authMode === "agent" ||
    input.authMode === "password" ||
    input.authMode === "none"
      ? input.authMode
      : protocol === "sftp"
        ? "agent"
        : username
          ? "password"
          : "none";

  let keyPath: string | undefined;
  if (typeof input.keyPath === "string" && input.keyPath.trim()) {
    const kp = input.keyPath.trim();
    if (/[\0\r\n]/.test(kp) || kp.startsWith("-")) {
      throw new FmError("BAD_PATH", "SSH key path is invalid.");
    }
    keyPath = kp;
  }

  const list = await loadProfilesRaw(ctx);
  const existingIdx =
    typeof input.id === "string" && input.id.trim()
      ? list.findIndex((p) => p.id === input.id.trim())
      : -1;
  if (existingIdx < 0 && list.length >= MAX_PROFILES) {
    throw new FmError(
      "TOO_MANY",
      `You can save up to ${MAX_PROFILES} remote profiles.`,
    );
  }
  const previous = existingIdx >= 0 ? list[existingIdx] : undefined;
  const id =
    previous?.id ??
    (typeof input.id === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(input.id)
      ? input.id
      : randomBytes(6).toString("hex"));

  let password: string | undefined;
  if (typeof input.password === "string" && input.password.length > 0) {
    password = input.password;
  } else if (input.clearPassword === true) {
    password = undefined;
  } else if (input.keepPassword !== false && previous?.password) {
    password = previous.password;
  }

  const stored: StoredRemoteProfile = {
    id,
    name,
    protocol,
    host,
    port,
    username,
    basePath,
    authMode,
    ...(keyPath ? { keyPath } : {}),
    ...(password ? { password } : {}),
    updatedAt: new Date().toISOString(),
  };

  if (existingIdx >= 0) list[existingIdx] = stored;
  else list.push(stored);
  await saveProfilesRaw(ctx, list);
  return { profile: redact(stored) };
}

/** Deletes a saved remote profile by id. */
export async function deleteRemoteProfile(
  ctx: FmContext,
  idInput: unknown,
): Promise<{ deleted: string }> {
  const id = typeof idInput === "string" ? idInput.trim() : "";
  if (!id) throw new FmError("BAD_REQUEST", "Profile id is required.");
  const list = await loadProfilesRaw(ctx);
  if (!list.some((p) => p.id === id)) {
    throw new FmError("NOT_FOUND", "That remote profile doesn't exist.");
  }
  await saveProfilesRaw(
    ctx,
    list.filter((p) => p.id !== id),
  );
  return { deleted: id };
}

async function getProfileOrThrow(
  ctx: FmContext,
  profileId: unknown,
): Promise<StoredRemoteProfile> {
  const id = typeof profileId === "string" ? profileId.trim() : "";
  const list = await loadProfilesRaw(ctx);
  const found = list.find((p) => p.id === id);
  if (!found) {
    throw new FmError("NOT_FOUND", "Remote connection profile not found.");
  }
  return found;
}

function webdavUrl(profile: StoredRemoteProfile, remotePath: string): string {
  const base = new URL(profile.host);
  if (
    profile.port &&
    ((base.protocol === "https:" && profile.port !== 443) ||
      (base.protocol === "http:" && profile.port !== 80))
  ) {
    base.port = String(profile.port);
  }
  const joined = nodePath.posix.join(
    base.pathname === "/" ? "" : base.pathname,
    remotePath,
  );
  const encoded = joined
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  base.pathname = encoded.startsWith("/") ? encoded : `/${encoded}`;
  return base.toString();
}

function webdavAuthHeader(
  profile: StoredRemoteProfile,
): Record<string, string> {
  if (profile.username || profile.password) {
    const token = Buffer.from(
      `${profile.username ?? ""}:${profile.password ?? ""}`,
      "utf8",
    ).toString("base64");
    return { Authorization: `Basic ${token}` };
  }
  return {};
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function tagInner(block: string, localName: string): string | null {
  const re = new RegExp(
    `<(?:[A-Za-z0-9_-]+:)?${localName}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[A-Za-z0-9_-]+:)?${localName}>`,
    "i",
  );
  const m = re.exec(block);
  return m ? m[1]!.trim() : null;
}

/** Parses WebDAV `PROPFIND` XML response bodies into `RemoteEntry[]`. */
export function parseWebDavPropfind(
  xml: string,
  requestPath: string,
): RemoteEntry[] {
  const entries: RemoteEntry[] = [];
  const normReq = cleanRemotePath(requestPath, "/").replace(/\/+$/, "") || "/";
  const respRe =
    /<(?:[A-Za-z0-9_-]+:)?response(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?response>/gi;
  let match: RegExpExecArray | null;
  while ((match = respRe.exec(xml)) !== null) {
    const block = match[1]!;
    const rawHref = tagInner(block, "href");
    if (!rawHref) continue;
    let decodedPath = decodeXmlEntities(rawHref);
    if (/^https?:\/\//i.test(decodedPath)) {
      try {
        decodedPath = new URL(decodedPath).pathname;
      } catch {}
    }
    try {
      decodedPath = decodeURIComponent(decodedPath);
    } catch {}
    const normEntry =
      cleanRemotePath(decodedPath, "/").replace(/\/+$/, "") || "/";
    if (normEntry === normReq) continue;
    const isDir = /<(?:[A-Za-z0-9_-]+:)?collection(?:\s[^>]*)?\/?>/i.test(
      block,
    );
    const lenRaw = tagInner(block, "getcontentlength");
    const modRaw = tagInner(block, "getlastmodified");
    const size = lenRaw ? Number.parseInt(lenRaw, 10) || 0 : 0;
    const mtimeMs = modRaw ? Date.parse(decodeXmlEntities(modRaw)) || 0 : 0;
    const name = nodePath.posix.basename(normEntry);
    if (!name || name === "." || name === "..") continue;
    entries.push({
      name,
      path: normEntry,
      isDir,
      size: isDir ? 0 : size,
      mtimeMs,
    });
  }
  entries.sort((a, b) =>
    a.isDir !== b.isDir ? (a.isDir ? -1 : 1) : a.name.localeCompare(b.name),
  );
  return entries;
}

function sftpQuoteArg(p: string): string {
  // Double-quote for OpenSSH sftp batch parser, escaping backslashes and quotes.
  return `"${p.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function sftpBaseArgv(profile: StoredRemoteProfile): string[] {
  const sftpBin = Bun.which("sftp");
  if (!sftpBin) {
    throw new FmError(
      "TOOL_MISSING",
      "The `sftp` command isn't installed on this computer.",
    );
  }
  const args = [
    sftpBin,
    "-b",
    "-",
    "-P",
    String(profile.port || 22),
    "-o",
    "BatchMode=yes",
    "-o",
    "StrictHostKeyChecking=accept-new",
    "-o",
    "ConnectTimeout=10",
  ];
  if (profile.authMode === "key" && profile.keyPath) {
    args.push("-i", profile.keyPath);
  }
  const target = profile.username
    ? `${profile.username}@${profile.host}`
    : profile.host;
  args.push("--", target);
  return args;
}

/** Parses `sftp` `ls -la` output lines into `RemoteEntry[]`. */
export function parseSftpListing(
  stdout: string,
  baseDir: string,
): RemoteEntry[] {
  const dirNorm = cleanRemotePath(baseDir, "/");
  const entries: RemoteEntry[] = [];
  for (const rawLine of stdout.split("\n")) {
    const line = rawLine.replace(/\r$/, "").trim();
    if (!line || line.startsWith("sftp>") || line.startsWith("total "))
      continue;
    const m =
      /^([dlbcps-])([rwxsStT-]{9}[+@.]?)\s+\d+\s+\S+\s+\S+\s+(\d+)\s+[A-Z][a-z]{2}\s+\d{1,2}\s+(?:\d{2}:\d{2}|\d{4})\s+(.+)$/.exec(
        line,
      );
    if (!m) continue;
    const typeChar = m[1]!;
    const size = Number.parseInt(m[3]!, 10) || 0;
    const name = m[4]!.trim();
    if (!name || name === "." || name === "..") continue;
    const isDir = typeChar === "d";
    entries.push({
      name,
      path: nodePath.posix.join(dirNorm, name),
      isDir,
      size: isDir ? 0 : size,
      mtimeMs: 0,
    });
  }
  entries.sort((a, b) =>
    a.isDir !== b.isDir ? (a.isDir ? -1 : 1) : a.name.localeCompare(b.name),
  );
  return entries;
}

async function runSftpBatch(
  argv: string[],
  batchCommands: string,
  timeoutMs: number,
): Promise<{ code: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(argv, {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
  });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    try {
      proc.kill();
    } catch {}
  }, timeoutMs);
  proc.stdin.write(batchCommands);
  proc.stdin.end();
  const [code, stdout, stderr] = await Promise.all([
    proc.exited.catch(() => -1),
    new Response(proc.stdout).text().catch(() => ""),
    new Response(proc.stderr).text().catch(() => ""),
  ]);
  clearTimeout(timer);
  if (timedOut) {
    throw new FmError("TIMEOUT", "The SFTP operation timed out.");
  }
  return { code, stdout, stderr };
}

function parentRemoteOf(remotePath: string): string | null {
  const clean = cleanRemotePath(remotePath, "/");
  if (clean === "/") return null;
  const parent = nodePath.posix.dirname(clean);
  return parent || "/";
}

/** Lists entries in a remote SFTP or WebDAV directory. */
export async function listRemoteEntries(
  ctx: FmContext,
  opts: {
    profileId: unknown;
    remotePath?: unknown;
    fetchFn?: typeof fetch;
  },
): Promise<RemoteListResult> {
  const profile = await getProfileOrThrow(ctx, opts.profileId);
  const remotePath = cleanRemotePath(opts.remotePath, profile.basePath || "/");

  if (profile.protocol === "webdav") {
    const fn = opts.fetchFn ?? fetch;
    const url = webdavUrl(profile, remotePath);
    const res = await fn(url, {
      method: "PROPFIND",
      headers: {
        Depth: "1",
        "Content-Type": "application/xml; charset=utf-8",
        ...webdavAuthHeader(profile),
      },
      body: `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontentlength/><d:getlastmodified/></d:prop></d:propfind>`,
      signal: AbortSignal.timeout(REMOTE_LIST_TIMEOUT_MS),
    });
    if (!res.ok && res.status !== 207) {
      throw new FmError(
        "REMOTE_ERROR",
        `WebDAV listing failed (HTTP ${res.status} ${res.statusText}).`,
      );
    }
    const xml = await res.text();
    const reqPath = new URL(url).pathname;
    const entries = parseWebDavPropfind(xml, reqPath);
    return {
      profileId: profile.id,
      protocol: profile.protocol,
      path: remotePath,
      parent: parentRemoteOf(remotePath),
      entries,
    };
  }

  const argv = sftpBaseArgv(profile);
  const res = await runSftpBatch(
    argv,
    `ls -la ${sftpQuoteArg(remotePath)}\n`,
    REMOTE_LIST_TIMEOUT_MS,
  );
  if (res.code !== 0) {
    throw new FmError(
      "REMOTE_ERROR",
      res.stderr.trim() ||
        "SFTP listing failed. Check host, username, and SSH key/agent.",
    );
  }
  return {
    profileId: profile.id,
    protocol: profile.protocol,
    path: remotePath,
    parent: parentRemoteOf(remotePath),
    entries: parseSftpListing(res.stdout, remotePath),
  };
}

/** Downloads a remote file into `destDir` without overwriting existing local files (`uniqueName` + `O_EXCL`). */
export async function downloadRemoteFile(
  ctx: FmContext,
  opts: {
    profileId: unknown;
    remotePath: unknown;
    destDir: unknown;
    localName?: unknown;
    fetchFn?: typeof fetch;
  },
): Promise<{ localPath: string; name: string; bytes: number }> {
  const profile = await getProfileOrThrow(ctx, opts.profileId);
  const remotePath = cleanRemotePath(opts.remotePath);
  const destDir = absolutePath(ctx, opts.destDir);
  await assertFolder(destDir, "The destination folder");
  assertCreatable(ctx, destDir);

  const desiredName =
    typeof opts.localName === "string" && opts.localName.trim()
      ? opts.localName.trim()
      : nodePath.posix.basename(remotePath);
  const nameErr = validateName(desiredName, ctx.platform);
  if (nameErr) throw new FmError("BAD_NAME", nameErr);

  const p = pathApi(ctx);
  const existing = await fsp.readdir(destDir);
  const ci = ctx.platform !== "linux";
  const taken = new Set(existing.map((n) => (ci ? n.toLowerCase() : n)));
  const finalName = uniqueName(desiredName, (candidate) => {
    if (taken.has(ci ? candidate.toLowerCase() : candidate)) return true;
    try {
      fs.lstatSync(p.join(destDir, candidate));
      return true;
    } catch {
      return false;
    }
  });
  const localPath = p.join(destDir, finalName);

  if (profile.protocol === "webdav") {
    const fn = opts.fetchFn ?? fetch;
    const url = webdavUrl(profile, remotePath);
    const res = await fn(url, {
      method: "GET",
      headers: { ...webdavAuthHeader(profile) },
      signal: AbortSignal.timeout(REMOTE_TRANSFER_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new FmError(
        "REMOTE_ERROR",
        `WebDAV download failed (HTTP ${res.status} ${res.statusText}).`,
      );
    }
    const contentLen = Number(res.headers.get("content-length") || "0");
    if (contentLen > MAX_REMOTE_TRANSFER_BYTES) {
      throw new FmError(
        "TOO_BIG",
        "Remote file exceeds the 100 MB transfer limit.",
      );
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_REMOTE_TRANSFER_BYTES) {
      throw new FmError(
        "TOO_BIG",
        "Remote file exceeds the 100 MB transfer limit.",
      );
    }
    const fh = await fsp.open(
      localPath,
      fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL,
      0o644,
    );
    try {
      await fh.writeFile(buf);
    } finally {
      await fh.close();
    }
    return { localPath, name: finalName, bytes: buf.length };
  }

  const stageDir = await fsp.mkdtemp(nodePath.join(tmpdir(), "fm-sftp-dl-"));
  const stageFile = nodePath.join(stageDir, "download.bin");
  try {
    const argv = sftpBaseArgv(profile);
    const res = await runSftpBatch(
      argv,
      `get ${sftpQuoteArg(remotePath)} ${sftpQuoteArg(stageFile)}\n`,
      REMOTE_TRANSFER_TIMEOUT_MS,
    );
    if (res.code !== 0) {
      throw new FmError(
        "REMOTE_ERROR",
        res.stderr.trim() || "SFTP download failed.",
      );
    }
    const st = await fsp.stat(stageFile);
    if (st.size > MAX_REMOTE_TRANSFER_BYTES) {
      throw new FmError(
        "TOO_BIG",
        "Remote file exceeds the 100 MB transfer limit.",
      );
    }
    await fsp.copyFile(stageFile, localPath, fs.constants.COPYFILE_EXCL);
    return { localPath, name: finalName, bytes: st.size };
  } finally {
    await fsp.rm(stageDir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Uploads a validated local regular file to a remote SFTP or WebDAV directory. */
export async function uploadRemoteFile(
  ctx: FmContext,
  opts: {
    profileId: unknown;
    localPath: unknown;
    remoteDir: unknown;
    remoteName?: unknown;
    fetchFn?: typeof fetch;
  },
): Promise<{ remotePath: string; bytes: number }> {
  const profile = await getProfileOrThrow(ctx, opts.profileId);
  const localPath = absolutePath(ctx, opts.localPath);
  const st = await fsp.lstat(localPath).catch(() => null);
  if (!st || st.isSymbolicLink() || !st.isFile()) {
    throw new FmError("NOT_A_FILE", "Choose a regular local file to upload.");
  }
  if (st.size > MAX_REMOTE_TRANSFER_BYTES) {
    throw new FmError("TOO_BIG", "File exceeds the 100 MB upload limit.");
  }
  const remoteDir = cleanRemotePath(opts.remoteDir, profile.basePath || "/");
  const p = pathApi(ctx);
  const remoteName =
    typeof opts.remoteName === "string" && opts.remoteName.trim()
      ? opts.remoteName.trim()
      : p.basename(localPath);
  const nameErr = validateName(remoteName, "linux");
  if (nameErr) throw new FmError("BAD_NAME", nameErr);
  const remotePath = nodePath.posix.join(remoteDir, remoteName);

  if (profile.protocol === "webdav") {
    const fn = opts.fetchFn ?? fetch;
    const url = webdavUrl(profile, remotePath);
    const data = await fsp.readFile(localPath);
    const res = await fn(url, {
      method: "PUT",
      headers: {
        "Content-Type": "application/octet-stream",
        ...webdavAuthHeader(profile),
      },
      body: data,
      signal: AbortSignal.timeout(REMOTE_TRANSFER_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new FmError(
        "REMOTE_ERROR",
        `WebDAV upload failed (HTTP ${res.status} ${res.statusText}).`,
      );
    }
    return { remotePath, bytes: data.length };
  }

  const argv = sftpBaseArgv(profile);
  const res = await runSftpBatch(
    argv,
    `put ${sftpQuoteArg(localPath)} ${sftpQuoteArg(remotePath)}\n`,
    REMOTE_TRANSFER_TIMEOUT_MS,
  );
  if (res.code !== 0) {
    throw new FmError(
      "REMOTE_ERROR",
      res.stderr.trim() || "SFTP upload failed.",
    );
  }
  return { remotePath, bytes: st.size };
}
