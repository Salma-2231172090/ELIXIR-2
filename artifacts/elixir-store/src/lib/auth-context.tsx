import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import {
  applyAuthSessionEvent,
  authErrorMessage,
  restoreInitialAuthSession,
} from "./auth-state";

type AuthState = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  authError: string | null;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    let authEventReceived = false;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      authEventReceived = true;
      applyAuthSessionEvent(
        nextSession,
        setSession,
        () => setAuthError(null),
        () => setLoading(false),
      );
    });

    void restoreInitialAuthSession(
      () => supabase.auth.getSession(),
      () => mounted && !authEventReceived,
      setSession,
      (error) => setAuthError(
        authErrorMessage(
          error,
          "تعذّر التحقق من جلسة الدخول. أعيدي تحميل الصفحة للمحاولة.",
        ),
      ),
      () => setAuthError(null),
      () => setLoading(false),
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const value = useMemo(
    () => ({ session, user: session?.user ?? null, loading, authError }),
    [authError, loading, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
