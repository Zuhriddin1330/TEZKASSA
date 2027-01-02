import { unzipSync, strFromU8 } from "fflate";
import { XMLParser } from "fast-xml-parser";
import { csvRows, MAX_ROWS, type IntakeRow } from "./intake-core.ts";
const MAX_FILE=2_000_000,MAX_XML=5_000_000;
const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:"@",parseTagValue:false,parseAttributeValue:false,processEntities:false,trimValues:false});
const array=(v:any):any[]=>v==null?[]:Array.isArray(v)?v:[v];
function parse(bytes:Uint8Array){
 const xml=strFromU8(bytes);
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error("XLSX XML formati xavfsiz emas");
 return parser.parse(xml);
}
function textNode(v:any):string {
 if(typeof v==="string"||typeof v==="number")return String(v);
 if(v&&typeof v["#text"]==="string")return v["#text"];
 return "";
}
function siText(v:any):string {
 return textNode(v?.t)||array(v?.r).map(r=>textNode(r?.t)).join("");
}
export function xlsxRows(bytes:Uint8Array):IntakeRow[]{
 if(bytes.length>MAX_FILE)throw Error("Excel fayli 2 MB dan katta");
 let size=0,count=0;
 const map=unzipSync(bytes,{filter(f){
  if(++count>200)throw Error("Excel faylida juda ko‘p bo‘lim");
  if(!["xl/sharedStrings.xml","xl/worksheets/sheet1.xml"].includes(f.name))return false;
  size+=f.originalSize;
  if(size>MAX_XML)throw Error("Excel fayli juda katta");
  return true;
 }});
 const sheet=map["xl/worksheets/sheet1.xml"];if(!sheet)throw Error("Excel shablonidagi birinchi varaq topilmadi");
 const shared=map["xl/sharedStrings.xml"]?array(parse(map["xl/sharedStrings.xml"]).sst?.si).map(siText):[];
 const rows=array(parse(sheet).worksheet?.sheetData?.row);
 if(rows.length>MAX_ROWS+1)throw Error("Bir martada 100 qatorgacha");
 const table:string[][]=[];
 for(const row of rows){
  const out=["","","","",""];
  for(const cell of array(row.c)){
   const ref=String(cell["@r"]||"").match(/^([A-E])[0-9]+$/);
   if(!ref)continue;
   const col=ref[1].charCodeAt(0)-65;
   if(cell.f!=null)throw Error("Excel formulalarini qiymatga aylantiring");
   const type=cell["@t"], val=textNode(cell.v);
   out[col]=type==="s"?shared[Number(val)]??"":type==="inlineStr"?siText(cell.is):val;
  }
  if(out.some(Boolean))table.push(out);
 }
 // Reuse the exact CSV validation path without executing any formula.
 const escaped=table.map(row=>row.map(s=>'"'+s.replace(/"/g,'""')+'"').join(",")).join("\n");
 return csvRows(escaped);
}
