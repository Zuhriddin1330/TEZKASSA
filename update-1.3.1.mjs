// BIRKASSA 1.3.1 — run in the already linked project directory using Node 24.
// No .env, keystore, SQLite or EAS project IDs are changed.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
const manifest = {
  "App.tsx": "6f9692faffb78eb9e82d9f0003c6af0336018944a976d0679c0defa47279b1b8",
  "README.md": "f11b55d8d9dd93f377abfc1bca7e781169f71b7656462fbd9ccbadb34089df14",
  "account-ui.tsx": "829ee32116fde74f8f98cb07e580746ecf490caaa3c6ab14959feb687982db7c",
  "app.json": "f0eaa5e059c689557a508a9023fdfca902a3cf427660a331d05c010bcb151b7b",
  "assets/birkassa.png": "f07dd47533b47f00f9887350b1f0dfe94272730b91de1a963620f7db68c7b478",
  "catalog-service.ts": "5d40c64c727969b9b2bb69065195b0518afa87f731a053e3b858ec4b36e120d3",
  "data-export.ts": "b8a828e839e996ce3a233ce9b28b13eb79a7cc4894c0c0a4f3146c257ea3c36c",
  "eas.json": "7ec1224088258c24abfdbb00af7a1115bca3185580dc965ca099a0c01c83ee5b",
  "ledger.ts": "23f883f08de3b5cbca1e56a7ddf4d05dc76b2a0517b854563eac030633059b74",
  "modules/tezkassa-printer/android/src/main/java/uz/tezkassa/printer/TezkassaPrinterModule.kt": "db3fdf73bc68695e9b2113ba399cef1bbf71807ee89f2b891bbe44a30677af78",
  "overview-ui.tsx": "a91598788c86f0b8cf99bf1970b58902192ac7a2d09ef49754918b66801e4f9a",
  "package-lock.json": "5cb5b2f4ba8967244d5e380dd3d4523b8338e3e672ce68c01927f0ce2cee03ac",
  "package.json": "e55b752631f25c9c31797320d3dcadc0b6930300048f71ee23f3b3d54947236c",
  "photo-ui.tsx": "e4136d66a2cc4663f1fa0505c72edb0c659ab2ea74623ed90b01c8d9a94679c2",
  "prepare-mobile.mjs": "70f1bf84a7c1baa9c0cf21cd2d16122107c422d81e528fd5a7c6e7d8dcebb5f2",
  "printer.ts": "66c225227d468c845e22d51403c2d4de9e12bfdb25a1aca905cca434b83e382e",
  "receipt-brand-ui.tsx": "1cb915532d3465d0cf97bba1c36b729281b2da3758738cfd2e6cd4f83abe29e5",
  "receipt-brand.ts": "56bb65c53ffc105371e1838e33a7f13991d195be4696daa767f8d47f1eaf4568",
  "receipt-format.ts": "d8824ee904ec83892d2ec1277b410d051e69e24d4b4146d2ef8e161c98296340",
  "receipt-pdf.ts": "08473397edb12744166c24dcc2c0c59c8601cac82c4dc38df9659e0446ecbf0a",
  "receipt.ts": "0567545404ce98ba5102e06272f843f913811e6c315b1c31fb235c9e1a9b59ab",
  "scan-gate.ts": "a0c52be6e1cb9cb6b3a536e0cbff747eb1a0aa7df74b978445089aa2d8404ca7",
  "secure-storage.ts": "7e33e42fa8bf50b0f5652eac4f1c7116c1a7da2792e6a14e7efd52a127c405c5",
  "session-restore.ts": "ec450d035a620f47e0275cb26533ce247615708f1f1308edc797a816244d1a26",
  "test.mjs": "715052a721d1249b7da616306f19efda0d7441409df4f2727315023dd77f8553",
  "auth-client.ts": "52d6f9012ecbd6a081d817011a1c150e05c813e31081a0570c3be83c562a3334",
  "daily-report.ts": "372f7ddee8c5e7666aa450b9f720362dd69202788d6ae17eec62af1a44e82d07",
  "dashboard.ts": "a46911bee75cedeabfd0bb0f6a8bdceb4f8cab01fe617ca0ead8e16b6da43e20",
  "export-format.ts": "0880e8ae9cca31d8f2b05faa6c623848a904f07aba55f716b0e7e1f3fea709c3",
  "intake-core.ts": "d8ae8768f112379a8bc6eb79c52e0ce6eec5850fb4f765afd9aa40a8c8d95699",
  "intake-file.ts": "8e942152e9b8178947a9a8eb9b968f1fe7e2324a1b3b0256776f314ed0b06d84",
  "intake-service.ts": "3c0b75e9678017da47218a364a8d8a942c76ada975d32fe39e7b30bd59a2fc5f",
  "localization.ts": "8b831ee8f9cd35d3acb9fa7857653654580efd809b335f3c20273e83f6c7a9a4",
  "localized-ui.tsx": "5d3fce551557e80d7d2a012e67907d7d4556383c0e9fe4775bbe6dbfc87d13fe",
  "ui-strings.json": "72863f5be5953fce26cf41a77192f65efe609381bf09b5f8ab94098311ab0096",
  "quick-intake.tsx": "37668a441ae6d2abda386d30e53ba39902229db94f26b03c2ee617b0ba358287",
  "selling-ui.tsx": "5cb26f8917fbbf13d3552a047f200aeab3904a13660e41d13e89bfb91f6c0292",
  "supabase/migrations/202701020001_intake.sql": "1748fa070c29d6c29e6db69c025a32f3c891d7dc918efe1da6300f6a2ea9130c",
  "supabase/functions/birkassa-intake/index.ts": "9e1763ef966d4088cbd5da4c7f7ea7164ef79266570cb5557cf68086da78438d",
  "test-accounts.mjs": "e3cce9ba8412ea697270fbe1f8c4622223bb6815722af2a8808767642ab9c41a",
  "test-ai.mjs": "8fa66e581c5f799bab0609deaf47d4d2e2f3f95709370b631bc7d47c97ef24ee"
};
const fail = (m)=>{throw Error(m)};
const json = (p)=>JSON.parse(fs.readFileSync(p,"utf8").replace(/^﻿/,""));
const writeJson=(x)=>Buffer.from(JSON.stringify(x,null,2)+"\n");
const localApp=json("app.json");
const localPkg=json("package.json");
if (localPkg.name!=="tezkassa" || localApp.expo?.android?.package!=="uz.tezkassa.app" ||
    !["1.0.0","1.1.0","1.2.0","1.3.0","1.3.1"].includes(localPkg.version))
  fail("BIRKASSA/TEZKASSA 1.0–1.3 loyihasining asosiy papkasini oching.");
const changes = new Map();
for (const [file, digest] of Object.entries(manifest)) {
  const res = await fetch("https://raw.githubusercontent.com/Zuhriddin1330/TEZKASSA/v1.3.1/"+file, {signal:AbortSignal.timeout(30000),redirect:"error"});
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
localApp.expo.android.versionCode=Math.max(targetApp.android.versionCode, (localApp.expo.android.versionCode || 1)+(oldVersion==="1.3.1"?0:1));
localApp.expo.ios={...targetApp.ios,...localApp.expo.ios,buildNumber:String(Math.max(5, (Number(localApp.expo.ios?.buildNumber)||1)+(oldVersion==="1.3.1"?0:1)))};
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
console.log("BIRKASSA 1.3.1 tayyor. Eski kod nusxasi: "+backup);
console.log("Supabase va EAS loyiha identifikatori saqlandi. Keyin npm run typecheck va npm test bajaring.");
