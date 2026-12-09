const tokenAddress = (import.meta.env.VITE_IT_TOKEN_ADDRESS as string | undefined)?.trim();
const spenderAddress = (import.meta.env.VITE_IT_PERMIT_SPENDER as string | undefined)?.trim();
const relayerUrl = ((import.meta.env.VITE_RELAYER_URL as string | undefined) || '').replace(/\/$/, '');
const tokenName = (import.meta.env.VITE_IT_TOKEN_NAME as string | undefined) || 'IT Coin';
const tokenVersion = (import.meta.env.VITE_IT_TOKEN_VERSION as string | undefined) || '1';

const isAddress = (value?: string): value is `0x${string}` => Boolean(value && /^0x[a-fA-F0-9]{40}$/.test(value));
const padAddress = (value: string) => value.slice(2).toLowerCase().padStart(64, '0');
const parseUnits = (amount: string, decimals: number) => {
  if (!/^\d+(\.\d+)?$/.test(amount)) throw new Error('Enter a valid positive token amount.');
  const [whole, fraction = ''] = amount.split('.');
  if (fraction.length > decimals) throw new Error(`IT Coin supports up to ${decimals} decimal places.`);
  return (BigInt(whole) * 10n ** BigInt(decimals) + BigInt((fraction + '0'.repeat(decimals)).slice(0, decimals) || '0')).toString();
};
const splitSignature = (signature: string) => ({ r: `0x${signature.slice(2, 66)}`, s: `0x${signature.slice(66, 130)}`, v: parseInt(signature.slice(130, 132), 16) });

export async function requestGaslessApproval(owner: string, amountWholeTokens: string) {
  if (!window.ethereum) throw new Error('Connect a browser wallet first.');
  if (!isAddress(tokenAddress) || !isAddress(spenderAddress) || !relayerUrl) throw new Error('Gasless approval is not configured for this deployment.');
  if (!isAddress(owner)) throw new Error('Connected wallet address is invalid.');
  const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' }) as string;
  const chainId = Number.parseInt(chainIdHex, 16);
  const configuredChainId = import.meta.env.VITE_IT_CHAIN_ID as string | undefined;
  if (configuredChainId && chainId !== Number.parseInt(configuredChainId, configuredChainId.startsWith('0x') ? 16 : 10)) throw new Error('Wrong network. Switch to the configured IT Coin network before signing.');
  const decimalsHex = await window.ethereum.request({ method: 'eth_call', params: [{ to: tokenAddress, data: '0x313ce567' }, 'latest'] }) as string;
  const decimals = Number(BigInt(decimalsHex));
  const value = parseUnits(amountWholeTokens, decimals);
  const nonceHex = await window.ethereum.request({ method: 'eth_call', params: [{ to: tokenAddress, data: `0x7ecebe00${padAddress(owner)}` }, 'latest'] }) as string;
  const deadline = Math.floor(Date.now() / 1000) + 600;
  const typedData = { domain: { name: tokenName, version: tokenVersion, chainId, verifyingContract: tokenAddress }, types: { Permit: [
    { name: 'owner', type: 'address' }, { name: 'spender', type: 'address' }, { name: 'value', type: 'uint256' }, { name: 'nonce', type: 'uint256' }, { name: 'deadline', type: 'uint256' },
  ] }, primaryType: 'Permit', message: { owner, spender: spenderAddress, value, nonce: BigInt(nonceHex).toString(), deadline } };
  const signature = await window.ethereum.request({ method: 'eth_signTypedData_v4', params: [owner, JSON.stringify(typedData)] }) as string;
  const { r, s, v } = splitSignature(signature);
  const requestId = crypto.randomUUID();
  const response = await fetch(`${relayerUrl}/api/permit/submit`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-request-id': requestId }, body: JSON.stringify({ requestId, chainId, owner, value, nonce: BigInt(nonceHex).toString(), deadline: String(deadline), v, r, s }) });
  const body = await response.json();
  if (!response.ok && response.status !== 202) throw new Error(body.error || 'Relayer rejected the permit.');
  return { requestId, ...body };
}

export async function getPermitStatus(requestId: string) {
  if (!relayerUrl) throw new Error('Relayer URL is not configured.');
  const response = await fetch(`${relayerUrl}/api/permit/${encodeURIComponent(requestId)}`);
  if (!response.ok) throw new Error('Unable to fetch permit status.');
  return response.json() as Promise<{ request_id: string; status: string; tx_hash?: string; error?: string }>;
}
