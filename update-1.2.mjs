// BIRKASSA 1.2.0 — run in the already linked project directory using Node 24.
// No .env, keystore, SQLite or EAS project IDs are changed.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
const manifest = {
  "App.tsx": "074a8637ba3538e8d658546a3b2ec06609f44fd0c945c30b09b9c47e75a7f290",
  "README.md": "23a4c9fce33ba50a35c9f3148443a796c1133d55532bc8c545d0289821544fd0",
  "account-ui.tsx": "5bf4b2839de9e7718f7639144febefba2e15b3f32b3b95d80c069cbbb40af439",
  "app.json": "b2880c62067e1b4855f71a268a599fc6bb8543804e229383ae8f7b7d050ef9cd",
  "assets/birkassa.png": "f07dd47533b47f00f9887350b1f0dfe94272730b91de1a963620f7db68c7b478",
  "catalog-service.ts": "5d40c64c727969b9b2bb69065195b0518afa87f731a053e3b858ec4b36e120d3",
  "data-export.ts": "b8a828e839e996ce3a233ce9b28b13eb79a7cc4894c0c0a4f3146c257ea3c36c",
  "eas.json": "7ec1224088258c24abfdbb00af7a1115bca3185580dc965ca099a0c01c83ee5b",
  "ledger.ts": "4ff0fada4cd556fd02ca316fd243f6a68a1b34df7713403d89744f17712f290f",
  "modules/tezkassa-printer/android/src/main/java/uz/tezkassa/printer/TezkassaPrinterModule.kt": "db3fdf73bc68695e9b2113ba399cef1bbf71807ee89f2b891bbe44a30677af78",
  "overview-ui.tsx": "4319a3ed33aaad2d48e682728ac2e7c4579635ca111d7a535c7f1102ace20528",
  "package-lock.json": "bd664e74d9408c45e9c220193815ac75143220edbd30fd75a9eb953d1c8d63a2",
  "package.json": "3a69e521278f8230dfd0fde0b5e572487f3048daf2b64d104b752af1b2ba1bf0",
  "photo-ui.tsx": "806c7d4b549874d4ed2a188a7ad1cb6158b079a417e63be4a349bf8a7d0da996",
  "prepare-mobile.mjs": "70f1bf84a7c1baa9c0cf21cd2d16122107c422d81e528fd5a7c6e7d8dcebb5f2",
  "printer.ts": "66c225227d468c845e22d51403c2d4de9e12bfdb25a1aca905cca434b83e382e",
  "receipt-brand-ui.tsx": "4f4fdedb367cd35a4ac3892510d765433e7e4c026502496a7203cef3a6c7040b",
  "receipt-brand.ts": "56bb65c53ffc105371e1838e33a7f13991d195be4696daa767f8d47f1eaf4568",
  "receipt-format.ts": "d8824ee904ec83892d2ec1277b410d051e69e24d4b4146d2ef8e161c98296340",
  "receipt-pdf.ts": "08473397edb12744166c24dcc2c0c59c8601cac82c4dc38df9659e0446ecbf0a",
  "receipt.ts": "0567545404ce98ba5102e06272f843f913811e6c315b1c31fb235c9e1a9b59ab",
  "scan-gate.ts": "a0c52be6e1cb9cb6b3a536e0cbff747eb1a0aa7df74b978445089aa2d8404ca7",
  "secure-storage.ts": "7e33e42fa8bf50b0f5652eac4f1c7116c1a7da2792e6a14e7efd52a127c405c5",
  "session-restore.ts": "ec450d035a620f47e0275cb26533ce247615708f1f1308edc797a816244d1a26",
  "test.mjs": "7f5548ba7b8801245461ba868400617103b2b7d669eb89bfec32e2de064f4bb9"
};
const fail = (m)=>{throw Error(m)};
const json = (p)=>JSON.parse(fs.readFileSync(p,"utf8").replace(/^﻿/,""));
const writeJson=(x)=>Buffer.from(JSON.stringify(x,null,2)+"\n");
const localApp=json("app.json");
const localPkg=json("package.json");
if (localPkg.name!=="tezkassa" || localApp.expo?.android?.package!=="uz.tezkassa.app" ||
    !["1.0.0","1.1.0","1.2.0"].includes(localPkg.version))
  fail("BIRKASSA/TEZKASSA 1.0–1.2 loyihasining asosiy papkasini oching.");
const changes = new Map();
for (const [file, digest] of Object.entries(manifest)) {
  const res = await fetch("https://raw.githubusercontent.com/Zuhriddin1330/TEZKASSA/v1.2.0/"+file, {signal:AbortSignal.timeout(30000),redirect:"error"});
  if(!res.ok)fail("Yuklab bo‘lmadi: "+file+" HTTP "+res.status);
  const data=Buffer.from(await res.arrayBuffer());
  if(createHash("sha256").update(data).digest("hex")!==digest)fail("Fayl nazorat summasi mos emas: "+file);
  changes.set(file,data);
}
// Preserve Expo project linkage, owner, public environment variables, package and device identities.
const targetApp=JSON.parse(changes.get("app.json").toString()).expo;
const oldVersion=localApp.expo.version;
localApp.expo.name=targetApp.name;
localApp.expo.version=targetApp.version;
localApp.expo.android.versionCode=Math.max(targetApp.android.versionCode, (localApp.expo.android.versionCode || 1)+(oldVersion==="1.2.0"?0:1));
localApp.expo.ios={...targetApp.ios,...localApp.expo.ios,buildNumber:String(Math.max(3, (Number(localApp.expo.ios?.buildNumber)||1)+(oldVersion==="1.2.0"?0:1)))};
localApp.expo.icon=targetApp.icon;
localApp.expo.android.adaptiveIcon=targetApp.android.adaptiveIcon;
changes.set("app.json",writeJson(localApp));
const oldEas=json("eas.json");oldEas.cli={...oldEas.cli,appVersionSource:"local"};
oldEas.build.preview.environment="preview";
changes.set("eas.json",writeJson(oldEas));
const backup=path.join(path.dirname(process.cwd()),"BIRKASSA-code-backup-"+new Date().toISOString().replace(/[:.]/g,"-"));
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
console.log("BIRKASSA 1.2.0 tayyor. Eski kod nusxasi: "+backup);
console.log("Supabase va EAS loyiha identifikatori saqlandi. Keyin npm run typecheck va npm test bajaring.");
