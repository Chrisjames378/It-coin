import type { Pool } from 'pg';

export type StoatCommandKind = 'help' | 'holder' | 'link';

const userIdPattern = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Durable per-Stoat-user, per-command sliding-window gate.
 * The conditional UPSERT is atomic across worker instances and replicas.
 */
export async function consumeStoatCommandRateLimit(
  pool: Pick<Pool, 'query'>,
  stoatUserId: string,
  command: StoatCommandKind,
  limit = 10,
  windowSeconds = 60,
): Promise<boolean> {
  if (!userIdPattern.test(stoatUserId)) throw new Error('Invalid Stoat user ID.');
  if (!['help', 'holder', 'link'].includes(command)) throw new Error('Invalid Stoat command kind.');
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw new Error('Stoat command limit must be between 1 and 100.');
  }
  if (!Number.isSafeInteger(windowSeconds) || windowSeconds < 5 || windowSeconds > 3600) {
    throw new Error('Stoat command window must be between 5 and 3600 seconds.');
  }

  const result = await pool.query(
    `insert into stoat_command_rate_limits (stoat_user_id, command_kind, window_started_at, request_count)
     values ($1, $2, now(), 1)
     on conflict (stoat_user_id, command_kind) do update
       set window_started_at = case
             when stoat_command_rate_limits.window_started_at <= now() - make_interval(secs => $3)
             then now() else stoat_command_rate_limits.window_started_at end,
           request_count = case
             when stoat_command_rate_limits.window_started_at <= now() - make_interval(secs => $3)
             then 1 else stoat_command_rate_limits.request_count + 1 end
       where stoat_command_rate_limits.window_started_at <= now() - make_interval(secs => $3)
          or stoat_command_rate_limits.request_count < $4
     returning request_count`,
    [stoatUserId, command, windowSeconds, limit],
  );
  return result.rowCount === 1;
}
