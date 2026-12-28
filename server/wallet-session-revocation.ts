export interface WalletSessionIdentity {
  sub: string;
  jti: string;
}

export type SessionRevocationQuery = (
  sql: string,
  values: unknown[],
) => Promise<{ rowCount: number | null }>;

/**
 * Revokes only the active database session matching both the signed session ID
 * and wallet address. Returns false for an already-revoked or missing session.
 */
export async function revokeWalletSession(
  query: SessionRevocationQuery,
  session: WalletSessionIdentity,
): Promise<boolean> {
  const result = await query(
    'update auth_sessions set revoked_at = now() where session_id = $1 and address = $2 and revoked_at is null returning session_id',
    [session.jti, session.sub.toLowerCase()],
  );
  return Boolean(result.rowCount);
}
