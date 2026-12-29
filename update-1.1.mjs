// TEZKASSA 1.1.0 — run in the already linked project directory using Node 24.
// No .env, keystore, SQLite or EAS project IDs are changed.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
const manifest = {
  "App.tsx": "7c89e65a5bccc1cc061f43808ff61e0f2845f7c2fa3776235df209c957cef464",
  "ledger.ts": "d158bcdc7edbd019e630b9b880d1b290678f0f44c41dfbbd3aa5d1e4df689288",
  "receipt-brand.ts": "7df80445d9aee145dbd9cabdcad2f42b6e9bb57dab162c45d112f5718cbae0b1",
  "receipt-brand-ui.tsx": "4f4fdedb367cd35a4ac3892510d765433e7e4c026502496a7203cef3a6c7040b",
  "receipt-format.ts": "d8824ee904ec83892d2ec1277b410d051e69e24d4b4146d2ef8e161c98296340",
  "receipt-pdf.ts": "a217ec5a39c5b277592836add1129b2830ee5eb7d859f44ada2d2fb1dfa30066",
  "printer.ts": "6ea00a94412d695b6ef7db7c216cf986fb7de5d3d46321b6c23edf6bc2347cf1",
  "photo-ui.tsx": "806c7d4b549874d4ed2a188a7ad1cb6158b079a417e63be4a349bf8a7d0da996",
  "overview-ui.tsx": "4319a3ed33aaad2d48e682728ac2e7c4579635ca111d7a535c7f1102ace20528",
  "modules/tezkassa-printer/android/src/main/java/uz/tezkassa/printer/TezkassaPrinterModule.kt": "db3fdf73bc68695e9b2113ba399cef1bbf71807ee89f2b891bbe44a30677af78",
  "app.json": "a6c56fa8613ec91b255ac74db60e562841246d293be661697daf314e7929ba18",
  "package.json": "2899e957d6f05e4a303b92a73288eee6738245143119c616ad35b18e236c72b7",
  "package-lock.json": "9ce40649ce5793eb4d86f4954b68ec6b8d9cabd9d1e5bd216826d4e3916aa605",
  "eas.json": "7ec1224088258c24abfdbb00af7a1115bca3185580dc965ca099a0c01c83ee5b",
  "README.md": "8c490171950d07da649a3be10f2210a0dbbd49d21d4615197f0ca29b14df83c0",
  "test.mjs": "965267e153ce1fefac9bb0c0a2bcb860aac6344a79e520784c2437d7a9a35516"
};
const fail = (m)=>{throw Error(m)};
const json = (p)=>JSON.parse(fs.readFileSync(p,"utf8").replace(/^﻿/,""));
const writeJson=(x)=>Buffer.from(JSON.stringify(x,null,2)+"\n");
const localApp=json("app.json");
const localPkg=json("package.json");
if (localPkg.name!=="tezkassa" || localApp.expo?.android?.package!=="uz.tezkassa.app" ||
    !["1.0.0","1.1.0"].includes(localPkg.version))
  fail("TEZKASSA 1.0/1.1 loyihasining asosiy papkasini oching.");
const changes = new Map();
for (const [file, digest] of Object.entries(manifest)) {
  const res = await fetch("https://raw.githubusercontent.com/Zuhriddin1330/TEZKASSA/v1.1.0/"+file, {signal:AbortSignal.timeout(30000),redirect:"error"});
  if(!res.ok)fail("Yuklab bo‘lmadi: "+file+" HTTP "+res.status);
  const data=Buffer.from(await res.arrayBuffer());
  if(createHash("sha256").update(data).digest("hex")!==digest)fail("Fayl nazorat summasi mos emas: "+file);
  changes.set(file,data);
}
// Preserve Expo project linkage, owner, public environment variables, package and device identities.
const targetApp=JSON.parse(changes.get("app.json").toString()).expo;
const oldVersion=localApp.expo.version;
localApp.expo.version=targetApp.version;
localApp.expo.android.versionCode=Math.max(targetApp.android.versionCode, (localApp.expo.android.versionCode || 1)+(oldVersion==="1.1.0"?0:1));
localApp.expo.ios={...targetApp.ios,...localApp.expo.ios,buildNumber:String(Math.max(2, Number(localApp.expo.ios?.buildNumber)||1))};
localApp.expo.icon=targetApp.icon;
localApp.expo.android.adaptiveIcon=targetApp.android.adaptiveIcon;
changes.set("app.json",writeJson(localApp));
const oldEas=json("eas.json");oldEas.cli={...oldEas.cli,appVersionSource:"local"};
oldEas.build.preview.environment="preview";
changes.set("eas.json",writeJson(oldEas));
const backup=path.join(path.dirname(process.cwd()),"TEZKASSA-code-backup-"+new Date().toISOString().replace(/[:.]/g,"-"));
const originals=new Set();
for(const file of changes.keys()){
 if(fs.existsSync(file)){originals.add(file);const dest=path.join(backup,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(file,dest);}
}
try{
 for(const [file,bytes] of changes){fs.mkdirSync(path.dirname(path.resolve(file)),{recursive:true});fs.writeFileSync(file,bytes);}
}catch(e){
 for(const file of changes.keys()){
  if(originals.has(file))fs.copyFileSync(path.join(backup,file),file);
  else if(fs.existsSync(file))fs.unlinkSync(file);
 }
 throw e;
}
console.log("TEZKASSA 1.1.0 tayyor. Eski kod nusxasi: "+backup);
console.log("Supabase va EAS loyiha identifikatori saqlandi. Keyin npm run typecheck va npm test bajaring.");
