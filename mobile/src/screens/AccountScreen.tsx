import React, { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  Check,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Layers,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Upload,
  User,
} from "lucide-react-native";
import {
  checkPasswordStrength,
  validateEmail,
  validateUsername,
} from "../lib/auth-validation";
import { getAniListOAuthUrl } from "../sources/anilist";
import { ACTIVE_SOURCES_LIST } from "../sources/unified";

import { supabase } from "../lib/supabase";
import { importCsvTrackingData, useAniListAuth, useAuth } from "../storage/store";
import { useTheme } from "../theme";
export function AccountScreen() {
  const { mode: themeMode, colors, toggleTheme } = useTheme();
  const { aniListSession, importing: aniImporting, importAniListNow, disconnectAniList } = useAniListAuth();
  const [aniMsg, setAniMsg] = useState<string | null>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [csvProgress, setCsvProgress] = useState<string | null>(null);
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
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [usernameInput, setUsernameInput] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pwCheck = checkPasswordStrength(password);
  async function handleSubmit() {
    setError(null);
    setMessage(null);
    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    if (mode === "signup") {
      const nameErr = validateUsername(usernameInput);
      if (nameErr) {
        setError(nameErr);
        return;
      }
      if (!pwCheck.valid) {
        setError(
          "Password must be at least 8 characters with uppercase, lowercase, and a number."
        );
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
      if (mode === "signin") {
        await signIn(email, password);
        setPassword("");
        setMessage("Signed in & synced!");
      } else {
        await signUp(email, password, usernameInput);
        setUsernameInput("");
        setPassword("");
        setConfirmPassword("");
        setShowPassword(false);
        setMode("signin");
        setMessage(
          "Account created! Check your email for the confirmation link, then sign in."
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }
  async function handleGoogle() {
    setError(null);
    setMessage(null);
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
  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={[styles.header, { justifyContent: "space-between" }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <User size={22} color="#818cf8" />
          <Text style={[styles.title, { color: colors.text }]}>Account &amp; Sync</Text>
        </View>
        <TouchableOpacity
          onPress={toggleTheme}
          style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" }}
        >
          {themeMode === "dark" ? <Sun size={18} color="#fbbf24" /> : <Moon size={18} color="#4f46e5" />}
        </TouchableOpacity>
      </View>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6366f1" />
        </View>
      ) : user ? (
        <>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.profileRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(username || user.email || "U")[0].toUpperCase()}
              </Text>
            </View>
            <View style={styles.profileMeta}>
              <Text style={[styles.usernameTitle, { color: colors.text }]}>@{username ?? "reader"}</Text>
              <Text style={[styles.email, { color: colors.textMuted }]}>{user.email}</Text>
              <View style={styles.syncBadge}>
                <CheckCircle2 size={13} color="#34d399" />
                <Text style={styles.syncText}>
                  Cloud sync active across Web &amp; Android
                </Text>
              </View>
            </View>
          </View>
          {editingName ? (
            <View style={styles.editRow}>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder="New username (3-20 chars)"
                placeholderTextColor="#71717a"
                style={[styles.input, { flex: 1, height: 38, backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
              />
              <TouchableOpacity
                onPress={() => void handleSaveUsername()}
                style={styles.saveSmallBtn}
              >
                <Text style={styles.saveSmallText}>Save</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setEditingName(false)}
                style={[styles.cancelSmallBtn, { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }]}
              >
                <Text style={[styles.cancelSmallText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={() => {
                setNewName(username ?? "");
                setEditingName(true);
              }}
            >
              <Text style={styles.editLink}>Change username</Text>
            </TouchableOpacity>
          )}
          {error && (
            <View style={{ gap: 6 }}>
              <Text style={[styles.error, { color: themeMode === "dark" ? "#fca5a5" : "#dc2626" }]}>{error}</Text>
              {error.toLowerCase().includes("not confirmed") && email.trim().length > 0 && (
                <TouchableOpacity
                  onPress={async () => {
                    const { error: rErr } = await supabase.auth.resend({ type: "signup", email: email.trim() });
                    if (rErr) setError(rErr.message);
                    else setMessage("Confirmation email resent! Check your inbox.");
                  }}
                >
                  <Text style={styles.editLink}>Resend confirmation email</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
          {message && <Text style={[styles.success, { color: themeMode === "dark" ? "#6ee7b7" : "#059669" }]}>{message}</Text>}
          <TouchableOpacity
            disabled={syncing}
            onPress={() => void syncNow()}
            style={styles.primaryBtn}
          >
            <RefreshCw size={16} color="#ffffff" />
            <Text style={styles.primaryBtnText}>
              {syncing ? "Syncing..." : "Sync Now"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => void signOut()}
            style={styles.signOutBtn}
          >
            <LogOut size={16} color={themeMode === "dark" ? "#fca5a5" : "#dc2626"} />
            <Text style={[styles.signOutText, { color: themeMode === "dark" ? "#fca5a5" : "#dc2626" }]}>Sign Out</Text>
          </TouchableOpacity>
        </View>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.sourcesHeader}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Layers size={18} color="#818cf8" />
              <Text style={[styles.sourcesTitle, { color: colors.text }]}>
                Active Sources &amp; Scanlations
              </Text>
            </View>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{ACTIVE_SOURCES_LIST.length} Active</Text>
            </View>
          </View>
          <Text style={[styles.sourcesSub, { color: colors.textMuted }]}>
            All sources and scanlation groups enabled in unified browse &amp; search:
          </Text>
          <View style={styles.sourcesWrap}>
            {ACTIVE_SOURCES_LIST.map((src) => (
              <View
                key={src.id}
                style={[
                  styles.sourcePill,
                  { backgroundColor: colors.bg, borderColor: colors.border },
                ]}
              >
                <View style={styles.activeDot} />
                <Text style={[styles.sourcePillText, { color: colors.text }]}>
                  {src.name}
                </Text>
              </View>
            ))}
          </View>
        </View>
        </>
      ) : (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.cloudBanner, { backgroundColor: themeMode === "dark" ? "rgba(99,102,241,0.12)" : "rgba(79,70,229,0.08)", borderWidth: 1, borderColor: themeMode === "dark" ? "rgba(99,102,241,0.25)" : "rgba(79,70,229,0.2)" }]}>
            <Cloud size={20} color="#818cf8" />
            <Text style={[styles.bannerText, { color: themeMode === "dark" ? "#c7d2fe" : "#3730a3" }]}>
              Sign in with Google or your KuroReader account to sync your
              Library and progress across Web and Android.
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => void handleGoogle()}
            style={[styles.googleBtn, { borderWidth: 1, borderColor: colors.border }]}
          >
            <Text style={styles.googleG}>G</Text>
            <Text style={styles.googleText}>Continue with Google</Text>
          </TouchableOpacity>
          <View style={styles.dividerRow}>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            <Text style={styles.dividerText}>OR WITH EMAIL</Text>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          </View>
          <View style={[styles.toggleRow, { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }]}>
            <TouchableOpacity
              onPress={() => {
                setMode("signin");
                setError(null);
              }}
              style={[styles.tab, mode === "signin" && { backgroundColor: themeMode === "dark" ? "#27272a" : "#ffffff", borderWidth: themeMode === "light" ? 1 : 0, borderColor: colors.border }]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: colors.textMuted },
                  mode === "signin" && { color: colors.text },
                ]}
              >
                Sign In
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setMode("signup");
                setError(null);
              }}
              style={[styles.tab, mode === "signup" && { backgroundColor: themeMode === "dark" ? "#27272a" : "#ffffff", borderWidth: themeMode === "light" ? 1 : 0, borderColor: colors.border }]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: colors.textMuted },
                  mode === "signup" && { color: colors.text },
                ]}
              >
                Create Account
              </Text>
            </TouchableOpacity>
          </View>
          {mode === "signup" && (
            <TextInput
              value={usernameInput}
              onChangeText={setUsernameInput}
              autoCapitalize="none"
              placeholder="Username (3-20 chars, letters/numbers/_)"
              placeholderTextColor="#71717a"
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
            />
          )}
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="Email address"
            placeholderTextColor="#71717a"
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
          <View style={[styles.pwWrap, { backgroundColor: colors.bg, borderColor: colors.border }]}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              placeholder={
                mode === "signup"
                  ? "Password (8+ chars, upper, lower, number)"
                  : "Password"
              }
              placeholderTextColor="#71717a"
              style={[styles.pwInput, { color: colors.text }]}
            />
            <TouchableOpacity
              onPress={() => setShowPassword((v) => !v)}
              style={styles.eyeBtn}
            >
              {showPassword ? (
                <EyeOff size={18} color="#a1a1aa" />
              ) : (
                <Eye size={18} color="#a1a1aa" />
              )}
            </TouchableOpacity>
          </View>
          {mode === "signup" && (
            <>
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
                placeholder="Confirm password"
                placeholderTextColor="#71717a"
                style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
              />
              <View style={styles.rulesGrid}>
                {(
                  [
                    [pwCheck.minLength, "8+ characters"],
                    [pwCheck.hasUpper, "Uppercase (A-Z)"],
                    [pwCheck.hasLower, "Lowercase (a-z)"],
                    [pwCheck.hasNumber, "Number (0-9)"],
                  ] as Array<[boolean, string]>
                ).map(([ok, label]) => (
                  <View key={label} style={styles.ruleItem}>
                    <Check size={12} color={ok ? "#34d399" : "#71717a"} />
                    <Text
                      style={[styles.ruleText, ok && styles.ruleTextOk]}
                    >
                      {label}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          )}
          {error && (
            <View style={{ gap: 6 }}>
              <Text style={[styles.error, { color: themeMode === "dark" ? "#fca5a5" : "#dc2626" }]}>{error}</Text>
              {error.toLowerCase().includes("not confirmed") && email.trim().length > 0 && (
                <TouchableOpacity
                  onPress={async () => {
                    const { error: rErr } = await supabase.auth.resend({ type: "signup", email: email.trim() });
                    if (rErr) setError(rErr.message);
                    else setMessage("Confirmation email resent! Check your inbox.");
                  }}
                >
                  <Text style={styles.editLink}>Resend confirmation email</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
          {message && <Text style={[styles.success, { color: themeMode === "dark" ? "#6ee7b7" : "#059669" }]}>{message}</Text>}
          <TouchableOpacity
            disabled={submitting}
            onPress={() => void handleSubmit()}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryBtnText}>
              {submitting
                ? "Please wait..."
                : mode === "signin"
                ? "Sign In"
                : "Create Account"}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.sourcesHeader}>
          <Text style={[styles.sourcesTitle, { color: colors.text }]}>
            AniList Tracking
          </Text>
          {aniListSession && (
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>Connected</Text>
            </View>
          )}
        </View>
        {aniListSession ? (
          <View style={{ gap: 10 }}>
            <Text style={[styles.sourcesSub, { color: colors.text }]}>
              Signed in as <Text style={{ fontWeight: "700" }}>{aniListSession.name}</Text> — chapters read are automatically synced to your AniList.
            </Text>
            {aniMsg && <Text style={[styles.success, { color: themeMode === "dark" ? "#6ee7b7" : "#059669" }]}>{aniMsg}</Text>}
            <TouchableOpacity
              disabled={aniImporting}
              onPress={async () => {
                setAniMsg(null);
                const count = await importAniListNow();
                setAniMsg(`Imported ${count} titles into Collection & History!`);
              }}
              style={[styles.primaryBtn, { backgroundColor: "#0284c7" }]}
            >
              <RefreshCw size={15} color="#ffffff" />
              <Text style={styles.primaryBtnText}>
                {aniImporting ? "Importing..." : "Import Collection & History"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void disconnectAniList()}
              style={styles.signOutBtn}
            >
              <Text style={[styles.signOutText, { color: themeMode === "dark" ? "#fca5a5" : "#dc2626" }]}>
                Disconnect AniList
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={[styles.sourcesSub, { color: colors.textMuted }]}>
              Connect your AniList account to automatically sync reading progress and status across your manga &amp; manhwa.
            </Text>
            <TouchableOpacity
              onPress={() => void Linking.openURL(getAniListOAuthUrl("mobile"))}
              style={[styles.primaryBtn, { backgroundColor: "#0284c7" }]}
            >
              <Text style={styles.primaryBtnText}>Connect AniList</Text>
            </TouchableOpacity>
          </View>
        )}
        <TouchableOpacity
          onPress={() => setCsvModalOpen(true)}
          style={[styles.signOutBtn, { backgroundColor: colors.bg, borderColor: colors.border }]}
        >
          <Upload size={15} color="#818cf8" />
          <Text style={[styles.signOutText, { color: colors.text }]}>
            Import CSV (Collection + AniList)
          </Text>
        </TouchableOpacity>
      </View>

      <Modal
        visible={csvModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCsvModalOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" }}>
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              borderTopWidth: 1,
              borderColor: colors.border,
              padding: 18,
              gap: 12,
            }}
          >
            <Text style={[styles.sourcesTitle, { color: colors.text }]}>
              Import CSV to Collection &amp; AniList
            </Text>
            <Text style={[styles.sourcesSub, { color: colors.textMuted }]}>
              Paste your CSV export (title,chapter,folder,url_mal,url_al,url_mu):
            </Text>
            <TextInput
              value={csvText}
              onChangeText={setCsvText}
              multiline
              numberOfLines={6}
              placeholder="Paste CSV text here..."
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  height: 140,
                  textAlignVertical: "top",
                  paddingTop: 10,
                  backgroundColor: colors.bg,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
            {csvProgress && (
              <Text style={[styles.success, { color: "#818cf8" }]}>{csvProgress}</Text>
            )}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity
                onPress={() => setCsvModalOpen(false)}
                style={[styles.cancelSmallBtn, { flex: 1, height: 44, alignItems: "center", backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }]}
              >
                <Text style={[styles.cancelSmallText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={Boolean(csvProgress) || !csvText.trim()}
                onPress={async () => {
                  setCsvProgress("Importing...");
                  try {
                    const res = await importCsvTrackingData(
                      csvText,
                      aniListSession?.token,
                      (done, total) => setCsvProgress(`Importing ${done} / ${total}...`)
                    );
                    setCsvProgress(null);
                    setCsvText("");
                    setCsvModalOpen(false);
                    setAniMsg(
                      `Imported ${res.imported} titles into Collection & History${
                        res.aniListSynced > 0 ? ` & synced ${res.aniListSynced} to AniList!` : "!"
                      }`
                    );
                  } catch (e) {
                    setCsvProgress(null);
                    setError(e instanceof Error ? e.message : "CSV import failed");
                  }
                }}
                style={[styles.primaryBtn, { flex: 2, height: 44, paddingVertical: 0 }]}
              >
                <Text style={styles.primaryBtnText}>
                  {csvProgress ? "Importing..." : "Import CSV"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#09090b" },
  scrollContent: { padding: 14, gap: 16, paddingBottom: 32 },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 4 },
  title: { color: "#ffffff", fontSize: 22, fontWeight: "700" },
  center: { paddingVertical: 60, alignItems: "center" },
  card: {
    backgroundColor: "#18181b",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 16,
    gap: 12,
  },
  cloudBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(99,102,241,0.12)",
    borderRadius: 12,
    padding: 12,
  },
  bannerText: { flex: 1, color: "#c7d2fe", fontSize: 12, lineHeight: 17 },
  googleBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: "#ffffff",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  googleG: { color: "#09090b", fontSize: 17, fontWeight: "800" },
  googleText: { color: "#09090b", fontSize: 14, fontWeight: "700" },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: "#27272a" },
  dividerText: { color: "#71717a", fontSize: 10, fontWeight: "700" },
  toggleRow: {
    flexDirection: "row",
    backgroundColor: "#09090b",
    borderRadius: 10,
    padding: 3,
  },
  tab: { flex: 1, paddingVertical: 8, alignItems: "center", borderRadius: 8 },
  tabActive: { backgroundColor: "#27272a" },
  tabText: { color: "#71717a", fontSize: 13, fontWeight: "600" },
  tabTextActive: { color: "#ffffff" },
  input: {
    height: 44,
    backgroundColor: "#09090b",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#27272a",
    paddingHorizontal: 12,
    color: "#ffffff",
    fontSize: 14,
  },
  pwWrap: {
    height: 44,
    backgroundColor: "#09090b",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#27272a",
    flexDirection: "row",
    alignItems: "center",
  },
  pwInput: {
    flex: 1,
    height: 44,
    paddingHorizontal: 12,
    color: "#ffffff",
    fontSize: 14,
  },
  eyeBtn: { paddingHorizontal: 12 },
  rulesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  ruleItem: {
    width: "47%",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  ruleText: { color: "#71717a", fontSize: 11 },
  ruleTextOk: { color: "#34d399" },
  error: { color: "#fca5a5", fontSize: 12 },
  success: { color: "#6ee7b7", fontSize: 12 },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#4f46e5",
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryBtnText: { color: "#ffffff", fontSize: 14, fontWeight: "700" },
  profileRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#4f46e5",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#ffffff", fontSize: 18, fontWeight: "700" },
  profileMeta: { flex: 1, gap: 2 },
  usernameTitle: { color: "#ffffff", fontSize: 16, fontWeight: "700" },
  email: { color: "#a1a1aa", fontSize: 12 },
  syncBadge: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  syncText: { color: "#34d399", fontSize: 11 },
  editLink: { color: "#818cf8", fontSize: 12, fontWeight: "600" },
  editRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  saveSmallBtn: {
    backgroundColor: "#4f46e5",
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 8,
    justifyContent: "center",
  },
  saveSmallText: { color: "#ffffff", fontSize: 12, fontWeight: "600" },
  cancelSmallBtn: {
    backgroundColor: "#27272a",
    paddingHorizontal: 10,
    height: 38,
    borderRadius: 8,
    justifyContent: "center",
  },
  cancelSmallText: { color: "#d4d4d8", fontSize: 12 },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(239,68,68,0.12)",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.3)",
    paddingVertical: 11,
    borderRadius: 12,
  },
  signOutText: { color: "#fca5a5", fontSize: 13, fontWeight: "600" },
  sourcesHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sourcesTitle: { fontSize: 15, fontWeight: "700" },
  sourcesSub: { fontSize: 12, lineHeight: 17 },
  countBadge: {
    backgroundColor: "rgba(16,185,129,0.14)",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.3)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  countBadgeText: { color: "#10b981", fontSize: 11, fontWeight: "700" },
  sourcesWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  sourcePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  activeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#10b981" },
  sourcePillText: { fontSize: 11, fontWeight: "600" },
});