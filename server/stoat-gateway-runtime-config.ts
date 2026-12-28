export interface StoatGatewayRuntimeConfig {
  gateway: {
    url: string;
    token: string;
    botUserId: string;
    serverId: string;
  };
  walletLinkDomain: string;
  minimumHolderBalanceBaseUnits: string;
}

/**
 * Stoat remains disabled unless the owner explicitly opts in. All credentials
 * and identity values are required only after that opt-in.
 */
export function readStoatGatewayRuntimeConfig(
  env: Record<string, string | undefined>,
): StoatGatewayRuntimeConfig | null {
  if (env.STOAT_GATEWAY_ENABLED !== 'true') return null;

  const required = (name: string): string => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`${name} is required when STOAT_GATEWAY_ENABLED=true.`);
    return value;
  };

  const minimum = required('STOAT_MINIMUM_HOLDER_BALANCE_BASE_UNITS');
  if (!/^\d+$/.test(minimum) || BigInt(minimum) <= 0n) {
    throw new Error('STOAT_MINIMUM_HOLDER_BALANCE_BASE_UNITS must be a positive integer.');
  }

  const walletLinkDomain = required('STOAT_WALLET_LINK_DOMAIN').toLowerCase();
  if (walletLinkDomain.length > 253 || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(walletLinkDomain)) {
    throw new Error('STOAT_WALLET_LINK_DOMAIN must be a valid hostname.');
  }

  return {
    gateway: {
      url: required('STOAT_GATEWAY_URL'),
      token: required('STOAT_BOT_TOKEN'),
      botUserId: required('STOAT_BOT_USER_ID'),
      serverId: required('STOAT_SERVER_ID'),
    },
    walletLinkDomain,
    minimumHolderBalanceBaseUnits: minimum,
  };
}
