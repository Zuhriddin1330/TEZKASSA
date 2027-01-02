import {Text, TextInput} from "./localized-ui";
import React,{useEffect,useRef,useState} from "react";
import {Alert,ActivityIndicator,Image,KeyboardAvoidingView,Modal,Platform,Pressable,ScrollView,StyleSheet,View} from "react-native";
import {SafeAreaProvider,SafeAreaView} from "react-native-safe-area-context";
import {CameraView,useCameraPermissions} from "expo-camera";
import * as DocumentPicker from "expo-document-picker";
import {File,Paths} from "expo-file-system";
import * as Sharing from "expo-sharing";
import {continuousScanner} from "./scan-gate";
import {findCode,sameCode,scanCode} from "./units";
import {csvRows,manualRows,validateRow,type IntakeRow} from "./intake-core";
import {xlsxRows} from "./intake-file";
import {pickInventoryImage,inspectInventoryPhoto,disposePhoto,searchSharedCatalog} from "./intake-service";
import {type Product} from "./ledger";
const navy="#082A50",green="#087F5B",ink="#142B40",muted="#607080",line="#D4E1E8";
type Props={store:string;readItems:()=>Product[];onSave:(row:IntakeRow,already:string[])=>void;onClose:()=>void};
function Btn({title,onPress,light=false,disabled=false}:{title:string;onPress:()=>void;light?:boolean;disabled?:boolean}){
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.btn,{backgroundColor:light?"#E1EEF0":green,opacity:disabled ? 0.45 : 1}]}><Text style={{color:light?navy:"white",fontSize:15,fontWeight:"800",textAlign:"center"}}>{title}</Text></Pressable>
}
export function QuickIntake({store,readItems,onSave,onClose}:Props){
 const [step,setStep]=useState<"source"|"review"|"scan"|"done">("source");
 const [rows,setRows]=useState<IntakeRow[]>([]);
 const rowsRef=useRef<IntakeRow[]>([]);
 const [selected,setSelected]=useState(0),idx=useRef(0);
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false),lock=useRef(false),alive=useRef(true);
 const [raw,setRaw]=useState(""),[mode,setMode]=useState<"manual"|"csv"|"catalog">("manual");
 const [found,setFound]=useState<{code:string;name:string;category:string}[]>([]);
 const [photo,setPhoto]=useState<string>(),photoUri=useRef<string|undefined>(undefined);
 const [permission,request]=useCameraPermissions();
 const [camera,setCamera]=useState(false);
 const gate=useRef(continuousScanner()),scanLock=useRef(true),saveLock=useRef(false);
 const [qtyPacks,setQtyPacks]=useState(""),[packSize,setPackSize]=useState("");
 const [markup,setMarkup]=useState("");
 const [details,setDetails]=useState(false);
 const [batchMessage,setBatchMessage]=useState("");
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;scanLock.current=true;disposePhoto(photoUri.current)}},[]);
 function update(next:IntakeRow[]){rowsRef.current=next;setRows(next)}
 function changeRow(i:number,patch:Partial<IntakeRow>){
  update(rowsRef.current.map((r,n)=>i===n?{...r,...patch}:r))
 }
 function select(i:number){idx.current=i;setSelected(i);setDetails(false);setQtyPacks("");setPackSize("");setMarkup("");scanLock.current=!!rowsRef.current[i]?.code}
 const active=rows[selected];
 const completed=rows.filter(r=>r.saved).length;
 function close(){
  if(lock.current||saveLock.current)return;
  if(rowsRef.current.some(r=>!r.saved)){
   Alert.alert("Ro‘yxatni yopish","Saqlanmagan qatorlar yo‘qoladi. Saqlangan kirimlar omborda qoladi.",[{text:"Bekor",style:"cancel"},{text:"Yopish",style:"destructive",onPress:onClose}]);
  }else onClose();
 }
 async function take(which:"camera"|"gallery"){
  if(lock.current)return;lock.current=true;setBusy(true);setMessage("");
  try{
   const img=await pickInventoryImage(which);
   if(!img||!alive.current){disposePhoto(img?.uri);return;}
   disposePhoto(photoUri.current);photoUri.current=img.uri;setPhoto(img.uri);
   // Explicit per-image consent; the upload is only sent after the user presses analyze.
   Alert.alert("AI tahlili","Rasm Google Gemini bepul xizmatiga yuboriladi va xizmatni yaxshilash uchun ishlatilishi, insonlar tomonidan ko‘rilishi mumkin. Faqat maxfiy bo‘lmagan mahsulot qadoqlari yoki oddiy nomlar ro‘yxati. Nakladnoy, narxlar, mijozlar, odamlar va maxfiy ma’lumotlarni yubormang.",[
    {text:"Bekor",style:"cancel"},
    {text:"Roziman, tahlil qilish",onPress:()=>void analyze(img)}
   ]);
  }catch(e){setMessage(e instanceof Error?e.message:"Rasm ochilmadi")}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 async function analyze(img:NonNullable<Awaited<ReturnType<typeof pickInventoryImage>>>){
  if(lock.current||!alive.current)return;lock.current=true;setBusy(true);setMessage("AI mahsulotlarni aniqlayapti…");
  try{const result=await inspectInventoryPhoto(store,img);if(!alive.current)return;
   if(!result.length)throw Error("Mahsulot aniq topilmadi. Ro‘yxatni qo‘lda yozing yoki aniqroq rasm tanlang.");
   update(result);setStep("review");setMessage("Nomi, miqdori, tannarxi va rasmini tekshiring. Bo‘sh joylar taxmin qilinmagan.");
  }catch(e){if(alive.current)setMessage(e instanceof Error?e.message:"AI ishlamadi")}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 function fromText(){
  try{const arr=mode==="csv"?csvRows(raw):manualRows(raw);if(!arr.length)throw Error("Ro‘yxat bo‘sh");update(arr);setStep("review");setMessage("Ro‘yxatni tekshiring.")}
  catch(e){setMessage(e instanceof Error?e.message:"Ro‘yxat noto‘g‘ri")}
 }
 async function pickFile(){
  if(lock.current)return;lock.current=true;setBusy(true);setMessage("");
  let f:File|undefined;
  try{
   const r=await DocumentPicker.getDocumentAsync({type:["text/csv","text/plain","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","application/octet-stream"],copyToCacheDirectory:true,multiple:false});
   if(r.canceled)return;const a=r.assets[0];f=new File(a.uri);
   if(!f.size||f.size>2_000_000)throw Error("Fayl 2 MB dan katta yoki bo‘sh");
   const arr=a.name.toLowerCase().endsWith(".xlsx")?xlsxRows(await f.bytes()):csvRows(await f.text());
   if(!arr.length)throw Error("Jadval bo‘sh");
   if(alive.current){update(arr);setStep("review");setMessage("Importdan avval ro‘yxatni tekshiring.")}
  }catch(e){if(alive.current)setMessage(e instanceof Error?e.message:"Fayl ochilmadi")}
  finally{lock.current=false;if(alive.current)setBusy(false);if(f&&f.uri.startsWith(Paths.cache.uri))try{f.delete()}catch{}}
 }
 async function template(){
  try{const f=new File(Paths.cache,"BIRKASSA-import.csv");f.create({overwrite:true});f.write("\uFEFFkod,nom,son,kelish,sotish\r\n");
   if(await Sharing.isAvailableAsync())await Sharing.shareAsync(f.uri,{mimeType:"text/csv",dialogTitle:"Excel uchun BIRKASSA shabloni"});
  }catch{setMessage("Shablon ochilmadi")}
 }
 async function search(){
  if(lock.current||raw.trim().length<2)return;lock.current=true;setBusy(true);setMessage("");
  try{const a=await searchSharedCatalog(store,raw);if(alive.current)setFound(a)}
  catch(e){if(alive.current)setMessage(e instanceof Error?e.message:"Katalog ochilmadi")}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 function addCatalog(p:{code:string;name:string;category:string}){
  if(rowsRef.current.some(r=>sameCode(r.code,p.code)))return;
  update([...rowsRef.current,{id:"catalog-"+p.code,name:p.name,code:p.code,quantity:"",cost:"",price:"",category:p.category}].slice(0,100));
 }
 async function openCamera(){
  try{if(permission?.granted||(await request()).granted){if(alive.current)setCamera(true)}else setMessage("Kamera ruxsati yo‘q. Kodni qo‘lda ham kiriting.")}
  catch{setMessage("Kamera ochilmadi")}
 }
 function approve(){
  if(!rowsRef.current.length||rowsRef.current.some(r=>!r.name.trim())){setMessage("Bo‘sh nomlarni to‘ldiring yoki o‘chiring");return}
  update(rowsRef.current.map(r=>({...r,quantity:r.quantity||"1"})));
  select(0);setStep("scan");setMessage("Faol mahsulotni skanerlang. Miqdor aniqlanmagan qatorlarda 1 dona tanlandi; kerak bo‘lsa o‘zgartiring.");
  if(rowsRef.current.some(r=>!r.code))void openCamera();
 }
 function scanned(rawCode:string,type:string){
  if(scanLock.current||saveLock.current)return;
  const code=scanCode(rawCode,type);
  if(!code||!gate.current.accept(code))return;
  if(rowsRef.current.some(r=>r.saved&&sameCode(r.code,code))){setMessage("Bu kod ro‘yxatda avval saqlangan. Keyingi mahsulotni skanerlang.");return}
  let i=idx.current;
  // Exact pre-entered code takes priority, otherwise bind only the visible selected row.
  const match=rowsRef.current.findIndex(r=>!r.saved&&!!r.code&&sameCode(r.code,code));
  if(match>=0)i=match;
  if(!rowsRef.current[i]||rowsRef.current[i].saved)return;
  const existing=findCode(readItems(),code);
  changeRow(i,{code,price:existing?String(existing.price):rowsRef.current[i].price});
  select(i);scanLock.current=true;
  setMessage(existing?"Bu kod omborda bor. Mavjud mahsulotga kirimni tasdiqlang.":"Kod biriktirildi. Sotish narxini kiriting.");
 }
 function manualCode(value:string){
  if(!/^\d{0,32}$/.test(value))return;
  changeRow(selected,{code:value});
  scanLock.current=!!value;
  const p=findCode(readItems(),value);if(p)changeRow(selected,{price:String(p.price)});
 }
 const known=active?findCode(readItems(),active.code):undefined;
 function saveOne(){
  if(saveLock.current||!active||active.saved)return;saveLock.current=true;
  try{
   const done=rowsRef.current.filter(r=>r.saved).map(r=>r.code);
   validateRow(active,readItems(),done);onSave(active,done);
   const next=rowsRef.current.map((r,i)=>i===selected?{...r,saved:true}:r);update(next);
   const j=next.findIndex(r=>!r.saved);
   if(j<0){setCamera(false);scanLock.current=true;setStep("done");setMessage("");}
   else{select(j);setMessage("✓ "+active.name+" saqlandi. Keyingi mahsulot: "+next[j].name);}
  }catch(e){setMessage(e instanceof Error?e.message:"Saqlanmadi")}
  finally{saveLock.current=false}
 }
 function saveBatch(){
  if(saveLock.current)return;saveLock.current=true;setBatchMessage("");
  try{
   const pending=rowsRef.current.filter(r=>!r.saved);
   const seen=rowsRef.current.filter(r=>r.saved).map(r=>r.code);
   for(const r of pending){
    const check=validateRow(r,readItems(),seen);
    if(check.previous)throw Error("Mavjud kodlar bor. Ularni alohida tasdiqlang: "+r.name);
    seen.push(r.code);
   }
   // Each row uses an atomic ledger transaction. Record committed rows synchronously
   // so retry after a failure cannot duplicate them.
   let next=[...rowsRef.current],done=next.filter(r=>r.saved).map(r=>r.code);
   for(let i=0;i<next.length;i++){
    if(next[i].saved)continue;
    onSave(next[i],done);done.push(next[i].code);
    next=next.map((r,n)=>n===i?{...r,saved:true}:r);
    update(next);
   }
   setCamera(false);setStep("done");
  }catch(e){setBatchMessage((e instanceof Error?e.message:"Import to‘xtadi")+". Oldin saqlangan qatorlar qayta yozilmaydi.");const next=rowsRef.current.findIndex(r=>!r.saved);if(next>=0)select(next);}
  finally{saveLock.current=false}
 }
 return <Modal visible animationType="slide" onRequestClose={close}>
  <SafeAreaProvider><SafeAreaView style={styles.root}>
   <View style={styles.header}><View style={{flex:1}}><Text style={styles.brand}>BIRKASSA</Text><Text style={{color:"#B8DFD5",fontSize:13}}>Tezkor ombor · {completed}/{rows.length}</Text></View><Btn light title="Yopish" onPress={close} disabled={busy}/></View>
   <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
   {!!message&&<Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}
   {busy&&<ActivityIndicator size="large" color={green}/>}
   {step==="source"&&<>
    <Text style={styles.title}>Mahsulotlarni tez kiriting</Text>
    <View style={styles.card}><Text style={styles.h2}>Rasm orqali AI</Text><Text style={styles.caption}>Faqat maxfiy bo‘lmagan mahsulot qadoqlari yoki oddiy nomlar ro‘yxati rasmini tanlang. Nakladnoy uchun Excel ishlating.</Text>
     {photo&&<Image source={{uri:photo}} style={{width:"100%",height:155,borderRadius:12}} resizeMode="contain"/>}
     <Btn title="Kamera orqali rasmga olish" onPress={()=>void take("camera")} disabled={busy}/>
     <Btn title="Galereyadan rasm tanlash" onPress={()=>void take("gallery")} disabled={busy} light/>
    </View>
    <View style={styles.card}>
      <Text style={styles.h2}>Excel yoki CSV</Text><Btn title="Fayl tanlash" onPress={()=>void pickFile()} disabled={busy}/>
      <Btn title="Excel shablonini ulashish" light onPress={()=>void template()}/>
    </View>
    <View style={styles.card}><Text style={styles.h2}>Ro‘yxat va katalog</Text>
      <View style={styles.row}>{(["manual","csv","catalog"] as const).map(m=><View key={m} style={{flex:1}}><Btn title={m==="manual"?"Nomlar":m==="csv"?"CSV":"Katalog"} light={mode!==m} onPress={()=>{setRaw("");setMode(m);setFound([])}}/></View>)}</View>
      <TextInput style={[styles.field,mode!=="catalog"&&{height:100,textAlignVertical:"top"}]} placeholder={mode==="manual"?"Har qatorda bitta mahsulot":mode==="csv"?"kod,nom,son,kelish,sotish":"Mahsulot nomi yoki kodi"} multiline={mode!=="catalog"} value={raw} onChangeText={setRaw}/>
      <Btn title={mode==="catalog"?"Qidirish":"Ro‘yxat yaratish"} onPress={mode==="catalog"?()=>void search():fromText} disabled={busy}/>
      {mode==="catalog"&&found.map(p=><View key={p.code} style={styles.row}><View style={{flex:1}}><Text style={styles.h2}>{p.name}</Text><Text style={styles.caption}>{p.code}</Text></View><Btn title={rows.some(r=>r.code===p.code)?"Tanlandi":"+"} light disabled={rows.some(r=>r.code===p.code)} onPress={()=>addCatalog(p)}/></View>)}
      {mode==="catalog"&&rows.length>0&&<Btn title={rows.length+" ta tanlandi · tekshirish"} onPress={()=>setStep("review")}/>}
    </View>
   </>}
   {step==="review"&&<>
    <Text style={styles.title}>Ro‘yxatni tasdiqlang</Text><Text style={styles.caption}>AI taxminini tekshiring. Miqdor bo‘sh bo‘lsa, keyingi bosqichda 1 dona belgilanadi. Tannarx noma’lum bo‘lsa, foyda aniq chiqarilmaydi.</Text>
    {rows.map((r,i)=><View key={r.id} style={styles.card}>
     <View style={styles.row}>{r.photo&&<Image source={{uri:r.photo}} style={{width:65,height:65,borderRadius:8}} resizeMode="contain"/>}
      <View style={{flex:1}}><Text style={styles.caption}>{i+1} · Mahsulot nomi</Text><TextInput style={styles.field} value={r.name} maxLength={120} onChangeText={name=>changeRow(i,{name})}/></View>
      <Btn light title="×" onPress={()=>update(rowsRef.current.filter((_,n)=>i!==n))}/>
     </View>
     {!!r.photo&&<Btn light title="Rasm mos emas · olib tashlash" onPress={()=>changeRow(i,{photo:undefined})}/>}
     <View style={styles.row}><View style={{flex:1}}><Text style={styles.caption}>Soni</Text><TextInput style={styles.field} keyboardType="number-pad" value={r.quantity} placeholder="1" onChangeText={quantity=>changeRow(i,{quantity})}/></View><View style={{flex:1}}><Text style={styles.caption}>Kelish narxi (ixtiyoriy)</Text><TextInput style={styles.field} keyboardType="number-pad" value={r.cost} placeholder="Noma’lum" onChangeText={cost=>changeRow(i,{cost})}/></View></View>
     {!!r.code&&<Text style={styles.caption}>Kod: {r.code} · Sotish: {r.price||"Kiritilmagan"}</Text>}
    </View>)}
    <Btn title="Tasdiqlash va skanerga o‘tish" onPress={approve} disabled={!rows.length}/>
    <Btn title="Orqaga" light onPress={()=>setStep("source")}/>
   </>}
   {step==="scan"&&active&&<>
    <Text style={styles.title}>{selected+1}. {active.name}</Text>
    <Text style={styles.caption}>Faqat ko‘rsatilgan mahsulotni kameraga qarating. Boshqa mahsulot bo‘lsa pastdagi ro‘yxatdan tanlang.</Text>
    {camera?<View style={{height:180,borderRadius:16,overflow:"hidden",backgroundColor:navy}}>
      <CameraView style={StyleSheet.absoluteFill} barcodeScannerSettings={{barcodeTypes:["ean13","ean8","upc_a","upc_e","code128","itf14","qr","datamatrix"]}} onBarcodeScanned={({data,type})=>scanned(data,type)} onMountError={()=>{setCamera(false);setMessage("Kamera ochilmadi. Kodni qo‘lda kiriting.")}}/>
      <View pointerEvents="none" style={styles.frame}/></View>:<Btn title="Skanerni ochish" onPress={()=>void openCamera()}/>}
    <View style={styles.card}>
     <View style={styles.row}>{active.photo&&<Image source={{uri:active.photo}} style={{width:80,height:80,borderRadius:10}} resizeMode="contain"/>}<View style={{flex:1}}><Text style={styles.h2}>{active.name}</Text><Text style={styles.caption}>{active.code?"✓ Kod kiritildi":"Kodni skanerlang"}</Text></View></View>
     <Text style={styles.caption}>Shtrix-kod</Text><TextInput style={styles.field} keyboardType="number-pad" value={active.code} onChangeText={manualCode} placeholder="Skanerlang yoki kiriting"/>
     {!!active.code&&<Btn title="Kodni qayta skanerlash" light onPress={()=>{changeRow(selected,{code:""});scanLock.current=false;gate.current.reset()}}/>}
     {known&&<Text style={styles.message}>Omborda mavjud: {known.name} · {known.stock} dona. Kirim ushbu mahsulotga qo‘shiladi. Eski narx va tannarx o‘zgarmaydi.</Text>}
     <Text style={styles.caption}>Sotish narxi (so‘m)</Text><TextInput style={[styles.field,{fontSize:25,fontWeight:"800"}]} keyboardType="number-pad" value={known?String(known.price):active.price} editable={!known} onChangeText={price=>changeRow(selected,{price})} placeholder="0"/>
     <View style={styles.row}><Text style={[styles.caption,{flex:1}]}>Kirim: {active.quantity||"1"} dona · Tannarx: {known?(known.costPending?"noma’lum":known.cost):active.cost||"noma’lum"}</Text><Btn title="Tahrirlash" light onPress={()=>setDetails(!details)}/></View>
     {details&&<>
      <Text style={styles.caption}>Dona soni</Text><TextInput style={styles.field} keyboardType="number-pad" value={active.quantity} onChangeText={quantity=>changeRow(selected,{quantity})}/>
      {!known&&<><Text style={styles.caption}>Kelish narxi</Text><TextInput style={styles.field} keyboardType="number-pad" placeholder="Noma’lum" value={active.cost} onChangeText={cost=>changeRow(selected,{cost})}/>
       <View style={styles.row}><TextInput style={[styles.field,{flex:1}]} keyboardType="number-pad" placeholder="Ustama %" value={markup} onChangeText={setMarkup}/><Btn light title="Hisoblash" onPress={()=>{const c=Number(active.cost),m=Number(markup);if(active.cost&&markup&&Number.isFinite(c)&&Number.isFinite(m)&&m>=0)changeRow(selected,{price:String(Math.round(c*(1+m/100)))})}}/></View></>}
      <View style={styles.row}><TextInput style={[styles.field,{flex:1}]} keyboardType="number-pad" placeholder="Blok soni" value={qtyPacks} onChangeText={setQtyPacks}/><TextInput style={[styles.field,{flex:1}]} keyboardType="number-pad" placeholder="Blokdagi dona" value={packSize} onChangeText={setPackSize}/><Btn light title="×" onPress={()=>{const q=Number(qtyPacks)*Number(packSize);if(Number.isSafeInteger(q)&&q>0)changeRow(selected,{quantity:String(q)})}}/></View>
     </>}
     <Btn title={known?"Mavjud mahsulotga kirim va keyingi":"Saqlash va keyingi mahsulot"} onPress={saveOne}/>
    </View>
    {!!batchMessage&&<Text style={styles.message}>{batchMessage}</Text>}
    {rows.filter(r=>!r.saved).length>1&&rows.filter(r=>!r.saved).every(r=>r.code&&r.price)&&<Btn title="Barcha yangi mahsulotlarni import qilish" onPress={()=>Alert.alert("Importni tasdiqlang","Yangi kodlar omborga qo‘shiladi. Mavjud kodlarni alohida tasdiqlash kerak.",[{text:"Bekor"},{text:"Import",onPress:saveBatch}])}/>}
    <Text style={styles.h2}>Keyingi mahsulotlar</Text>{rows.map((r,i)=><Pressable key={r.id} disabled={r.saved} onPress={()=>select(i)} style={[styles.card,{borderColor:i===selected?green:line}]}><Text style={styles.h2}>{r.saved?"✓ ":""}{r.name}</Text><Text style={styles.caption}>{r.saved?"Saqlandi":r.code||"Skanerlash kutilmoqda"}</Text></Pressable>)}
   </>}
   {step==="done"&&<View style={styles.card}><Text style={styles.title}>✓ Tayyor!</Text><Text style={styles.h2}>{completed} ta mahsulot omborga yozildi.</Text><Text style={styles.caption}>Noma’lum tannarxli mahsulotlar uchun hisobot aniq foyda chiqarmaydi. Uni tahrirlashdan to‘ldiring.</Text><Btn title="Omborga qaytish" onPress={onClose}/></View>}
   </ScrollView></KeyboardAvoidingView>
  </SafeAreaView></SafeAreaProvider>
 </Modal>
}
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:"#F2F6F7"},header:{flexDirection:"row",alignItems:"center",gap:12,padding:16,backgroundColor:navy},brand:{color:"white",fontSize:24,fontWeight:"900",letterSpacing:1},
 body:{padding:15,gap:14,paddingBottom:38},title:{fontSize:28,fontWeight:"900",color:ink},h2:{fontSize:17,fontWeight:"800",color:ink},caption:{fontSize:13,color:muted,lineHeight:19},
 card:{borderRadius:17,backgroundColor:"white",borderWidth:1,borderColor:line,padding:13,gap:9},row:{flexDirection:"row",gap:8,alignItems:"center"},
 btn:{minHeight:44,paddingHorizontal:12,paddingVertical:12,borderRadius:12,justifyContent:"center"},
 field:{borderWidth:1,borderColor:line,borderRadius:10,padding:10,minHeight:46,fontSize:16,color:ink,backgroundColor:"#F9FBFC"},
 message:{padding:12,backgroundColor:"#E2F4ED",color:navy,borderRadius:12,lineHeight:19,fontSize:14},
 frame:{position:"absolute",left:"10%",right:"10%",top:"23%",bottom:"23%",borderWidth:3,borderRadius:12,borderColor:"#60E4AD"}
});
