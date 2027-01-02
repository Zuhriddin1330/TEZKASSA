import { findCode, sameCode } from "./units.ts";
import type { Product } from "./ledger";
export type Box = { x: number; y: number; w: number; h: number };
export type IntakeRow = {
  id: string;
  name: string;
  code: string;
  quantity: string;
  cost: string;
  price: string;
  category: string;
  box?: Box;
  photo?: string;
  saved?: boolean;
};
export const MAX_ROWS = 100;
const safeText = (v: unknown, n = 120) =>
  typeof v === "string" ? v.replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0,n) : "";
function numeric(v: unknown, allowZero = true) {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= (allowZero ? 0 : 1) && v <= 1e12 ? String(v) : "";
}
export function validBox(v: unknown): Box | undefined {
  if (!v || typeof v !== "object") return;
  const b = v as Box;
  if ([b.x,b.y,b.w,b.h].every(Number.isInteger) && b.x>=0&&b.y>=0&&b.w>=30&&b.h>=30&&b.x+b.w<=1000&&b.y+b.h<=1000) return b;
}
export function parseAiRows(payload: unknown): IntakeRow[] {
  if (!payload || typeof payload !== "object" || !Array.isArray((payload as {items?:unknown}).items)) throw Error("AI ro‘yxati noto‘g‘ri");
  return (payload as {items:unknown[]}).items.slice(0,MAX_ROWS).flatMap((value,i) => {
    if (!value || typeof value !== "object") return [];
    const v = value as Record<string,unknown>, name = safeText(v.name);
    if (!name) return [];
    return [{id:"ai-"+i,name,code:"",quantity:numeric(v.quantity),cost:numeric(v.cost),price:"",
      category:safeText(v.category,50),box:validBox(v.box)}];
  });
}
export function manualRows(text:string): IntakeRow[] {
  return text.split(/\r?\n/).map(x=>safeText(x)).filter(Boolean).slice(0,MAX_ROWS)
    .map((name,i)=>({id:"manual-"+i,name,code:"",quantity:"",cost:"",price:"",category:""}));
}
// CSV / TSV copied from Excel, including quoted fields, escaped quotes, BOM.
// Explicit column order means no incorrect inference from ambiguous column headings.
export function parseTable(text:string): string[][] {
  if(text.length>250000) throw Error("Jadval juda katta");
  const data=text.replace(/^\uFEFF/,"");
  const first=data.split(/\r?\n/,1)[0];
  const delim=first.includes("\t")?"\t":first.includes(";")?";":",";
  const out:string[][]=[];let row:string[]=[],cell="",quoted=false;
  for(let i=0;i<data.length;i++){
    const ch=data[i];
    if(ch==='"'){
      if(quoted&&data[i+1]==='"'){cell+='"';i++;}
      else if(quoted||!cell.length)quoted=!quoted;
      else cell+=ch;
    } else if(!quoted&&ch===delim){row.push(cell.trim());cell="";}
    else if(!quoted&&(ch==="\n"||ch==="\r")){
      if(ch==="\r"&&data[i+1]==="\n")i++;
      row.push(cell.trim());if(row.some(Boolean))out.push(row);row=[];cell="";
    }else cell+=ch;
    if(out.length>MAX_ROWS+1)throw Error("Bir martada 100 qatorgacha");
  }
  if(quoted)throw Error("Jadvalda yopilmagan qo‘shtirnoq");
  row.push(cell.trim());if(row.some(Boolean))out.push(row);
  if(out.length>MAX_ROWS+1)throw Error("Bir martada 100 qatorgacha");
  return out;
}
export function csvRows(text:string): IntakeRow[]{
  const rows=parseTable(text);
  if(!rows.length)throw Error("Jadval bo‘sh");
  const header=rows[0].map(x=>x.toLowerCase());
  if(!["kod","code","shtrix-kod","barcode","штрихкод","штрих-код"].includes(header[0]))throw Error("Birinchi qator: kod,nom,son,kelish,sotish");
  return rows.slice(1).map((fields,i)=>{
    const [raw,name,quantity,cost,price]=fields;
    const code=(raw||"").replace(/^'/,"");
    if(!/^\d{1,32}$/.test(code)||!safeText(name)||fields.length!==5)throw Error((i+2)+"-qator: kod, nom, son, kelish, sotish");
    return {id:"csv-"+i,name:safeText(name),code,quantity:quantity||"",cost:cost||"",price:price||"",category:""};
  });
}
export function integer(text:string,required:boolean,min=0):number|undefined{
  const v=text.trim().replace(/\s/g,"");
  if(!v&&!required)return undefined;
  if(!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v))||Number(v)<min||Number(v)>1e12)throw Error("Son yoki narx noto‘g‘ri");
  return Number(v);
}
export function validateRow(row:IntakeRow,existing:Product[],doneCodes:string[]) {
  if(!row.name.trim()||!/^\d{1,32}$/.test(row.code))throw Error("Nom va haqiqiy shtrix-kod kerak");
  if(doneCodes.some(c=>sameCode(c,row.code)))throw Error("Bu kod ushbu ro‘yxatda avval saqlangan");
  const previous=findCode(existing,row.code);
  if(previous && !sameCode(previous.code,row.code))throw Error("Bu o‘ram kodi. Oddiy kirim bo‘limidan foydalaning.");
  if(previous && previous.unit && previous.unit!=="dona")throw Error("Vaznli mahsulotni oddiy kirim orqali qo‘shing");
  const qty=integer(row.quantity,true,0)!;
  const price=integer(row.price,true,1)!;
  const cost=integer(row.cost,false,0);
  return {previous,qty,price,cost};
}
