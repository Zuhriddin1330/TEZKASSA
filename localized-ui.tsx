import React,{createContext,useContext,useEffect,useState} from "react";
import {Text as NativeText,TextInput as NativeInput,View,Pressable,type TextProps,type TextInputProps} from "react-native";
import * as SecureStore from "expo-secure-store";
import {translate, type Locale} from "./localization";
const C=createContext<{locale:Locale;setLocale:(l:Locale)=>void}>({locale:"uz",setLocale:()=>{}});
export function LanguageProvider({children}:{children:React.ReactNode}){
 const [locale,set]=useState<Locale>("uz");
 useEffect(()=>{let active=true;SecureStore.getItemAsync("birkassa.locale.v13").then(v=>{if(active&&(v==="uz"||v==="uz-Cyrl"||v==="ru"))set(v)}).catch(()=>{});return()=>{active=false}},[]);
 return <C.Provider value={{locale,setLocale:l=>{set(l);SecureStore.setItemAsync("birkassa.locale.v13",l).catch(()=>{})}}}>{children}</C.Provider>;
}
export function Text({children,...props}:TextProps){
 const {locale}=useContext(C);
 const tr=(x:React.ReactNode):React.ReactNode=>typeof x==="string"?translate(x,locale):Array.isArray(x)?x.map(tr):x;
 return <NativeText {...props}>{tr(children)}</NativeText>;
}
export const TextInput=React.forwardRef<React.ComponentRef<typeof NativeInput>,TextInputProps>(function Input(props,ref){
 const {locale}=useContext(C);
 return <NativeInput {...props} ref={ref} placeholder={props.placeholder?translate(props.placeholder,locale):undefined}/>;
});
export function LanguageSelector(){
 const {locale,setLocale}=useContext(C);
 return <View style={{gap:8,paddingVertical:10}}>
 <Text style={{fontWeight:"800",color:"#082A50",fontSize:15}}>Ilova tili</Text>
 <View style={{flexDirection:"row",gap:6,flexWrap:"wrap"}}>
 {([["uz","O‘zbek (lotin)"],["uz-Cyrl","Ўзбек (кирилл)"],["ru","Русский"]] as const).map(([key,label])=><Pressable key={key} accessibilityRole="button" accessibilityState={{selected:locale===key}} onPress={()=>setLocale(key)} style={{padding:10,borderRadius:10,backgroundColor:locale===key?"#082A50":"#E2EAF0"}}><NativeText style={{color:locale===key?"white":"#082A50",fontWeight:"700"}}>{label}</NativeText></Pressable>)}
 </View></View>;
}
