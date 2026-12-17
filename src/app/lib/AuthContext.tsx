import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { api } from "./api";
import { supabase } from "./supabaseClient";
import { clearDemoChanges } from "./demo";

interface Profile {
  id: string;
  name: string;
  email: string;
  photoUrl?: string;
  undertone?: string;
  season?: string;
  skinTone?: string;
  palette?: { name: string; hex: string }[];
  avoidColours?: { name: string; hex: string }[];
  measurements?: Record<string, string>;
  sizes?: Record<string, string>;
  bodyShape?: string;
  styleAdvice?: string;
}

interface AuthContextType {
  token: string | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<string>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  token: null,
  profile: null,
  loading: true,
  signIn: async () => "",
  signOut: async () => {},
  refreshProfile: async () => {},
});

async function syncSession(session: { access_token: string; refresh_token: string } | null) {
  if (session) {
    await supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
    return session.access_token;
  }
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = async (tok?: string) => {
    const t = tok ?? token;
    if (!t) return;
    try {
      const { profile: p } = await api.getProfile(t);
      setProfile(p);
    } catch (e) {
      console.log("Refresh profile error:", e);
    }
  };

  const bootstrapIfNeeded = async (accessToken: string) => {
    try {
      await api.bootstrapProfile(accessToken);
    } catch (e) {
      console.log("Bootstrap profile error:", e);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const initSession = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (cancelled) return;

        if (session?.access_token) {
          setToken(session.access_token);
          // Do not block the splash screen on edge-function network calls.
          void bootstrapIfNeeded(session.access_token).then(() =>
            refreshProfile(session.access_token),
          );
        }
      } catch (e) {
        console.log("Session init error:", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void initSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      const t = session?.access_token ?? null;
      setToken(t);
      if (t) {
        if (event === "SIGNED_IN") {
          await bootstrapIfNeeded(t);
        }
        await refreshProfile(t);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const { session } = await api.signin(email, password);
    await syncSession(session);
    setToken(session.access_token);
    await bootstrapIfNeeded(session.access_token);
    await refreshProfile(session.access_token);
    return session.access_token;
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    clearDemoChanges();
    setToken(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        profile,
        loading,
        signIn,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
