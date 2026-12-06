interface Session {
  id?: string;
  email?: string;
  confirmedAt?: string;
  anonymous?: boolean;
}

interface VerifiedClaims {
  sub?: string;
  email?: string;
  iss?: string;
  exp?: number;
  aud?: string | string[];
  role?: string;
  is_anonymous?: boolean;
  app_metadata?: { provider?: string };
  amr?: { method?: string }[];
}

// Only call with claims verified by the project's Auth SDK. GoTrue grants the
// email/password authentication method after checking the confirmed account.
export function registeredAccount(session: Session | null, claims: VerifiedClaims | null, issuer: string, now: number): string | null {
  if (!session?.id || !session.email || session.anonymous !== false ||
      !Number.isFinite(Date.parse(session.confirmedAt ?? ''))) return null;
  if (!claims || claims.sub !== session.id || claims.email !== session.email || claims.iss !== issuer ||
      claims.is_anonymous !== false || claims.role !== 'authenticated' ||
      ![claims.aud].flat().includes('authenticated') || claims.app_metadata?.provider !== 'email' ||
      !Array.isArray(claims.amr) || !claims.amr.some(entry => entry?.method === 'password') ||
      typeof claims.exp !== 'number' || !Number.isFinite(claims.exp) || claims.exp * 1000 <= now) return null;
  return session.id;
}

export function latestVerification() {
  let generation = 0;
  return {
    cancel() { generation++; },
    async run<T>(verify: () => Promise<T>): Promise<T | undefined> {
      const ticket = ++generation;
      const result = await verify();
      return ticket === generation ? result : undefined;
    }
  };
}
