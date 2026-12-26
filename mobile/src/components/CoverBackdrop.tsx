import React from "react";
import { Image, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

export function CoverBackdrop({ uri, headers }: { uri?: string; headers?: Record<string, string> }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#302851" }]}>
      {uri && <Image source={{ uri, headers }} blurRadius={14} style={StyleSheet.absoluteFill} />}
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="shade" x1="0%" y1="0%" x2="100%" y2="20%">
            <Stop offset="0" stopColor="#151125" stopOpacity={0.38} />
            <Stop offset="0.5" stopColor="#19152C" stopOpacity={0.88} />
            <Stop offset="1" stopColor="#1C1832" stopOpacity={0.96} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#shade)" />
      </Svg>
    </View>
  );
}
