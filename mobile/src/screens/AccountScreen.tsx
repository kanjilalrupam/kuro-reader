import React, { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  LogOut,
  Download, BookOpen, Palette, Globe, FileInput, ListChecks,
  RefreshCw,
} from "lucide-react-native";
import {
  checkPasswordStrength,
  validateEmail,
  validateUsername,
} from "../lib/auth-validation";
import { supabase } from "../lib/supabase";
import { getAniListOAuthUrl } from "../sources/anilist";
import { ACTIVE_SOURCES_LIST } from "../sources/unified";
import {
  importCsvTrackingData,
  useAniListAuth,
  useAuth,
  useDownloads,
  useReaderSettings,
} from "../storage/store";
import { useTheme, type AppearancePref } from "../theme";
import type { ReadingMode } from "../types";

interface Props {
  onBack: () => void;
  onOpenDownloads: () => void;
}

export function AccountScreen({ onBack, onOpenDownloads }: Props) {
  const { preference, mode: themeMode, colors, setPreference } = useTheme();
  const {
    user,
    username,
    loading,
    syncing,
    signIn,
    signUp,
    getGoogleOAuthUrl,
    updateUsername,
    signOut,
    syncNow,
  } = useAuth();
  const {
    aniListSession,
    importing: aniImporting,
    importAniListNow,
    disconnectAniList,
  } = useAniListAuth();
  const { list: downloadedList } = useDownloads();
  const { settings, updateSettings } = useReaderSettings();

  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [usernameInput, setUsernameInput] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState("");

  const [sheet, setSheet] = useState<
    null | "anilist" | "csv" | "sources" | "appearance" | "reader"
  >(null);
  const [csvText, setCsvText] = useState("");
  const [csvProgress, setCsvProgress] = useState<string | null>(null);
  const [aniMsg, setAniMsg] = useState<string | null>(null);

  const pwCheck = checkPasswordStrength(password);
  const dlMb = (
    downloadedList.reduce((acc, c) => acc + (c.sizeBytes || 0), 0) /
    (1024 * 1024)
  ).toFixed(1);

  async function handleSubmit() {
    setError(null);
    setMessage(null);
    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    if (authMode === "signup") {
      const nameErr = validateUsername(usernameInput);
      if (nameErr) {
        setError(nameErr);
        return;
      }
      if (!pwCheck.valid) {
        setError("Password needs 8+ chars, upper, lower, and a number.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    } else if (!password) {
      setError("Enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      if (authMode === "signin") {
        await signIn(email, password);
        setPassword("");
        setMessage("Signed in & synced!");
      } else {
        await signUp(email, password, usernameInput);
        setUsernameInput("");
        setPassword("");
        setConfirmPassword("");
        setAuthMode("signin");
        setMessage("Account created! Sign in to sync.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    try {
      const url = await getGoogleOAuthUrl();
      await Linking.openURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Google Sign-In failed");
    }
  }

  async function handleSaveUsername() {
    const err = validateUsername(newName);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    try {
      await updateUsername(newName);
      setEditingName(false);
      setMessage("Username updated!");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update username");
    }
  }

  const prefLabel =
    preference === "system"
      ? "Follow system"
      : preference === "dark"
      ? "Dark"
      : "Light";

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.topTitle, { color: colors.text }]}>
          Account and settings
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : user ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.profileRow}>
              <View style={[styles.avatar, { backgroundColor: colors.accent }]}>
                <Text style={[styles.avatarText, { color: colors.textOnAccent }]}>
                  {(username || user.email || "U")[0].toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.usernameTitle, { color: colors.text }]}>
                  @{username ?? "reader"}
                </Text>
                <Text style={[styles.subText, { color: colors.textSecondary }]}>
                  {user.email}
                </Text>
              </View>
              <TouchableOpacity
                disabled={syncing}
                onPress={() => void syncNow()}
                style={[styles.syncChip, { backgroundColor: colors.accentSoft }]}
              >
                <RefreshCw size={13} color={colors.accent} />
                <Text style={[styles.syncChipText, { color: colors.accent }]}>
                  {syncing ? "Syncing" : "Sync now"}
                </Text>
              </TouchableOpacity>
            </View>

            {editingName ? (
              <View style={styles.editRow}>
                <TextInput
                  value={newName}
                  onChangeText={setNewName}
                  placeholder="New username"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      flex: 1,
                      height: 40,
                      backgroundColor: colors.bg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                <TouchableOpacity
                  onPress={() => void handleSaveUsername()}
                  style={[styles.smallBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={{ color: colors.textOnAccent, fontSize: 12, fontWeight: "700" }}>
                    Save
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setEditingName(false)}
                  style={[styles.smallBtn, { backgroundColor: colors.surfaceAlt }]}
                >
                  <Text style={{ color: colors.text, fontSize: 12 }}>Cancel</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => {
                  setNewName(username ?? "");
                  setEditingName(true);
                }}
              >
                <Text style={{ color: colors.accent, fontSize: 12, fontWeight: "600" }}>
                  Change username
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <TouchableOpacity
              onPress={() => void handleGoogle()}
              style={[
                styles.googleBtn,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.googleG, { color: colors.text }]}>G</Text>
              <Text style={[styles.googleText, { color: colors.text }]}>
                Continue with Google
              </Text>
            </TouchableOpacity>

            <View
              style={[
                styles.toggleRow,
                { backgroundColor: colors.bg, borderColor: colors.border },
              ]}
            >
              {(["signin", "signup"] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => {
                    setAuthMode(m);
                    setError(null);
                  }}
                  style={[
                    styles.tab,
                    authMode === m && { backgroundColor: colors.surface },
                  ]}
                >
                  <Text
                    style={{
                      color: authMode === m ? colors.text : colors.textSecondary,
                      fontSize: 13,
                      fontWeight: "600",
                    }}
                  >
                    {m === "signin" ? "Sign in" : "Create account"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {authMode === "signup" && (
              <TextInput
                value={usernameInput}
                onChangeText={setUsernameInput}
                autoCapitalize="none"
                placeholder="Username"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text },
                ]}
              />
            )}

            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="Email"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text },
              ]}
            />

            <View
              style={[
                styles.pwWrap,
                { backgroundColor: colors.bg, borderColor: colors.border },
              ]}
            >
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                placeholder="Password"
                placeholderTextColor={colors.textMuted}
                style={[styles.pwInput, { color: colors.text }]}
              />
              <TouchableOpacity
                onPress={() => setShowPassword((v) => !v)}
                style={{ paddingHorizontal: 12 }}
              >
                {showPassword ? (
                  <EyeOff size={18} color={colors.textMuted} />
                ) : (
                  <Eye size={18} color={colors.textMuted} />
                )}
              </TouchableOpacity>
            </View>

            {authMode === "signup" && (
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
                placeholder="Confirm password"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text },
                ]}
              />
            )}

            {error && <Text style={{ color: "#f87171", fontSize: 12 }}>{error}</Text>}
            {message && <Text style={{ color: "#34d399", fontSize: 12 }}>{message}</Text>}
            {error && error.toLowerCase().includes("not confirmed") && email.trim().length > 0 && (
              <TouchableOpacity
                onPress={async () => {
                  const { error: rErr } = await supabase.auth.resend({
                    type: "signup",
                    email: email.trim(),
                  });
                  if (rErr) setError(rErr.message);
                  else setMessage("Confirmation email resent!");
                }}
              >
                <Text style={{ color: colors.accent, fontSize: 12, fontWeight: "600" }}>
                  Resend confirmation email
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              disabled={submitting}
              onPress={() => void handleSubmit()}
              style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={[styles.primaryBtnText, { color: colors.textOnAccent }]}>
                {submitting
                  ? "Please wait..."
                  : authMode === "signin"
                  ? "Sign in"
                  : "Create account"}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Settings List */}
        <View
          style={[
            styles.listCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {[
            {
              icon: Download,
              label: "Downloads",
              value: `${dlMb} MB`,
              onPress: onOpenDownloads,
            },
            {
              icon: ListChecks,
              label: "AniList",
              value: aniListSession ? `Connected (${aniListSession.name})` : "Not connected",
              onPress: () => setSheet("anilist"),
            },
            {
              icon: FileInput,
              label: "Import",
              value: "CSV",
              onPress: () => setSheet("csv"),
            },
            {
              icon: Globe,
              label: "Sources",
              value: `${ACTIVE_SOURCES_LIST.length} active`,
              onPress: () => setSheet("sources"),
            },
            {
              icon: Palette,
              label: "Appearance",
              value: prefLabel,
              onPress: () => setSheet("appearance"),
            },
            {
              icon: BookOpen,
              label: "Reader defaults",
              value:
                settings.readingMode === "webtoon"
                  ? "Vertical"
                  : settings.readingMode === "single-rtl"
                  ? "Right-left"
                  : "Left-right",
              onPress: () => setSheet("reader"),
            },
          ].map((item, idx) => (
            <React.Fragment key={item.label}>
              {idx > 0 && (
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
              )}
              <TouchableOpacity onPress={item.onPress} style={styles.listRow}>
                <item.icon size={20} color={colors.accent} />
                <Text style={[styles.listLabel, { color: colors.text }]}>
                  {item.label}
                </Text>
                <Text style={[styles.listValue, { color: colors.textSecondary }]}>
                  {item.value}
                </Text>
                <ChevronRight size={16} color={colors.textMuted} />
              </TouchableOpacity>
            </React.Fragment>
          ))}
        </View>

        {aniMsg && <Text style={{ color: "#34d399", fontSize: 12 }}>{aniMsg}</Text>}

        {user && (
          <TouchableOpacity
            onPress={() => void signOut()}
            style={[
              styles.signOutRow,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <LogOut size={16} color={themeMode === "dark" ? "#fca5a5" : "#dc2626"} />
            <Text
              style={{
                color: themeMode === "dark" ? "#fca5a5" : "#dc2626",
                fontSize: 14,
                fontWeight: "600",
              }}
            >
              Sign out
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* Bottom Sheets */}
      <Modal
        visible={sheet !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setSheet(null)}
          style={styles.backdrop}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[
              styles.sheetBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: colors.border }]} />

            {sheet === "anilist" && (
              <>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>
                  AniList Tracking
                </Text>
                {aniListSession ? (
                  <View style={{ gap: 10 }}>
                    <Text style={[styles.subText, { color: colors.textSecondary }]}>
                      Connected as {aniListSession.name}. Chapters read sync automatically.
                    </Text>
                    <TouchableOpacity
                      disabled={aniImporting}
                      onPress={async () => {
                        const count = await importAniListNow();
                        setAniMsg(`Imported ${count} titles into Library & History!`);
                        setSheet(null);
                      }}
                      style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
                    >
                      <Text style={[styles.primaryBtnText, { color: colors.textOnAccent }]}>
                        {aniImporting ? "Importing..." : "Import AniList to Library & History"}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        void disconnectAniList();
                        setSheet(null);
                      }}
                      style={[styles.secondaryBtn, { borderColor: colors.border }]}
                    >
                      <Text style={{ color: "#f87171", fontWeight: "600" }}>
                        Disconnect AniList
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    onPress={() => {
                      void Linking.openURL(getAniListOAuthUrl("mobile"));
                      setSheet(null);
                    }}
                    style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: colors.textOnAccent }]}>
                      Connect AniList
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            )}

            {sheet === "csv" && (
              <>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>
                  Import CSV
                </Text>
                <Text style={[styles.subText, { color: colors.textSecondary }]}>
                  Paste CSV (title,chapter,folder,url_mal,url_al,url_mu):
                </Text>
                <TextInput
                  value={csvText}
                  onChangeText={setCsvText}
                  multiline
                  placeholder="Paste CSV text..."
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      height: 130,
                      textAlignVertical: "top",
                      paddingTop: 10,
                      backgroundColor: colors.bg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                {csvProgress && (
                  <Text style={{ color: colors.accent, fontSize: 12 }}>{csvProgress}</Text>
                )}
                <TouchableOpacity
                  disabled={Boolean(csvProgress) || !csvText.trim()}
                  onPress={async () => {
                    setCsvProgress("Importing...");
                    try {
                      const res = await importCsvTrackingData(
                        csvText,
                        aniListSession?.token,
                        (d, t) => setCsvProgress(`Importing ${d} / ${t}...`)
                      );
                      setCsvProgress(null);
                      setCsvText("");
                      setSheet(null);
                      setAniMsg(
                        `Imported ${res.imported} titles${
                          res.aniListSynced > 0 ? ` (${res.aniListSynced} synced to AniList)` : ""
                        }`
                      );
                    } catch (e) {
                      setCsvProgress(null);
                      setError(e instanceof Error ? e.message : "CSV import failed");
                    }
                  }}
                  style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={[styles.primaryBtnText, { color: colors.textOnAccent }]}>
                    {csvProgress ?? "Import to Library & AniList"}
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {sheet === "sources" && (
              <>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>
                  Active Sources ({ACTIVE_SOURCES_LIST.length})
                </Text>
                <View style={styles.wrap}>
                  {ACTIVE_SOURCES_LIST.map((s) => (
                    <View
                      key={s.id}
                      style={[
                        styles.pill,
                        { backgroundColor: colors.bg, borderColor: colors.border },
                      ]}
                    >
                      <Text style={{ color: colors.text, fontSize: 12 }}>{s.name}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            {sheet === "appearance" && (
              <>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>
                  Appearance
                </Text>
                {(
                  [
                    ["system", "Follow system"],
                    ["dark", "Dark"],
                    ["light", "Light"],
                  ] as Array<[AppearancePref, string]>
                ).map(([k, label]) => (
                  <TouchableOpacity
                    key={k}
                    onPress={() => {
                      setPreference(k);
                      setSheet(null);
                    }}
                    style={[
                      styles.optionRow,
                      { borderColor: colors.border },
                    ]}
                  >
                    <Text style={{ color: colors.text, fontSize: 15, flex: 1 }}>
                      {label}
                    </Text>
                    {preference === k && <Check size={18} color={colors.accent} />}
                  </TouchableOpacity>
                ))}
              </>
            )}

            {sheet === "reader" && (
              <>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>
                  Reader defaults
                </Text>
                <Text style={[styles.subText, { color: colors.textSecondary }]}>
                  Default reading mode
                </Text>
                <View style={styles.wrap}>
                  {(
                    [
                      ["webtoon", "Vertical"],
                      ["single-rtl", "Right-left"],
                      ["single-ltr", "Left-right"],
                    ] as Array<[ReadingMode, string]>
                  ).map(([k, label]) => {
                    const active = settings.readingMode === k;
                    return (
                      <TouchableOpacity
                        key={k}
                        onPress={() => void updateSettings({ readingMode: k })}
                        style={[
                          styles.pill,
                          {
                            backgroundColor: active ? colors.accent : colors.bg,
                            borderColor: active ? colors.accent : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: active ? colors.textOnAccent : colors.text,
                            fontSize: 13,
                            fontWeight: "600",
                          }}
                        >
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <View style={styles.prefRow}>
                  <Text style={{ color: colors.text, fontSize: 14 }}>
                    True black background (OLED)
                  </Text>
                  <Switch
                    value={Boolean(settings.oledBlack)}
                    onValueChange={(v) => void updateSettings({ oledBlack: v })}
                    trackColor={{ true: colors.accent, false: colors.surfaceAlt }}
                  />
                </View>
              </>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: { width: 40, height: 40, justifyContent: "center" },
  topTitle: { letterSpacing: -0.5, fontSize: 23, fontWeight: "700" },
  scroll: { padding: 16, gap: 16, paddingBottom: 32 },
  center: { paddingVertical: 40, alignItems: "center" },
  card: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 12 },
  profileRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 18, fontWeight: "700" },
  usernameTitle: { fontSize: 20, fontWeight: "700" },
  subText: { fontSize: 13 },
  syncChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  syncChipText: { fontSize: 12, fontWeight: "700" },
  editRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  smallBtn: {
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 10,
    justifyContent: "center",
  },
  googleBtn: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  googleG: { fontSize: 17, fontWeight: "800" },
  googleText: { fontSize: 14, fontWeight: "600" },
  toggleRow: {
    flexDirection: "row",
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
  },
  tab: { flex: 1, paddingVertical: 8, alignItems: "center", borderRadius: 8 },
  input: {
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  pwWrap: {
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  pwInput: { flex: 1, height: 48, paddingHorizontal: 12, fontSize: 14 },
  primaryBtn: {
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { fontSize: 14, fontWeight: "700" },
  secondaryBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listCard: { borderRadius: 22, borderWidth: 1, overflow: "hidden" },
  listRow: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 10,
  },
  listLabel: { flex: 1, fontSize: 15, fontWeight: "500" },
  listValue: { maxWidth: "44%", fontSize: 13 },
  divider: { height: 1, marginLeft: 46 },
  signOutRow: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheetBox: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 18,
    paddingBottom: 28,
    gap: 12,
  },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: "center" },
  sheetTitle: { fontSize: 18, fontWeight: "700" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
  },
});