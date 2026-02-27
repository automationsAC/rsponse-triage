import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, Session, AuthChangeEvent } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAuthenticated: boolean;
  userOrgId: string | null;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [userOrgId, setUserOrgId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event: AuthChangeEvent, currentSession: Session | null) => {
        console.log('[Auth] Event:', event, 'Has session:', !!currentSession);

        // Handle different auth events
        switch (event) {
          case 'SIGNED_IN':
            setSession(currentSession);
            setUser(currentSession?.user ?? null);
            setIsRefreshing(false);
            // Defer profile fetch to prevent deadlock
            setTimeout(() => {
              if (currentSession?.user) {
                fetchUserProfile(currentSession.user.id);
              }
            }, 0);
            break;

          case 'SIGNED_OUT':
            setSession(null);
            setUser(null);
            setUserOrgId(null);
            setIsRefreshing(false);
            break;

          case 'TOKEN_REFRESHED':
            console.log('[Auth] Token refreshed successfully');
            setSession(currentSession);
            setUser(currentSession?.user ?? null);
            setIsRefreshing(false);
            break;

          case 'USER_UPDATED':
            setUser(currentSession?.user ?? null);
            break;

          case 'INITIAL_SESSION':
            setSession(currentSession);
            setUser(currentSession?.user ?? null);
            if (currentSession?.user) {
              setTimeout(() => {
                fetchUserProfile(currentSession.user.id);
              }, 0);
            }
            break;

          default:
            // For any other event, update session but don't immediately sign out
            // Give token refresh a chance to complete
            if (!currentSession && !isRefreshing) {
              setIsRefreshing(true);
              // Wait 3 seconds before clearing auth state
              // This gives token refresh time to complete
              setTimeout(() => {
                supabase.auth.getSession().then(({ data: { session: freshSession } }) => {
                  if (!freshSession) {
                    console.log('[Auth] No session after grace period, clearing auth state');
                    setSession(null);
                    setUser(null);
                    setUserOrgId(null);
                  } else {
                    console.log('[Auth] Session recovered during grace period');
                    setSession(freshSession);
                    setUser(freshSession.user);
                  }
                  setIsRefreshing(false);
                });
              }, 3000);
            }
        }
      }
    );

    // THEN check for existing session with timeout
    const sessionTimeout = setTimeout(() => {
      console.log('[Auth] Session check timed out, setting loading to false');
      setLoading(false);
    }, 5000);

    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      clearTimeout(sessionTimeout);
      console.log('[Auth] Initial session check:', !!currentSession);
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      
      if (currentSession?.user) {
        fetchUserProfile(currentSession.user.id);
      }
      
      setLoading(false);
    }).catch((error) => {
      clearTimeout(sessionTimeout);
      console.error('[Auth] Error getting session:', error);
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const fetchUserProfile = async (userId: string) => {
    if (!userId) {
      console.warn('[Auth] fetchUserProfile called with empty userId');
      return;
    }
    
    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('organization_id')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.error('[Auth] Error fetching profile:', error);
        return;
      }

      // Profile may not exist yet for new users
      setUserOrgId(profile?.organization_id ?? null);
    } catch (error) {
      console.error('[Auth] Exception fetching profile:', error);
    }
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
      toast.success('Signed out successfully');
    } catch (error: any) {
      toast.error('Error signing out');
      console.error('[Auth] Sign out error:', error);
    }
  };

  const value: AuthContextType = {
    user,
    session,
    loading,
    isAuthenticated: !!session && !!user,
    userOrgId,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
