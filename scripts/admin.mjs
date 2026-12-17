import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { stdin, stdout } from "node:process";
import { fileURLToPath } from "node:url";
import { createAdmin } from "../server/api.js";
import { localDatabase } from "../server/local-db.mjs";
const db = localDatabase(
  process.env.CAMPAIGN_DB ||
    fileURLToPath(new URL("../runtime/campaign.sqlite", import.meta.url)),
);
let silent = false;
const output = new Writable({
  write(chunk, encoding, cb) {
    if (!silent) stdout.write(chunk, encoding);
    cb();
  },
});
const rl = createInterface({ input: stdin, output, terminal: !!stdin.isTTY });
try {
  const username = process.argv[2] || (await rl.question("Kullanıcı adı: "));
  let password = process.env.CAMPAIGN_ADMIN_PASSWORD;
  if (!password) {
    stdout.write("Yeni şifre (en az 4 karakter): ");
    silent = true;
    password = await rl.question("");
    silent = false;
    stdout.write("\n");
  }
  await createAdmin(db, username, password);
  console.log("Kriz ekibi hesabı hazır.");
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  rl.close();
  db.close();
}
