import '@walletconnect/react-native-compat';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { AppKitButton, AppKitProvider, useAccount, useAppKit, useProvider } from '@reown/appkit-react-native';
import { appKit, appVersion, enabledNetworks, walletProjectIdConfigured } from './AppKitConfig';

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');
const SESSION_KEY = 'itcoin.session.token';
const TARGET_CHAIN_ID = 84532;

type Status = { ok?: boolean; chainId?: number; services?: Record<string, boolean> };
type AuthResponse = { token: string; expiresAt: string; address: string };

function AppContent() {
  const { address, chainId, isConnected } = useAccount();
  const { provider } = useProvider();
  const { disconnect, switchNetwork } = useAppKit();
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authState, setAuthState] = useState<string>('Connect a wallet to authenticate.');
  const [signing, setSigning] = useState(false);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const restoreSession = async () => {
      try {
        const token = await SecureStore.getItemAsync(SESSION_KEY);
        if (!token || cancelled) return;
        setSessionToken(token);
        if (!API_URL) {
          setAuthState('A saved session is on this device but cannot be verified until the API is configured.');
          return;
        }
        const response = await fetch(`${API_URL}/api/auth/me`, {
          headers: { authorization: `Bearer ${token}` },
        });
        if (cancelled) return;
        if (response.status === 401) {
          await SecureStore.deleteItemAsync(SESSION_KEY);
          if (!cancelled) {
            setSessionToken(null);
            setAuthState('Saved session expired or revoked. Sign in again.');
          }
          return;
        }
        if (!response.ok) throw new Error('Saved wallet session could not be verified.');
        const session = await response.json() as { address?: string; expiresAt?: string };
        if (!cancelled) setAuthState(session.address
          ? `Restored session for ${session.address.slice(0, 6)}…${session.address.slice(-4)}.`
          : 'Saved wallet session verified.');
      } catch (reason: unknown) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Unable to restore the wallet session.');
      }
    };
    void restoreSession();
    return () => { cancelled = true; };
  }, []);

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

  useEffect(() => {
    if (!isConnected) {
      if (!sessionToken) setAuthState('Connect a wallet to authenticate.');
      return;
    }
    if (chainId !== String(TARGET_CHAIN_ID)) {
      if (!sessionToken) setAuthState('Unsupported chain. Switch to Base Sepolia before signing.');
      return;
    }
    if (!sessionToken) setAuthState('Wallet connected. Sign the server nonce to create a session.');
  }, [chainId, isConnected, sessionToken]);

  const authenticate = async () => {
    if (!API_URL || !address || !provider || chainId !== String(TARGET_CHAIN_ID)) {
      setError('Wallet, API, and Base Sepolia are required before authentication.');
      return;
    }
    setSigning(true);
    setError(null);
    try {
      const nonceResponse = await fetch(`${API_URL}/api/auth/nonce?address=${encodeURIComponent(address)}`);
      const nonce = await nonceResponse.json() as { nonce?: string; message?: string; error?: string };
      if (!nonceResponse.ok || !nonce.nonce || !nonce.message) throw new Error(nonce.error || 'Unable to obtain an authentication nonce.');
      const signature = await provider.request({ method: 'personal_sign', params: [nonce.message, address] }) as string;
      const verifyResponse = await fetch(`${API_URL}/api/auth/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ address, nonce: nonce.nonce, signature }),
      });
      const session = await verifyResponse.json() as AuthResponse & { error?: string };
      if (!verifyResponse.ok || !session.token) throw new Error(session.error || 'Nonce verification failed.');
      await SecureStore.setItemAsync(SESSION_KEY, session.token);
      setSessionToken(session.token);
      setAuthState(`Authenticated as ${session.address.slice(0, 6)}…${session.address.slice(-4)} until ${new Date(session.expiresAt).toLocaleDateString()}.`);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Wallet authentication failed.');
      setAuthState('Authentication was not completed.');
    } finally {
      setSigning(false);
    }
  };

  const logout = async () => {
    setLoggingOut(true);
    setError(null);
    let revokeError: string | null = null;
    try {
      const token = sessionToken || await SecureStore.getItemAsync(SESSION_KEY);
      if (token && !API_URL) throw new Error('API URL is not configured; server revocation could not be requested.');
      if (token && API_URL) {
        const response = await fetch(`${API_URL}/api/auth/logout`, {
          method: 'POST',
          headers: { authorization: `Bearer ${token}` },
        });
        if (!response.ok && response.status !== 401) {
          const body = await response.json().catch(() => ({})) as { error?: string };
          throw new Error(body.error || 'Server session revocation failed.');
        }
      }
    } catch (reason: unknown) {
      revokeError = reason instanceof Error ? reason.message : 'Server session revocation could not be confirmed.';
    } finally {
      await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
      setSessionToken(null);
      setAuthState('Signed out on this device.');
      setLoggingOut(false);
      if (revokeError) setError(`Local session cleared, but server revocation was not confirmed: ${revokeError}`);
    }
  };

  const openWebApp = () => {
    const webUrl = process.env.EXPO_PUBLIC_WEB_APP_URL;
    if (webUrl) void Linking.openURL(webUrl);
  };

  return <SafeAreaView style={styles.safe}>
    <StatusBar style="light" />
    <View style={styles.container}>
      <Text style={styles.eyebrow}>IT COIN MOBILE · v{appVersion}</Text>
      <Text style={styles.title}>Wallet-first access to the IT Coin platform.</Text>
      <Text style={styles.copy}>The Expo client connects to the shared testnet API for authentication and account services.</Text>
      <View style={styles.card}>
        <Text style={styles.label}>API status</Text>
        {!status && !error && <ActivityIndicator color="#a78bfa" />}
        {status && <Text style={styles.good}>Connected · chain {status.chainId ?? 'unknown'}</Text>}
        {error && <Text style={styles.warn}>{error}</Text>}
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>Wallet connection</Text>
        {!walletProjectIdConfigured ? <Text style={styles.warn}>Add EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID to enable native pairing.</Text> : <>
          <AppKitButton label="Connect wallet" />
          <Text style={styles.copySmall}>{isConnected && address ? `${address.slice(0, 8)}…${address.slice(-6)} · ${chainId || 'unknown chain'}` : 'No wallet connected.'}</Text>
          {isConnected && chainId !== String(TARGET_CHAIN_ID) && <Pressable style={styles.secondaryButton} onPress={() => void switchNetwork('eip155:84532')}><Text style={styles.secondaryText}>Switch to Base Sepolia</Text></Pressable>}
          {isConnected && <Pressable style={styles.button} disabled={signing || chainId !== String(TARGET_CHAIN_ID)} onPress={() => void authenticate()}><Text style={styles.buttonText}>{signing ? 'Waiting for signature…' : 'Sign in with wallet'}</Text></Pressable>}
          {isConnected && <Pressable style={styles.secondaryButton} onPress={() => void disconnect()}><Text style={styles.secondaryText}>Disconnect</Text></Pressable>}
          <Text style={styles.copySmall}>{authState}</Text>
          <Text style={styles.copySmall}>Enabled network: {enabledNetworks[0]?.name || 'Base Sepolia'}. Private keys and seed phrases never enter this app.</Text>
        </>}
        {sessionToken && <Pressable style={styles.secondaryButton} disabled={loggingOut} onPress={() => void logout()}><Text style={styles.secondaryText}>{loggingOut ? 'Signing out…' : 'Sign out and revoke session'}</Text></Pressable>}
      </View>
      {process.env.EXPO_PUBLIC_WEB_APP_URL && <Pressable style={styles.button} onPress={openWebApp}><Text style={styles.buttonText}>Open web app</Text></Pressable>}
    </View>
  </SafeAreaView>;
}

export default function App() {
  if (!appKit) {
    return <AppContentFallback />;
  }
  return <AppKitProvider instance={appKit}><AppContent /></AppKitProvider>;
}

function AppContentFallback() {
  return <SafeAreaView style={styles.safe}><StatusBar style="light" /><View style={styles.container}>
    <Text style={styles.eyebrow}>IT COIN MOBILE</Text>
    <Text style={styles.title}>Native wallet pairing is not configured.</Text>
    <Text style={styles.warn}>Set EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID from the Reown dashboard, then rebuild the app. The project ID is public; backend secrets remain server-only.</Text>
    {process.env.EXPO_PUBLIC_WEB_APP_URL && <Pressable style={styles.button} onPress={() => void Linking.openURL(process.env.EXPO_PUBLIC_WEB_APP_URL!)}><Text style={styles.buttonText}>Open web app</Text></Pressable>}
  </View></SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#090d11' },
  container: { flex: 1, padding: 24, justifyContent: 'center', gap: 16 },
  eyebrow: { color: '#a78bfa', fontSize: 12, letterSpacing: 2, fontWeight: '700' },
  title: { color: '#fff', fontSize: 30, lineHeight: 36, fontWeight: '700' },
  copy: { color: '#94a3b8', fontSize: 15, lineHeight: 23 },
  card: { borderColor: '#27303a', borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  label: { color: '#fff', fontSize: 15, fontWeight: '700' },
  copySmall: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  good: { color: '#86efac', fontSize: 13 },
  warn: { color: '#fbbf24', fontSize: 13, lineHeight: 19 },
  button: { backgroundColor: '#a78bfa', borderRadius: 14, padding: 14, alignItems: 'center' },
  buttonText: { color: '#090d11', fontWeight: '700' },
  secondaryButton: { borderColor: '#475569', borderWidth: 1, borderRadius: 14, padding: 12, alignItems: 'center' },
  secondaryText: { color: '#e2e8f0', fontWeight: '700' },
});
