// Run from the BIRKASSA project root with Node 24.
import { existsSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { parseEnv } from "node:util";
const read = path => readFileSync(path,"utf8").replace(/^\uFEFF/,"");
const fail = message => {console.error(message); process.exit(1)};
const app = JSON.parse(read("app.json"));
if (app.expo.android.package !== "uz.tezkassa.app" || !existsSync("assets/birkassa.png"))
  fail("BIRKASSA papkasi yoki assets/birkassa.png topilmadi.");
const env = {};
for (const file of [".env",".env.local"]) {
  if (existsSync(file)) Object.assign(env,parseEnv(read(file)));
}
const url = env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/,"");
const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url) ||
    !/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key))
  fail(".env.local yoki .env ichidagi Supabase URL va publishable key ni tekshiring.");
async function check(path, method, label) {
  try {
    const res = await fetch(url+path,{method, headers:{apikey:key}, redirect:"error",signal:AbortSignal.timeout(15000)});
    if (!res.ok) fail(label+" HTTP "+res.status);
    if (method==="GET" && !(await res.json()).external) fail("Auth javobi kutilgan formatda emas.");
    console.log(label+" OK");
  } catch {fail(label+" javob bermadi. Internet va Project URL ni tekshiring.")}
}
await check("/auth/v1/settings","GET","Supabase Auth");
await check("/functions/v1/tez-admin","OPTIONS","tez-admin OPTIONS");
const icon = "./assets/birkassa.png";
app.expo.name = "BIRKASSA";
app.expo.icon = icon;
app.expo.android.adaptiveIcon = {foregroundImage:icon,backgroundColor:"#082B53"};
const next = JSON.stringify(app,null,2)+"\n";
if (read("app.json") !== next) {
  if (!existsSync(".env.app-json-backup")) copyFileSync("app.json",".env.app-json-backup");
  writeFileSync("app.json",next);
}
writeFileSync(".env.tez-public","EXPO_PUBLIC_SUPABASE_URL="+url+"\nEXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY="+key+"\n");
console.log("BIRKASSA tayyor. Login va zaxirani telefonda sinang.");
