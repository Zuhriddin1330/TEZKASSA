import {Text, TextInput} from "./localized-ui";
import React, { useMemo, useState } from "react";
import {
  View,
  Image,
  Pressable,
  StyleSheet,
  Linking,
  Alert,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { type PhotoView, validatePhoto } from "./photo-store";
import { UIIcon } from "./overview-ui";

export async function chooseProductPhoto(
  mode: "camera" | "gallery",
  maxEdge = 480,
): Promise<string | undefined> {
  if (mode === "camera") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw Error("Kamera ruxsatini bering");
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 0.8,
    allowsEditing: false,
    exif: false,
  };
  const r =
    mode === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (r.canceled) return;
  const a = r.assets[0];
  if (!a?.uri) throw Error("Rasm tanlanmadi");
  // Limit longest edge; short, compressed images keep SQLite backup and product lists lightweight.
  const width = a.width || 480,
    height = a.height || 480;
  const action =
    width >= height
      ? { resize: { width: Math.min(maxEdge, width) } }
      : { resize: { height: Math.min(maxEdge, height) } };
  const out = await ImageManipulator.manipulateAsync(a.uri, [action], {
    format: ImageManipulator.SaveFormat.JPEG,
    compress: 0.72,
    base64: true,
  });
  if (!out.base64) throw Error("Rasmni tayyorlab bo‘lmadi");
  return validatePhoto("data:image/jpeg;base64," + out.base64);
}
export function ProductThumb({
  code,
  revision,
  read,
  size = 58,
  onPress,
}: {
  code: string;
  revision: number;
  read: (code: string) => PhotoView | undefined;
  size?: number;
  onPress?: () => void;
}) {
  const photo = useMemo(() => read(code), [code, revision, read]);
  const [failed, setFailed] = useState("");
  const show = !!photo && failed !== photo.data;
  const body = (
    <View style={[styles.thumb, { width: size, height: size }]}>
      {show && photo ? (
        <Image
          source={{ uri: photo.data }}
          resizeMode="contain"
          style={{ width: size - 6, height: size - 6 }}
          onError={() => setFailed(photo.data)}
        />
      ) : (
        <UIIcon name="box" size={size > 90 ? 44 : 26} color="#6C9280" />
      )}
      {!show && size >= 90 && (
        <Text style={{ fontSize: 11, color: "#62766B" }}>Rasm yo‘q</Text>
      )}
      {show && photo?.source === "off" && (
        <Text style={styles.source}>OFF</Text>
      )}
      {onPress && !show && (
        <View style={styles.add}>
          <Text style={{ color: "white", fontWeight: "900", fontSize: 13 }}>
            +
          </Text>
        </View>
      )}
    </View>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        show ? "Mahsulot rasmini o‘zgartirish" : "Mahsulot rasmini qo‘shish"
      }
      onPress={onPress}
    >
      {body}
    </Pressable>
  ) : (
    body
  );
}
export function PhotoPreview({ photo }: { photo?: PhotoView }) {
  const [broken, setBroken] = useState("");
  return (
    <View style={styles.preview}>
      {photo && broken !== photo.data ? (
        <Image
          source={{ uri: photo.data }}
          style={{ width: "100%", height: 170 }}
          resizeMode="contain"
          onError={() => setBroken(photo.data)}
        />
      ) : (
        <View style={{ alignItems: "center", gap: 6, padding: 25 }}>
          <UIIcon name="box" size={46} color="#6C9280" />
          <Text style={{ color: "#62766B" }}>Mahsulot rasmi yo‘q</Text>
        </View>
      )}
      <Text style={{ fontSize: 12, color: "#466356", textAlign: "center" }}>
        {photo?.source === "off"
          ? "Open Food Facts contributors · CC BY-SA 3.0 · Qadoqqa mosligini tekshiring"
          : photo
            ? "O‘zingiz qo‘shgan rasm"
            : "Kameradan yoki galereyadan haqiqiy rasm qo‘shing"}
      </Text>
      {photo?.source === "off" && photo.url && (
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            Linking.openURL(photo.url!).catch(() =>
              Alert.alert("Havola ochilmadi"),
            )
          }
        >
          <Text
            style={{
              fontSize: 12,
              color: "#087F5B",
              textDecorationLine: "underline",
            }}
          >
            Asl rasm va manba
          </Text>
        </Pressable>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  thumb: {
    borderRadius: 11,
    backgroundColor: "#E8F1EB",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#DDE8E1",
  },
  source: {
    position: "absolute",
    bottom: 1,
    right: 2,
    fontSize: 8,
    color: "white",
    backgroundColor: "#365B4D",
    paddingHorizontal: 3,
    borderRadius: 3,
  },
  add: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 19,
    height: 19,
    borderRadius: 9,
    backgroundColor: "#087F5B",
    alignItems: "center",
    justifyContent: "center",
  },
  preview: {
    borderWidth: 1,
    borderColor: "#DCE6DF",
    backgroundColor: "#F2F7F3",
    borderRadius: 14,
    padding: 10,
    gap: 8,
    alignItems: "center",
  },
});
