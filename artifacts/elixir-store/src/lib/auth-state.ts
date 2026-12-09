export type AuthSessionRead<TSession> = {
  data: { session: TSession | null };
  error: unknown | null;
};

export async function restoreInitialAuthSession<TSession>(
  readSession: () => Promise<AuthSessionRead<TSession>>,
  shouldApply: () => boolean,
  setSession: (session: TSession | null) => void,
  setError: (error: unknown) => void,
  clearError: () => void,
  finishLoading: () => void,
): Promise<void> {
  try {
    const result = await readSession();
    if (!shouldApply()) return;

    if (result.error) {
      // Preserve a session returned with an error instead of replacing it with
      // a guest state while the auth SDK still reports an active session.
      if (result.data.session) setSession(result.data.session);
      setError(result.error);
      return;
    }

    setSession(result.data.session);
    clearError();
  } catch (error) {
    if (shouldApply()) setError(error);
  } finally {
    if (shouldApply()) finishLoading();
  }
}

export function applyAuthSessionEvent<TSession>(
  session: TSession | null,
  setSession: (session: TSession | null) => void,
  clearError: () => void,
  finishLoading: () => void,
): void {
  setSession(session);
  clearError();
  finishLoading();
}

export function authErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    if (error.code === "over_email_send_rate_limit") {
      return "تجاوز إرسال رسائل تأكيد البريد الحد المسموح حالياً. انتظري قليلاً قبل إعادة المحاولة.";
    }
  }

  if (error instanceof Error && error.message.trim()) return error.message;
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string" &&
    error.message.trim()
  ) {
    return error.message;
  }
  return fallback;
}

export type SignOutResult =
  | { ok: true }
  | { ok: false; error: unknown };

export async function signOutSafely(
  signOut: () => Promise<{ error: unknown | null }>,
  setBusy: (busy: boolean) => void,
): Promise<SignOutResult> {
  setBusy(true);
  try {
    const result = await signOut();
    if (result.error) return { ok: false, error: result.error };
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  } finally {
    setBusy(false);
  }
}
