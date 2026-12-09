import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');
const WALLET_CONNECT_PROJECT_ID = process.env.EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID || '';

type Status = { ok?: boolean; chainId?: number; services?: Record<string, boolean> };

export default function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!API_URL) {
      setError('Set EXPO_PUBLIC_API_URL before using the mobile client.');
      return;
    }
    let cancelled = false;
    fetch(`${API_URL}/api/status`)
      .then(async (response) => {
        const body = await response.json() as Status & { error?: string };
        if (!response.ok) throw new Error(body.error || 'API status unavailable.');
        return body;
      })
      .then((body) => { if (!cancelled) setStatus(body); })
      .catch((reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'API status unavailable.'); });
    return () => { cancelled = true; };
  }, []);

  const openWebApp = () => {
    const webUrl = process.env.EXPO_PUBLIC_WEB_APP_URL;
    if (webUrl) void Linking.openURL(webUrl);
  };

  return <SafeAreaView style={styles.safe}>
    <StatusBar style="light" />
    <View style={styles.container}>
      <Text style={styles.eyebrow}>IT COIN MOBILE</Text>
      <Text style={styles.title}>Wallet-first access to the IT Coin platform.</Text>
      <Text style={styles.copy}>This Expo client shares the production relayer, market data, authentication, PayPal, and automation APIs with the PWA.</Text>
      <View style={styles.card}>
        <Text style={styles.label}>API status</Text>
        {!status && !error && <ActivityIndicator color="#a78bfa" />}
        {status && <Text style={styles.good}>Connected · chain {status.chainId ?? 'unknown'}</Text>}
        {error && <Text style={styles.warn}>{error}</Text>}
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>Wallet connection</Text>
        <Text style={styles.copySmall}>{WALLET_CONNECT_PROJECT_ID ? 'WalletConnect is configured for the native adapter.' : 'Add EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID to enable native wallet pairing.'}</Text>
        <Text style={styles.copySmall}>The mobile wallet adapter must sign the server-issued authentication nonce. Private keys never enter this app.</Text>
      </View>
      {process.env.EXPO_PUBLIC_WEB_APP_URL && <Pressable style={styles.button} onPress={openWebApp}><Text style={styles.buttonText}>Open web app</Text></Pressable>}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#090d11' },
  container: { flex: 1, padding: 24, justifyContent: 'center', gap: 16 },
  eyebrow: { color: '#a78bfa', fontSize: 12, letterSpacing: 2, fontWeight: '700' },
  title: { color: '#fff', fontSize: 30, lineHeight: 36, fontWeight: '700' },
  copy: { color: '#94a3b8', fontSize: 15, lineHeight: 23 },
  card: { borderColor: '#27303a', borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  label: { color: '#fff', fontSize: 15, fontWeight: '700' },
  copySmall: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  good: { color: '#86efac', fontSize: 13 },
  warn: { color: '#fbbf24', fontSize: 13 },
  button: { backgroundColor: '#a78bfa', borderRadius: 14, padding: 14, alignItems: 'center' },
  buttonText: { color: '#090d11', fontWeight: '700' },
});
