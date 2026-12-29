import { randomInt } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { deleteRecord, prepareVault, pruneRecords, readRecord, unlockVault } from "../lib/stand/vault.mjs";

function main() {
  const [action = "serve", code] = process.argv.slice(2);
  if (!["serve", "list", "read", "delete"].includes(action)) {
    throw new Error("Geçerli işlemler: serve, list, read, delete.");
  }
  const password = process.env.HP_STAND_PASSPHRASE;
  delete process.env.HP_STAND_PASSPHRASE;
  if (!password || password.length < 16) throw new Error("En az 16 karakterlik arşiv parolası gerekli.");

  const days = Number(process.env.HP_STAND_RETENTION_DAYS);
  const notice = process.env.HP_STAND_NOTICE_VERSION?.trim();
  const port = Number(process.env.HP_STAND_PORT ?? "3121");
  if (action === "serve") {
    if (!Number.isInteger(days) || days < 1 || days > 90 || !notice || !/^[\w.-]{1,32}$/.test(notice)) {
      throw new Error("Onaylı saklama gününü (1–90) ve dağıtılan kâğıt metin sürümünü HP_STAND_RETENTION_DAYS ve HP_STAND_NOTICE_VERSION ile belirtin.");
    }
    if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Stand portu geçersiz.");
    if (!existsSync(".next/BUILD_ID")) throw new Error("Önce npm run build çalıştırın.");
  }
  const directory = prepareVault(
    process.env.HP_STAND_DIRECTORY ?? join(homedir(), "Library", "Application Support", "HumanPass Stand"),
    process.cwd(),
  );
  if (action !== "serve" && !existsSync(join(directory, "vault.json"))) throw new Error("Stand arşivi bulunamadı.");
  const key = unlockVault(directory, password);
  const prune = () => pruneRecords(directory, key);
  prune();
  if (action === "list") {
    readdirSync(directory).filter((name) => name.endsWith(".hpenc")).sort()
      .forEach((name) => console.log(name.slice(0, -6)));
    return;
  }
  if (action === "read") {
    if (!code) throw new Error("Oturum kodunu belirtin.");
    console.log(JSON.stringify(readRecord(directory, key, code), null, 2));
    return;
  }
  if (action === "delete") {
    if (!code) throw new Error("Silinecek oturum kodunu belirtin.");
    deleteRecord(directory, code);
    console.log("Oturum arşivden silindi.");
    return;
  }

  const pin = String(randomInt(10000000, 100000000));
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    stdio: ["ignore", "pipe", "inherit"],
    env: {
      ...process.env,
      HP_STAND_DIRECTORY: directory,
      HP_STAND_KEY: key.toString("hex"),
      HP_STAND_PIN: pin,
      HP_STAND_ORIGIN: "http://127.0.0.1:" + port,
    },
  });
  let ready = false;
  child.stdout.on("data", (data) => {
    process.stdout.write(data);
    if (!ready && data.toString().includes("Ready")) {
      ready = true;
      console.log("Görevli kodu: " + pin);
      console.log("Stand adresi: http://127.0.0.1:" + port + "/stand");
    }
  });
  const timer = setInterval(() => {
    try { prune(); } catch {
      console.error("Süresi dolan kayıtlar denetlenemedi. Stand sunucusu durduruldu.");
      child.kill();
    }
  }, 30 * 60 * 1000);
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
  child.on("error", () => {
    clearInterval(timer);
    process.exitCode = 1;
    console.error("Stand sunucusu başlatılamadı.");
  });
  child.on("exit", (code) => {
    clearInterval(timer);
    key.fill(0);
    process.exitCode = code ?? 1;
  });
}

try { main(); } catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
