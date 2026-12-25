import React, { useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  CheckCircle2,
  Cloud,
  LogOut,
  RefreshCw,
  User,
} from "lucide-react-native";
import { useAuth } from "../storage/store";

export function AccountScreen() {
  const { user, loading, syncing, signIn, signUp, signOut, syncNow } =
    useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    if (!email.trim() || !password) {
      setError("Enter both email and password.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      if (mode === "signin") {
        await signIn(email, password);
        setMessage("Signed in & synced!");
      } else {
        await signUp(email, password);
        setMessage(
          "Account created! Check your email if confirmation is required, or sign in."
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <User size={22} color="#818cf8" />
        <Text style={styles.title}>Account &amp; Sync</Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6366f1" />
        </View>
      ) : user ? (
        <View style={styles.card}>
          <View style={styles.profileRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(user.email ?? "U")[0].toUpperCase()}
              </Text>
            </View>
            <View style={styles.profileMeta}>
              <Text style={styles.email}>{user.email}</Text>
              <View style={styles.syncBadge}>
                <CheckCircle2 size={13} color="#34d399" />
                <Text style={styles.syncText}>
                  Cloud sync active across Web &amp; Android
                </Text>
              </View>
            </View>
          </View>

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
            <LogOut size={16} color="#fca5a5" />
            <Text style={styles.signOutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.card}>
          <View style={styles.cloudBanner}>
            <Cloud size={20} color="#818cf8" />
            <Text style={styles.bannerText}>
              Sign in to sync your Library, read chapters, and page progress
              between Android and Web.
            </Text>
          </View>

          <View style={styles.toggleRow}>
            <TouchableOpacity
              onPress={() => {
                setMode("signin");
                setError(null);
              }}
              style={[styles.tab, mode === "signin" && styles.tabActive]}
            >
              <Text
                style={[
                  styles.tabText,
                  mode === "signin" && styles.tabTextActive,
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
              style={[styles.tab, mode === "signup" && styles.tabActive]}
            >
              <Text
                style={[
                  styles.tabText,
                  mode === "signup" && styles.tabTextActive,
                ]}
              >
                Create Account
              </Text>
            </TouchableOpacity>
          </View>

          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="Email address"
            placeholderTextColor="#71717a"
            style={styles.input}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="Password (min 6 chars)"
            placeholderTextColor="#71717a"
            style={styles.input}
          />

          {error && <Text style={styles.error}>{error}</Text>}
          {message && <Text style={styles.success}>{message}</Text>}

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
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#09090b", padding: 14, gap: 16 },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 4 },
  title: { color: "#ffffff", fontSize: 22, fontWeight: "700" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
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
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#4f46e5",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#ffffff", fontSize: 18, fontWeight: "700" },
  profileMeta: { flex: 1, gap: 3 },
  email: { color: "#ffffff", fontSize: 15, fontWeight: "600" },
  syncBadge: { flexDirection: "row", alignItems: "center", gap: 5 },
  syncText: { color: "#34d399", fontSize: 12 },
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
});