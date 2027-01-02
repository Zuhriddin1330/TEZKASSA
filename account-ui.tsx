import {Text, TextInput, LanguageSelector} from "./localized-ui";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { restoreSession } from "./session-restore";
import type { Session } from "@supabase/supabase-js";
import { UIIcon, forest, u } from "./overview-ui";
import {
  supabase,
  client,
  authStorage,
  authStorageKey,
  accessInfo,
  claimStore,
  adminList,
  adminUpdate,
  adminAction,
  teamList,
  cashierActive,
} from "./auth-client";
import {
  type AccountAccess,
  type AdminStore,
  type Member,
  type StoreEntry,
  type StoreGrant,
  accessDeadline,
  uuidValid,
  denyMessage,
} from "./account-types";
const green = "#087F5B",
  ink = "#152A23",
  muted = "#5E7167";
const errText = (e: unknown) =>
  e instanceof Error ? e.message : "Amal bajarilmadi";
export function Action({
  title,
  onPress,
  disabled = false,
  light = false,
  danger = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  light?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        a.action,
        {
          backgroundColor: danger ? "#FBE8E4" : light ? "#E4F2E9" : green,
          opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
        },
      ]}
    >
      <Text
        style={{
          fontWeight: "800",
          fontSize: 15,
          textAlign: "center",
          color: danger ? "#A92E22" : light ? forest : "white",
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
function Field({
  label,
  value,
  onChange,
  secret = false,
  keyboard = "default",
  placeholder = "",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  secret?: boolean;
  keyboard?: "default" | "email-address" | "number-pad";
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={{ gap: 5 }}>
      <Text style={a.label}>{label}</Text>
      <View style={a.fieldRow}>
        <TextInput
          style={a.field}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor="#84928A"
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry={secret && !visible}
          keyboardType={keyboard}
          accessibilityLabel={label}
        />
        {secret && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              visible ? "Parolni yashirish" : "Parolni ko‘rsatish"
            }
            onPress={() => setVisible(!visible)}
            style={{ padding: 9 }}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: green }}>
              {visible ? "Yashir" : "Ko‘rish"}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
function Brand({ subtitle }: { subtitle: string }) {
  return (
    <View style={{ alignItems: "center", gap: 9, paddingVertical: 22 }}>
      <Image
        source={require("./assets/birkassa.png")}
        style={{ width: 80, height: 80, borderRadius: 20 }}
        accessibilityLabel="BIRKASSA logotipi"
      />
      <Text
        style={{
          fontSize: 28,
          fontWeight: "900",
          letterSpacing: 1,
          color: forest,
        }}
      >
        BIRKASSA
      </Text>
      <Text style={{ fontSize: 13, color: muted }}>{subtitle}</Text>
      <LanguageSelector />
    </View>
  );
}
function Message({ message }: { message: string }) {
  return message ? (
    <View style={a.message}>
      <Text style={{ color: "#78542D", fontSize: 13, lineHeight: 19 }}>
        {message}
      </Text>
    </View>
  ) : null;
}
function Screen({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F5F8F5" }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 40 }}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
function Login({
  onLogin,
  busy,
  message,
}: {
  onLogin: (email: string, password: string) => void;
  busy: boolean;
  message: string;
}) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  return (
    <Screen>
      <Brand subtitle="Do‘koningizni xavfsiz boshqaring" />
      <View style={a.panel}>
        <Text style={a.title}>Tizimga kirish</Text>
        <Field
          label="Elektron pochta"
          value={email}
          onChange={setEmail}
          keyboard="email-address"
          placeholder="email@example.com"
        />
        <Field
          label="Parol"
          value={password}
          onChange={setPassword}
          secret
          placeholder="Parolingiz"
        />
        <Message message={message} />
        <Action
          title={busy ? "Kirilmoqda…" : "Kirish"}
          disabled={busy || !email.trim() || !password}
          onPress={() => onLogin(email.trim().toLowerCase(), password)}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            Alert.alert(
              "Parolni tiklash",
              "Do‘kon egasi — BIRKASSA administratoriga, kassir — do‘kon egasiga murojaat qiling. Ular vaqtinchalik parol yaratadi.",
            )
          }
        >
          <Text
            style={{
              color: green,
              textAlign: "center",
              fontWeight: "700",
              padding: 7,
            }}
          >
            Parolni unutdingizmi?
          </Text>
        </Pressable>
      </View>
      <Text style={a.caption}>
        Hisobni BIRKASSA administratori yoki do‘kon egasi yaratadi. Ochiq
        ro‘yxatdan o‘tish yo‘q.
      </Text>
    </Screen>
  );
}
function PasswordChange({
  onDone,
  onLogout,
}: {
  onDone: () => void;
  onLogout: () => void;
}) {
  const [password, setPassword] = useState(""),
    [previous, setPrevious] = useState(""),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const lock = useRef(false);
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      await adminAction({
        action: "change_password",
        password,
        current_password: previous,
      });
      setPrevious("");
      setPassword("");
      setConfirm("");
      Alert.alert("Parol saqlandi", "Yangi parol bilan qayta kiring.");
      onDone();
    } catch (e) {
      setMessage(errText(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Screen>
      <Brand subtitle="Hisob xavfsizligi" />
      <View style={a.panel}>
        <Text style={a.title}>Yangi parol belgilang</Text>
        <Text style={a.caption}>
          Vaqtinchalik parol albatta almashtirilishi kerak. Kamida 12 belgi,
          harf va raqam ishlating.
        </Text>
        <Field
          label="Hozirgi vaqtinchalik parol"
          value={previous}
          onChange={setPrevious}
          secret
        />
        <Field
          label="Yangi parol"
          value={password}
          onChange={setPassword}
          secret
        />
        <Field
          label="Parolni takrorlang"
          value={confirm}
          onChange={setConfirm}
          secret
        />
        <Message message={message} />
        <Action
          title={busy ? "Saqlanmoqda…" : "Parolni saqlash"}
          disabled={
            busy ||
            !previous ||
            previous === password ||
            password.length < 12 ||
            password.length > 72 ||
            !/[A-Za-z]/.test(password) ||
            !/[0-9]/.test(password) ||
            password !== confirm
          }
          onPress={save}
        />
        <Action title="Chiqish" disabled={busy} light onPress={onLogout} />
      </View>
    </Screen>
  );
}
type Credential = { email: string; password: string };
function Credentials({
  value,
  onClose,
}: {
  value: Credential;
  onClose: () => void;
}) {
  return (
    <View
      style={[a.panel, { borderColor: "#8BCBA6", backgroundColor: "#E8F6EC" }]}
    >
      <Text style={a.bold}>Hisob yaratildi · bir martalik parol</Text>
      <Text selectable style={a.text}>
        {value.email}
      </Text>
      <Text
        selectable
        style={{ fontSize: 20, fontWeight: "800", color: forest }}
      >
        {value.password}
      </Text>
      <Text style={a.caption}>
        Faqat hisob egasiga shaxsiy va xavfsiz usulda bering. Birinchi kirishda
        yangi parol belgilaydi. Yopilgach, bu parol qayta ko‘rsatilmaydi.
      </Text>
      <Action title="Yopish" onPress={onClose} />
    </View>
  );
}
export function AdminPanel({
  email,
  onLogout,
}: {
  email: string;
  onLogout: () => void;
}) {
  const [stores, setStores] = useState<AdminStore[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [creating, setCreating] = useState(false),
    [name, setName] = useState(""),
    [owner, setOwner] = useState(""),
    [days, setDays] = useState("30"),
    [credential, setCredential] = useState<Credential>(),
    [selected, setSelected] = useState<string>();
  const lock = useRef(false);
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(errText(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const load = () => run(async () => setStores(await adminList()));
  useEffect(() => {
    void load();
  }, []);
  const current = stores.find((s) => s.id === selected);
  const active = stores.filter(
    (s) => s.active && Date.parse(s.valid_until) > Date.now(),
  ).length;
  function mutate(
    s: AdminStore,
    enabled: boolean | null,
    extend = 0,
    release = false,
  ) {
    void run(async () => {
      await adminUpdate(s.id, enabled, extend, release);
      setStores(await adminList());
    });
  }
  function reset(s: AdminStore, m: Member) {
    Alert.alert(
      "Parolni tiklash",
      m.email + " uchun yangi vaqtinchalik parol yaratiladi.",
      [
        { text: "Bekor", style: "cancel" },
        {
          text: "Tasdiqlash",
          onPress: () =>
            void run(async () => {
              const r = await adminAction({
                action: "reset_password",
                store_id: s.id,
                user_id: m.user_id,
              });
              if (r.email && r.temporary_password)
                setCredential({
                  email: r.email,
                  password: r.temporary_password,
                });
              setStores(await adminList());
            }),
        },
      ],
    );
  }
  return (
    <Screen>
      <View style={a.row}>
        <UIIcon name="settings" size={30} />
        <View style={{ flex: 1 }}>
          <Text style={a.title}>BIRKASSA ADMIN</Text>
          <Text style={a.caption}>{email}</Text>
        </View>
        <Action title="Chiqish" light onPress={onLogout} />
      </View>
      <View style={a.hero}>
        <Text style={{ color: "#CBECDD", fontWeight: "700" }}>
          Do‘konlar boshqaruvi
        </Text>
        <Text style={{ fontSize: 35, fontWeight: "900", color: "white" }}>
          {stores.length} ta
        </Text>
        <Text style={{ color: "white" }}>
          Faol: {active} · Nofaol: {stores.length - active}
        </Text>
      </View>
      <Message message={message} />
      {credential && (
        <Credentials
          value={credential}
          onClose={() => setCredential(undefined)}
        />
      )}
      <Action
        title={creating ? "Formani yopish" : "+ Yangi do‘kon qo‘shish"}
        light={creating}
        disabled={busy}
        onPress={() => setCreating(!creating)}
      />
      {creating && (
        <View style={a.panel}>
          <Text style={a.bold}>Do‘kon va egasi</Text>
          <Field
            label="Do‘kon nomi"
            value={name}
            onChange={setName}
            placeholder="Baraka Market"
          />
          <Field
            label="Egasining haqiqiy emaili"
            value={owner}
            onChange={setOwner}
            keyboard="email-address"
            placeholder="owner@example.com"
          />
          <Field
            label="Faollik muddati (kun)"
            value={days}
            onChange={setDays}
            keyboard="number-pad"
          />
          <Text style={a.caption}>
            Egasining emailini oldindan tekshiring. 1–366 kun. Vaqtinchalik
            parol serverda yaratiladi.
          </Text>
          <Action
            title={busy ? "Yaratilmoqda…" : "Do‘konni yaratish"}
            disabled={
              busy ||
              name.trim().length < 2 ||
              !owner.trim() ||
              !/^\d+$/.test(days) ||
              Number(days) < 1 ||
              Number(days) > 366
            }
            onPress={() =>
              void run(async () => {
                const r = await adminAction({
                  action: "create_store",
                  name,
                  email: owner,
                  days: Number(days),
                });
                if (r.email && r.temporary_password)
                  setCredential({
                    email: r.email,
                    password: r.temporary_password,
                  });
                setName("");
                setOwner("");
                setCreating(false);
                setStores(await adminList());
              })
            }
          />
        </View>
      )}
      <View style={a.row}>
        <Text style={[a.bold, { flex: 1 }]}>Do‘konlar</Text>
        <Action title="Yangilash" light disabled={busy} onPress={load} />
      </View>
      {busy && <ActivityIndicator color={green} />}
      {stores.map((s) => (
        <Pressable
          key={s.id}
          accessibilityRole="button"
          onPress={() => setSelected(selected === s.id ? undefined : s.id)}
          style={a.panel}
        >
          <View style={a.row}>
            <View style={a.iconBg}>
              <UIIcon name="store" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={a.bold}>{s.name}</Text>
              <Text style={a.caption}>
                {s.code} · {s.members.length} xodim
              </Text>
              <Text style={a.caption}>
                Muddati: {new Date(s.valid_until).toLocaleDateString("uz-UZ")}
              </Text>
            </View>
            <Text
              style={{
                color:
                  s.active && Date.parse(s.valid_until) > Date.now()
                    ? green
                    : "#B42318",
                fontWeight: "800",
                fontSize: 12,
              }}
            >
              {s.active && Date.parse(s.valid_until) > Date.now()
                ? "Faol"
                : "Nofaol"}
            </Text>
          </View>
        </Pressable>
      ))}
      {current && (
        <View style={a.panel}>
          <Text style={a.title}>{current.name}</Text>
          <Text style={a.caption}>
            {current.device_bound
              ? "Kassa telefoni biriktirilgan"
              : "Telefon hali biriktirilmagan"}
          </Text>
          <Action
            title={
              current.active
                ? "Hisobni vaqtincha to‘xtatish"
                : "Hisobni faollashtirish"
            }
            danger={current.active}
            disabled={busy}
            onPress={() =>
              Alert.alert(
                "Do‘kon holati",
                current.active
                  ? "Keyingi onlayn tekshiruvda do‘kon kirishi bloklanadi. Ma’lumotlar o‘chmaydi."
                  : "Do‘kon qayta faollashadi.",
                [
                  { text: "Bekor", style: "cancel" },
                  {
                    text: "Tasdiqlash",
                    onPress: () => mutate(current, !current.active),
                  },
                ],
              )
            }
          />
          <Action
            title="+ 30 kun uzaytirish"
            light
            disabled={busy}
            onPress={() => mutate(current, null, 30)}
          />
          <Action
            title="Kassa telefonini bo‘shatish"
            danger
            disabled={busy || !current.device_bound}
            onPress={() =>
              Alert.alert(
                "Eski telefonni almashtirish",
                "Avval eski telefondagi egasi bulutli yoki mahalliy zaxira olganiga ishonch hosil qiling. Bu eski telefon ma’lumotlarini yangi telefonga avtomatik ko‘chirmaydi.",
                [
                  { text: "Bekor", style: "cancel" },
                  {
                    text: "Bo‘shatish",
                    style: "destructive",
                    onPress: () => mutate(current, null, 0, true),
                  },
                ],
              )
            }
          />
          <Text style={a.bold}>Hisoblar</Text>
          {current.members.map((m) => (
            <View key={m.user_id} style={a.separator}>
              <Text style={a.text}>{m.email}</Text>
              <Text style={a.caption}>
                {m.role === "owner" ? "Do‘kon egasi" : "Kassir"} ·{" "}
                {m.active ? "Faol" : "Nofaol"}
                {m.must_change_password ? " · Parol almashtiriladi" : ""}
              </Text>
              {m.role === "owner" && (
                <Action
                  title="Vaqtinchalik parol yaratish"
                  light
                  disabled={busy}
                  onPress={() => reset(current, m)}
                />
              )}
            </View>
          ))}
          <Action title="Yopish" light onPress={() => setSelected(undefined)} />
        </View>
      )}
      {!stores.length && !busy && (
        <Text style={a.caption}>
          Hali do‘kon yo‘q. Yangi do‘kon yaratishdan boshlang.
        </Text>
      )}
      <Text style={a.caption}>
        Bu panel do‘konlarning savdo, tannarx yoki ombor yozuvlarini ko‘rmaydi.
        Obuna va hisoblarni boshqaradi.
      </Text>
    </Screen>
  );
}
export function OwnerTeam({ storeId }: { storeId: string }) {
  const [members, setMembers] = useState<Member[]>([]),
    [email, setEmail] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [credential, setCredential] = useState<Credential>();
  const lock = useRef(false);
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(errText(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    void run(async () => setMembers(await teamList(storeId)));
  }, [storeId]);
  return (
    <>
      <View style={a.panel}>
        <Text style={a.title}>Xodimlar</Text>
        <Text style={a.caption}>
          Kassir hisoblari faqat shu do‘konning biriktirilgan kassa telefonida
          ishlaydi. Tannarx, hisobot va ombor boshqaruvi egada qoladi.
        </Text>
        <Field
          label="Kassir emaili"
          keyboard="email-address"
          value={email}
          onChange={setEmail}
        />
        <Action
          title={busy ? "Bajarilmoqda…" : "+ Kassir qo‘shish"}
          disabled={busy || !email.trim()}
          onPress={() =>
            void run(async () => {
              const r = await adminAction({
                action: "create_cashier",
                store_id: storeId,
                email,
              });
              if (r.email && r.temporary_password)
                setCredential({
                  email: r.email,
                  password: r.temporary_password,
                });
              setEmail("");
              setMembers(await teamList(storeId));
            })
          }
        />
        <Action
          title="Ro‘yxatni yangilash"
          light
          disabled={busy}
          onPress={() =>
            void run(async () => setMembers(await teamList(storeId)))
          }
        />
        <Message message={message} />
      </View>
      {credential && (
        <Credentials
          value={credential}
          onClose={() => setCredential(undefined)}
        />
      )}
      {members.map((m) => (
        <View style={a.panel} key={m.user_id}>
          <Text style={a.bold}>{m.email}</Text>
          <Text style={a.caption}>
            {m.role === "owner" ? "Egasi" : "Kassir"} ·{" "}
            {m.active ? "Faol" : "Nofaol"}
            {m.must_change_password ? " · Parol almashtiriladi" : ""}
          </Text>
          {m.role === "cashier" && (
            <>
              <Action
                title={
                  m.active ? "Kassirni to‘xtatish" : "Kassirni faollashtirish"
                }
                light={!m.active}
                danger={m.active}
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await cashierActive(storeId, m.user_id, !m.active);
                    setMembers(await teamList(storeId));
                  })
                }
              />
              <Action
                title="Vaqtinchalik parol yaratish"
                light
                disabled={busy}
                onPress={() =>
                  Alert.alert(
                    "Parolni tiklash",
                    "Kassir yangi parol bilan kirishi kerak bo‘ladi.",
                    [
                      { text: "Bekor", style: "cancel" },
                      {
                        text: "Tasdiqlash",
                        onPress: () =>
                          void run(async () => {
                            const r = await adminAction({
                              action: "reset_password",
                              store_id: storeId,
                              user_id: m.user_id,
                            });
                            if (r.email && r.temporary_password)
                              setCredential({
                                email: r.email,
                                password: r.temporary_password,
                              });
                            setMembers(await teamList(storeId));
                          }),
                      },
                    ],
                  )
                }
              />
            </>
          )}
        </View>
      ))}
    </>
  );
}

export type StoreSessionProps = {
  grant: StoreGrant;
  email: string;
  offline: boolean;
  onLogout: () => void;
  onSwitch: () => void;
};
export function AuthGateway({
  renderStore,
}: {
  renderStore: (props: StoreSessionProps) => React.ReactNode;
}) {
  const [session, setSession] = useState<Session | null>(null),
    [boot, setBoot] = useState(true),
    [bootError, setBootError] = useState(false),
    [bootRetry, setBootRetry] = useState(0),
    [restoringStore, setRestoringStore] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [access, setAccess] = useState<AccountAccess>(),
    [grant, setGrant] = useState<StoreGrant>(),
    [offline, setOffline] = useState(false),
    [refresh, setRefresh] = useState(0);
  const deadline = useRef(0),
    lock = useRef(false),
    epoch = useRef(0),
    logoutFlag = useRef(false),
    autoRestored = useRef<string | undefined>(undefined);
  const storeKey = (user: string) => "tezkassa-last-store-v12-" + user;
  const uid = session?.user.id;
  useEffect(() => {
    if (!supabase) {
      setBoot(false);
      return;
    }
    let alive = true;
    setBoot(true);
    setBootError(false);
    const auth = supabase.auth;
    const { data: sub } = auth.onAuthStateChange((event, next) => {
      if (!alive || logoutFlag.current || event === "INITIAL_SESSION") return;
      setSession(next);
      if (event === "SIGNED_OUT") {
        epoch.current++;
        autoRestored.current = undefined;
        setGrant(undefined);
        setAccess(undefined);
        setRestoringStore(false);
      }
    });
    // INITIAL_SESSION can report null when refresh has a transient network
    // error. Resolve the explicit result instead of showing the login prematurely.
    void restoreSession(
      () => auth.getSession(),
      () => authStorage.getItem(authStorageKey),
    ).then((result) => {
      if (!alive || logoutFlag.current) return;
      setSession(result.session);
      setBootError(result.retry);
      setBoot(false);
    });
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") supabase?.auth.startAutoRefresh();
      else supabase?.auth.stopAutoRefresh();
    });
    if (AppState.currentState === "active") supabase.auth.startAutoRefresh();
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
      app.remove();
      supabase?.auth.stopAutoRefresh();
    };
  }, [bootRetry]);
  useEffect(() => {
    if (!uid) {
      setAccess(undefined);
      setGrant(undefined);
      return;
    }
    let alive = true;
    setAccess(undefined);
    setBusy(true);
    void accessInfo()
      .then((info) => {
        if (alive) setAccess(info);
      })
      .catch((e) => {
        if (alive) setMessage(errText(e));
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [uid, refresh]);
  async function login(email: string, password: string) {
    if (lock.current) return;
    lock.current = true;
    logoutFlag.current = false;
    setBusy(true);
    setMessage("");
    try {
      const { error, data } = await client().auth.signInWithPassword({
        email,
        password,
      });
      if (error || !data.session)
        throw Error("Email yoki parol noto‘g‘ri, yoki internet mavjud emas.");
      setSession(data.session);
    } catch (e) {
      setMessage(errText(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function logout() {
    if (logoutFlag.current) return;
    lock.current = true;
    setBusy(true);
    logoutFlag.current = true;
    epoch.current++;
    setGrant(undefined);
    setAccess(undefined);
    setSession(null);
    setOffline(false);
    setBootError(false);
    setBoot(false);
    setRestoringStore(false);
    autoRestored.current = undefined;
    setMessage("");
    try {
      if (uid) await authStorage.removeItem(storeKey(uid));
    } catch {}
    try {
      await client().auth.signOut({ scope: "local" });
    } catch {}
    try {
      await authStorage.removeItem(authStorageKey);
    } catch {
      setMessage(
        "Saqlangan sessiyani o‘chirib bo‘lmadi. Qurilma sozlamalarini tekshiring va qayta chiqing.",
      );
      setBootError(true);
      logoutFlag.current = false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function switchStore() {
    epoch.current++;
    setGrant(undefined);
    setOffline(false);
    if (uid) {
      autoRestored.current = uid;
      void authStorage.removeItem(storeKey(uid)).catch(() => {});
    }
    setRefresh((n) => n + 1);
  }
  async function enter(store: StoreEntry, restoring = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    const generation = ++epoch.current;
    try {
      const result = await claimStore(store.id, !restoring);
      if (generation !== epoch.current) return;
      if (!result.allowed) {
        if (uid) await authStorage.removeItem(storeKey(uid)).catch(() => {});
        throw Error(denyMessage(result.reason));
      }
      if (result.id !== store.id || !["owner", "cashier"].includes(result.role))
        throw Error("Server javobi mos emas");
      deadline.current = accessDeadline(result);
      if (deadline.current <= Date.now()) throw Error("Obuna muddati tugagan");
      setOffline(false);
      if (uid)
        await authStorage.setItem(storeKey(uid), store.id).catch(() => {});
      if (generation === epoch.current) setGrant(result);
    } catch (e) {
      if (generation === epoch.current) setMessage(errText(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  // Remember only the selected store ID, scoped to the signed-in user.
  // A cold start still calls tk_access and tk_claim_device; no local bypass.
  useEffect(() => {
    if (
      !uid ||
      !access ||
      access.admin ||
      grant ||
      access.stores.some((s) => s.must_change_password && s.active) ||
      autoRestored.current === uid ||
      lock.current
    )
      return;
    autoRestored.current = uid;
    let live = true;
    const generation = epoch.current;
    setRestoringStore(true);
    void authStorage
      .getItem(storeKey(uid))
      .then(async (saved) => {
        if (
          !live ||
          generation !== epoch.current ||
          !saved ||
          !uuidValid(saved)
        )
          return;
        const store = access.stores.find((s) => s.id === saved && s.active);
        if (store) await enter(store, true);
        else await authStorage.removeItem(storeKey(uid));
      })
      .catch(() => {
        if (live)
          setMessage("Saqlangan do‘konni ochib bo‘lmadi. Do‘konni tanlang.");
      })
      .finally(() => {
        if (live) setRestoringStore(false);
      });
    return () => {
      live = false;
    };
  }, [uid, access]);
  const grantId = grant?.id;
  useEffect(() => {
    if (!grantId || !uid) return;
    let live = true;
    let checking = false;
    const generation = epoch.current;
    const deny = (msg: string) => {
      if (!live || generation !== epoch.current) return;
      epoch.current++;
      setGrant(undefined);
      setOffline(false);
      setMessage(msg);
      setRefresh((n) => n + 1);
    };
    const verify = async () => {
      if (!live || checking) return;
      if (Date.now() >= deadline.current) {
        deny("Kirish huquqini internet orqali qayta tekshiring.");
        return;
      }
      checking = true;
      try {
        const result = await claimStore(grantId, false);
        if (!live || generation !== epoch.current) return;
        if (!result.allowed) {
          void authStorage.removeItem(storeKey(uid)).catch(() => {});
          deny(denyMessage(result.reason));
          return;
        }
        if (result.role !== grant?.role) {
          deny("Kirish huquqi o‘zgargan. Do‘konni qayta tanlang.");
          return;
        }
        deadline.current = accessDeadline(result);
        setOffline(false);
      } catch {
        if (live && generation === epoch.current) setOffline(true);
      } finally {
        checking = false;
      }
    };
    const interval = setInterval(() => void verify(), 60000);
    const expiry = setInterval(() => {
      if (Date.now() >= deadline.current)
        deny("Internetsiz ruxsat vaqti tugadi. Internet bilan qayta kiring.");
    }, 5000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void verify();
    });
    return () => {
      live = false;
      clearInterval(interval);
      clearInterval(expiry);
      sub.remove();
    };
  }, [grantId, uid]);
  const content = !supabase ? (
    <Screen>
      <Brand subtitle="Dastlabki server sozlamasi" />
      <View style={a.panel}>
        <Text style={a.title}>Supabase hali ulanmagan</Text>
        <Text style={a.text}>
          GitHub loyihasidagi .env.example faylini .env qilib nusxalang.
          BIRKASSA loyihasining Project URL va publishable key qiymatini
          kiriting. SQL migratsiyasi va tez-admin Edge Function joylashtirilgach
          Expo serverini qayta ishga tushiring.
        </Text>
        <Text style={a.caption}>
          README.md: 0.9 yo‘riqnomasi. Maxfiy service_role / secret key ilovaga
          kiritilmaydi. Eski do‘kon ma’lumotlari o‘chirilmagan.
        </Text>
      </View>
    </Screen>
  ) : boot ? (
    <Screen>
      <Brand subtitle="Hisob tekshirilmoqda" />
      <ActivityIndicator color={green} size="large" />
    </Screen>
  ) : bootError ? (
    <Screen>
      <Brand subtitle="Saqlangan hisobni tiklash" />
      <View style={a.panel}>
        <Message
          message={
            message ||
            "Internet yoki xavfsiz xotiraga ulanishda muammo. Hisobni qayta tekshiring."
          }
        />
        <Action
          title="Qayta tekshirish"
          onPress={() => {
            logoutFlag.current = false;
            setMessage("");
            setBootRetry((n) => n + 1);
          }}
        />
        <Action
          title="Hisobdan chiqish"
          light
          onPress={logout}
          disabled={busy}
        />
      </View>
    </Screen>
  ) : !session ? (
    <Login busy={busy} message={message} onLogin={login} />
  ) : !access ? (
    <Screen>
      <Brand subtitle="Hisob huquqlari" />
      {busy ? (
        <ActivityIndicator color={green} size="large" />
      ) : (
        <View style={a.panel}>
          <Message message={message || "Huquqlarni tekshirib bo‘lmadi"} />
          <Action
            title="Qayta tekshirish"
            onPress={() => setRefresh((n) => n + 1)}
          />
          <Action title="Chiqish" light onPress={logout} />
        </View>
      )}
    </Screen>
  ) : access.admin ? (
    <AdminPanel
      email={access.email ?? session.user.email ?? ""}
      onLogout={logout}
    />
  ) : access.stores.some((s) => s.must_change_password && s.active) ? (
    <PasswordChange onDone={logout} onLogout={logout} />
  ) : restoringStore && !grant ? (
    <Screen>
      <Brand subtitle="Do‘koningiz ochilmoqda" />
      <ActivityIndicator color={green} size="large" />
    </Screen>
  ) : grant ? (
    renderStore({
      grant,
      email: access.email ?? session.user.email ?? "",
      offline,
      onLogout: logout,
      onSwitch: switchStore,
    })
  ) : (
    <Screen>
      <Brand subtitle="Do‘koningizni tanlang" />
      <Text style={a.caption}>{access.email}</Text>
      <Message message={message} />
      {access.stores.map((s) => (
        <View key={s.id} style={a.panel}>
          <View style={a.row}>
            <View style={a.iconBg}>
              <UIIcon name="store" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={a.bold}>{s.name}</Text>
              <Text style={a.caption}>
                {s.code} · {s.role === "owner" ? "Do‘kon egasi" : "Kassir"}
              </Text>
              <Text style={a.caption}>
                Muddati: {new Date(s.valid_until).toLocaleDateString("uz-UZ")}
              </Text>
            </View>
          </View>
          <Action
            title={
              busy
                ? "Tekshirilmoqda…"
                : !s.active
                  ? "Nofaol"
                  : Date.parse(s.valid_until) <= Date.now()
                    ? "Muddati tugagan"
                    : "Kassaga kirish"
            }
            disabled={
              busy || !s.active || Date.parse(s.valid_until) <= Date.now()
            }
            onPress={() => enter(s)}
          />
        </View>
      ))}
      {!access.stores.length && (
        <View style={a.panel}>
          <Text style={a.bold}>Do‘kon biriktirilmagan</Text>
          <Text style={a.caption}>Administrator bilan bog‘laning.</Text>
        </View>
      )}
      <Action
        title="Huquqlarni yangilash"
        light
        disabled={busy}
        onPress={() => setRefresh((n) => n + 1)}
      />
      <Action title="Chiqish" light onPress={logout} />
      <Text style={a.caption}>
        Birinchi kirish va telefonni biriktirish uchun internet kerak. 0.9 da
        har bir do‘kon uchun bitta faol kassa telefoni.
      </Text>
    </Screen>
  );
  return <SafeAreaProvider>{content}</SafeAreaProvider>;
}
const a = StyleSheet.create({
  panel: {
    backgroundColor: "white",
    borderRadius: 17,
    padding: 15,
    borderWidth: 1,
    borderColor: "#DCE8DE",
    gap: 12,
  },
  title: { fontSize: 23, fontWeight: "900", color: ink },
  bold: { fontSize: 16, fontWeight: "800", color: ink },
  text: { fontSize: 14, color: ink, lineHeight: 21 },
  label: { fontSize: 13, fontWeight: "700", color: ink },
  caption: { fontSize: 12, color: muted, lineHeight: 18 },
  fieldRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAF8",
    borderWidth: 1,
    borderColor: "#D6E3DA",
    borderRadius: 11,
    minHeight: 49,
  },
  field: { flex: 1, padding: 12, fontSize: 15, color: ink, minWidth: 0 },
  action: {
    minHeight: 44,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  iconBg: { backgroundColor: "#DDEFE3", padding: 11, borderRadius: 11 },
  hero: { backgroundColor: forest, borderRadius: 17, padding: 20, gap: 7 },
  message: { backgroundColor: "#FFF2DB", padding: 12, borderRadius: 10 },
  separator: {
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: "#E2E9E3",
    paddingTop: 10,
  },
});
