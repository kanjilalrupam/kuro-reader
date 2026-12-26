import { pageHeaders as asurascans } from "../sources/asurascans";
import { pageHeaders as thunderscans } from "../sources/thunderscans";
import { pageHeaders as weebcentral } from "../sources/weebcentral";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Image, Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RotateCcw, X } from "lucide-react-native";
import { WebView } from "react-native-webview";
import { chapterImageScript, renderedPages } from "../sources/renderedChapter";
import type { PageItem } from "../types";

interface Props {
  url: string;
  sourceId: string;
  onReady: (pages: PageItem[]) => void;
  onCancel: () => void;
}

export function ChapterWebView({ url, sourceId, onReady, onCancel }: Props) {
  const browser = useRef<WebView<{}> | null>(null);
  const closed = useRef(false);
  const closing = useRef(false);
  const previous = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [status, setStatus] = useState("Opening chapter…");
  const [candidate, setCandidate] = useState<PageItem[] | null>(null);
  const [browserOnly, setBrowserOnly] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const script = chapterImageScript(sourceId);
  const check = useCallback(() => browser.current?.injectJavaScript(script), [script]);

  useEffect(() => {
    if (!loaded || candidate || browserOnly) return;
    check();
    const interval = setInterval(check, 600);
    const stop = setTimeout(() => {
      clearInterval(interval);
      setStatus("Read here or tap Open in reader");
    }, 30000);
    return () => { clearInterval(interval); clearTimeout(stop); };
  }, [loaded, check, candidate, browserOnly, attempt]);

  const readInBrowser = useCallback(() => {
    setBrowserOnly(true);
    setCandidate(null);
    setStatus("Read here or retry opening in the reader.");
  }, []);

  useEffect(() => {
    if (!candidate) return;
    const timeout = setTimeout(readInBrowser, 10000);
    return () => clearTimeout(timeout);
  }, [candidate, readInBrowser]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function close() {
    if (closed.current || closing.current) return;
    if (candidate) {
      setStatus("Checking the first page…");
      return;
    }
    if (browserOnly) {
      closed.current = true;
      onCancel();
      return;
    }
    closing.current = true;
    check();
    timer.current = setTimeout(() => {
      if (closed.current) return;
      closed.current = true;
      onCancel();
    }, 700);
  }

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={styles.root}>
        <View style={styles.bar}>
          <TouchableOpacity style={styles.icon} accessibilityLabel="Reload chapter" onPress={() => browser.current?.reload()}>
            <RotateCcw size={19} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.title}>{status}</Text>
          <TouchableOpacity style={styles.icon} accessibilityLabel="Close browser" onPress={close}>
            <X size={22} color="#fff" />
          </TouchableOpacity>
        </View>
        <WebView
          ref={browser}
          source={{ uri: url }}
          style={styles.root}
          onLoadStart={() => {
            previous.current = "";
            setCandidate(null);
            setBrowserOnly(false);
            setLoaded(false);
            setStatus("Opening chapter…");
          }}
          onLoadEnd={() => {
            setLoaded(true);
            setStatus("Complete verification if asked");
          }}
          onMessage={({ nativeEvent }) => {
            if (closed.current || candidate || browserOnly) return;
            const pages = renderedPages(url, nativeEvent.url, nativeEvent.data);
            if (!pages.length) return;
            // Require two matching samples so a partially mounted reader can settle.
            if (!closing.current && previous.current !== nativeEvent.data) {
              previous.current = nativeEvent.data;
              setStatus("Checking chapter pages…");
              return;
            }
            if (timer.current) clearTimeout(timer.current);
            closing.current = false;
            const headers = { asurascans, thunderscans, weebcentral }[sourceId];
            setCandidate(pages.map(page => ({ ...page, headers })));
            setStatus("Opening in reader…");
          }}
        />
        {/* Keep the working browser visible until the native image loader succeeds. */}
        {candidate && (
          <Image
            style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
            source={{ uri: candidate[0].url, headers: candidate[0].headers }}
            onLoad={() => {
              if (closed.current) return;
              closed.current = true;
              onReady(candidate);
            }}
            onError={readInBrowser}
          />
        )}
        <TouchableOpacity disabled={!!candidate} style={styles.open} onPress={() => {
          setBrowserOnly(false);
          setStatus("Checking pages… You can also read here.");
          setAttempt(value => value + 1);
          if (!loaded) check();
        }}>
          <Text style={styles.button}>{candidate ? "Opening…" : "Open in reader"}</Text>
        </TouchableOpacity>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#101016" },
  bar: { flexDirection: "row", alignItems: "center" },
  icon: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, textAlign: "center", color: "#fff", fontSize: 14, fontWeight: "600" },
  open: { minHeight: 48, justifyContent: "center", alignItems: "center", backgroundColor: "#B8A5FF" },
  button: { color: "#20143D", fontSize: 15, fontWeight: "700" },
});
