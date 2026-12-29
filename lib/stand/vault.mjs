import {
  createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync,
  timingSafeEqual,
} from "node:crypto";
import {
  chmodSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync,
  realpathSync, unlinkSync, writeFileSync,
} from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";

export const sessionCodePattern = /^HP-[A-F0-9]{24}$/;
const format = "humanpass-stand-aes256gcm-v1";

export function prepareVault(directory, projectRoot) {
  if (!isAbsolute(directory)) throw new Error("Arşiv yolu mutlak olmalı.");
  const path = resolve(directory);
  const outsideProject = (candidate) => relative(realpathSync(projectRoot), candidate).startsWith("../");
  if (!outsideProject(path)) throw new Error("Arşiv için proje dışında bir klasör seçin.");
  mkdirSync(path, { recursive: true, mode: 0o700 });
  if (realpathSync(path) !== path || !outsideProject(realpathSync(path))) {
    throw new Error("Arşiv yolu sembolik bağlantı içermemeli.");
  }
  const stat = lstatSync(path);
  if (!stat.isDirectory() || (process.getuid && stat.uid !== process.getuid())) {
    throw new Error("Arşiv klasörü bu kullanıcı hesabına ait olmalı.");
  }
  chmodSync(path, 0o700);
  return path;
}

function writeNew(path, bytes) {
  const temp = path + "." + randomBytes(8).toString("hex") + ".tmp";
  try {
    writeFileSync(temp, bytes, { flag: "wx", mode: 0o600, flush: true });
    linkSync(temp, path);
  } finally {
    try { unlinkSync(temp); } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}

export function unlockVault(directory, password) {
  const marker = join(directory, "vault.json");
  let metadata;
  try {
    metadata = JSON.parse(readFileSync(marker, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    if (readdirSync(directory).some((name) => name.endsWith(".hpenc"))) {
      throw new Error("Arşiv anahtar bilgisi eksik.");
    }
    const salt = randomBytes(32);
    const key = scryptSync(password, salt, 32, { N: 32768, maxmem: 64 * 1024 * 1024 });
    writeNew(marker, JSON.stringify({ format, salt: salt.toString("hex"), check: keyCheck(key).toString("hex") }));
    return key;
  }
  if (metadata.format !== format || !/^[a-f0-9]{64}$/.test(metadata.salt) || !/^[a-f0-9]{64}$/.test(metadata.check)) {
    throw new Error("Arşiv anahtar bilgisi okunamadı.");
  }
  const key = scryptSync(password, Buffer.from(metadata.salt, "hex"), 32, { N: 32768, maxmem: 64 * 1024 * 1024 });
  if (!timingSafeEqual(keyCheck(key), Buffer.from(metadata.check, "hex"))) {
    throw new Error("Arşiv parolası yanlış.");
  }
  return key;
}

function keyCheck(key) {
  return createHash("sha256").update("HumanPass archive key check v1").update(key).digest();
}

function recordPath(directory, code) {
  if (!sessionCodePattern.test(code)) throw new Error("Oturum kodu geçersiz.");
  return join(directory, code + ".hpenc");
}

export function saveRecord(directory, key, code, record) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(format + ":" + code));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(record), "utf8"), cipher.final()]);
  writeNew(recordPath(directory, code), Buffer.concat([iv, cipher.getAuthTag(), ciphertext]));
}

export function readRecord(directory, key, code) {
  const bytes = readFileSync(recordPath(directory, code));
  if (bytes.length < 29) throw new Error("Şifreli kayıt eksik.");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(format + ":" + code));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8"));
}

export function deleteRecord(directory, code) {
  unlinkSync(recordPath(directory, code));
}

export function pruneRecords(directory, key, now = Date.now()) {
  let removed = 0;
  for (const name of readdirSync(directory)) {
    if (!name.endsWith(".hpenc")) continue;
    const code = name.slice(0, -6);
    let record;
    try {
      record = readRecord(directory, key, code);
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    const expires = Date.parse(record.expiresAt);
    if (!Number.isFinite(expires)) throw new Error("Kayıt imha tarihi okunamadı.");
    if (expires <= now) {
      deleteRecord(directory, code);
      removed += 1;
    }
  }
  return removed;
}
