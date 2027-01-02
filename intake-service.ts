import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { client, deviceId } from "./auth-client";
import { parseAiRows, type IntakeRow } from "./intake-core";
import { validatePhoto } from "./photo-store";
import { File } from "expo-file-system";
export async function pickInventoryImage(mode:"camera"|"gallery"){
  if(mode==="camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted)throw Error("Kamera ruxsati kerak");
  const opts:ImagePicker.ImagePickerOptions={mediaTypes:["images"],quality:0.85,exif:false};
  const r= mode==="camera"?await ImagePicker.launchCameraAsync(opts):await ImagePicker.launchImageLibraryAsync(opts);
  if(r.canceled)return;
  const a=r.assets[0];
  const resize=(a.width>=a.height?{width:Math.min(a.width,1600)}:{height:Math.min(a.height,1600)});
  const img=await ImageManipulator.manipulateAsync(a.uri,[{resize}],{format:ImageManipulator.SaveFormat.JPEG,compress:0.8,base64:true});
  if(!img.base64||img.base64.length>2400000)throw Error("Rasm juda katta");
  return img;
}
export function disposePhoto(uri?: string) {
  if(!uri)return;
  try{const f=new File(uri);if(f.exists)f.delete();}catch{}
}
export async function inspectInventoryPhoto(store:string,img:Awaited<ReturnType<typeof pickInventoryImage>>):Promise<IntakeRow[]>{
 if(!img?.base64)throw Error("Rasm tanlanmadi");
 const {data,error}=await client().functions.invoke("birkassa-intake",{body:{store,device:await deviceId(),consent:"gemini-free-public-products-v1",image:"data:image/jpeg;base64,"+img.base64}});
 if(error){
  let message="";
  try{message=(await (error as {context?:Response}).context?.json())?.error||"";}catch{}
  if(message==="AI_NOT_CONFIGURED"||message==="AI_MIGRATION_REQUIRED")throw Error("AI server hali sozlanmagan. Hozircha qo‘lda ro‘yxat yoki jadvaldan foydalaning.");
  if(message==="AI_FREE_LIMIT")throw Error("Gemini bepul limiti tugadi. Keyinroq urinib ko‘ring yoki Excel / qo‘lda kiriting.");
  if(message==="AI_PROVIDER_ACCESS")throw Error("Gemini bepul loyiha yoki kalit ruxsati yo‘q. Administratorga murojaat qiling.");
  if(message==="AI_CONSENT_REQUIRED")throw Error("AI maxfiylik shartlari yangilangan. Ilovani yangilang.");
  if(message==="ACCESS_OR_LIMIT")throw Error("AI limiti yoki do‘kon ruxsati. Biroz kuting yoki administratorga murojaat qiling.");
  throw Error("AI javobi olinmadi. Internet va serverni tekshiring.");
 }
 const rows=parseAiRows(data);
 // Actual cropped product images, never invented generated product pictures.
 // The owner sees each crop before committing, and may remove it.
 for(const row of rows)if(row.box){
  const b=row.box;
  try{
   const x=Math.floor(b.x*img.width/1000),y=Math.floor(b.y*img.height/1000);
   const w=Math.min(img.width-x,Math.floor(b.w*img.width/1000)),h=Math.min(img.height-y,Math.floor(b.h*img.height/1000));
   if(w<15||h<15)continue;
   const m=await ImageManipulator.manipulateAsync(img.uri,[{crop:{originX:x,originY:y,width:w,height:h}},{resize:w>=h?{width:Math.min(w,400)}:{height:Math.min(h,400)}}],{format:ImageManipulator.SaveFormat.JPEG,compress:0.72,base64:true});
   if(m.base64)row.photo=validatePhoto("data:image/jpeg;base64,"+m.base64);
   disposePhoto(m.uri);
  }catch{}
 }
 return rows;
}
export async function searchSharedCatalog(store:string,query:string){
 const {data,error}=await client().rpc("tk_catalog_search",{p_store:store,p_query:query.trim()});
 if(error)throw Error("Umumiy katalog hali ulanmagan yoki internet yo‘q.");
 return (Array.isArray(data)?data:[]).filter((x):x is {code:string;name:string;category:string}=>!!x&&typeof x.code==="string"&&typeof x.name==="string").slice(0,40);
}
