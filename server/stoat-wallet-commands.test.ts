import assert from 'node:assert/strict';
import test from 'node:test';
import { parseStoatWalletCommand, STOAT_WALLET_COMMAND_HELP } from './stoat-wallet-commands.js';

test('parses a checksummed wallet link command', () => {
  assert.deepEqual(parseStoatWalletCommand('!itcoin link 0x1111111111111111111111111111111111111111'), {
    kind: 'link', walletAddress: '0x1111111111111111111111111111111111111111',
  });
});

test('parses help and read-only holder commands', () => {
  assert.deepEqual(parseStoatWalletCommand('!itcoin help'), { kind: 'help' });
  assert.deepEqual(parseStoatWalletCommand('!itcoin holder'), { kind: 'holder-status' });
  assert.match(STOAT_WALLET_COMMAND_HELP, /never requests a seed phrase or private key/i);
});

test('rejects unknown commands, malformed addresses, zero address and oversized input', () => {
  assert.equal(parseStoatWalletCommand('!itcoin admin'), null);
  assert.equal(parseStoatWalletCommand('!itcoin link not-an-address'), null);
  assert.equal(parseStoatWalletCommand('!itcoin link 0x0000000000000000000000000000000000000000'), null);
  assert.equal(parseStoatWalletCommand('x'.repeat(501)), null);
  assert.equal(parseStoatWalletCommand({ content: '!itcoin help' }), null);
});

test('does not accept extra arguments or lookalike prefixes', () => {
  assert.equal(parseStoatWalletCommand('!itcoin link 0x1111111111111111111111111111111111111111 extra'), null);
  assert.equal(parseStoatWalletCommand('!itcoin help please'), null);
  assert.equal(parseStoatWalletCommand('!itcoin\nhelp'), null);
});
