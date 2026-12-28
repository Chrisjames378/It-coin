import assert from 'node:assert/strict';
import test from 'node:test';
import { readStoatGatewayRuntimeConfig } from './stoat-gateway-runtime-config.js';

const enabled = {
  STOAT_GATEWAY_ENABLED: 'true',
  STOAT_GATEWAY_URL: 'wss://stoat.chat/events?version=1&format=json',
  STOAT_BOT_TOKEN: 'private-test-token',
  STOAT_BOT_USER_ID: 'bot1',
  STOAT_SERVER_ID: 'server1',
  STOAT_WALLET_LINK_DOMAIN: 'IT-COIN.example',
  STOAT_MINIMUM_HOLDER_BALANCE_BASE_UNITS: '1000000000000000000',
};

test('Stoat gateway is disabled by default and ignores unset credentials', () => {
  assert.equal(readStoatGatewayRuntimeConfig({}), null);
  assert.equal(readStoatGatewayRuntimeConfig({ STOAT_GATEWAY_ENABLED: 'false' }), null);
});

test('enabled Stoat runtime requires all credentials and normalizes domain', () => {
  const config = readStoatGatewayRuntimeConfig(enabled);
  assert.ok(config);
  assert.equal(config.gateway.serverId, 'server1');
  assert.equal(config.walletLinkDomain, 'it-coin.example');
  assert.equal(config.minimumHolderBalanceBaseUnits, '1000000000000000000');
});

test('enabled Stoat runtime rejects missing credentials and invalid thresholds', () => {
  const { STOAT_BOT_TOKEN: _token, ...missingToken } = enabled;
  assert.throws(() => readStoatGatewayRuntimeConfig(missingToken), /STOAT_BOT_TOKEN is required/i);
  assert.throws(() => readStoatGatewayRuntimeConfig({ ...enabled, STOAT_MINIMUM_HOLDER_BALANCE_BASE_UNITS: '0' }), /positive integer/i);
  assert.throws(() => readStoatGatewayRuntimeConfig({ ...enabled, STOAT_MINIMUM_HOLDER_BALANCE_BASE_UNITS: '1.5' }), /positive integer/i);
  assert.throws(() => readStoatGatewayRuntimeConfig({ ...enabled, STOAT_WALLET_LINK_DOMAIN: 'https://evil.example/path' }), /valid hostname/i);
});


test('rejects unsafe gateway destinations before constructing the worker', () => {
  for (const url of [
    'wss://evil.example/events',
    'wss://stoat.chat.evil.example/events',
    'wss://user:pass@stoat.chat/events',
    'wss://stoat.chat:9443/events',
    'wss://stoat.chat/events?token=secret',
    'wss://stoat.chat/events?version=2',
    'ws://stoat.chat/events',
  ]) {
    assert.throws(
      () => readStoatGatewayRuntimeConfig({ ...enabled, STOAT_GATEWAY_URL: url }),
      /canonical Stoat Events WSS endpoint/i,
    );
  }
});
