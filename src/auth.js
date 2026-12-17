import { reactive } from 'vue';
import { supabase } from './supabase';

// Shared login state for the whole app. Import `auth` in any component.
export const auth = reactive({
  ready: false, // true once the saved session (if any) has been checked
  session: null,
  isAdmin: false
});

async function refreshAdmin() {
  if (!auth.session) {
    auth.isAdmin = false;
    return;
  }
  // The server decides who is an admin (see supabase/accounts.sql)
  const { data, error } = await supabase.rpc('is_admin');
  auth.isAdmin = !error && data === true;
}

supabase.auth.onAuthStateChange((event, session) => {
  auth.session = session;
  if (event === 'TOKEN_REFRESHED') return;
  // Don't call supabase inside this callback directly: it can deadlock.
  setTimeout(async () => {
    await refreshAdmin();
    auth.ready = true;
  }, 0);
});

export function signIn(email, password) {
  return supabase.auth.signInWithPassword({ email, password });
}

export function signUp(email, password) {
  // Where the "Confirm your email" link sends the user back to.
  // This address must also be allowed in Supabase > Authentication > URL Configuration.
  return supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${window.location.origin}/` }
  });
}

export function signOut() {
  return supabase.auth.signOut();
}
