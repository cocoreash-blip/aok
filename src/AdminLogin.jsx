import { useState, useEffect } from "react";
import { supabase } from "./supabaseClient.js";

export default function AdminLogin() {
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [signupOpen, setSignupOpen] = useState(null);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        // Anonymous visitors have no session; the check only needs to run
        // for them, since signed-in non-admins cannot create admins anyway.
        if (data.session) {
          setSignupOpen(false);
          return;
        }
        return supabase
          .rpc("can_signup")
          .then(({ data: allowed, error }) =>
            setSignupOpen(error ? false : Boolean(allowed))
          );
      })
      .catch(() => setSignupOpen(false));
  }, []);

  const isSignIn = mode === "signin";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);

    const credentials = { email: email.trim(), password };

    if (isSignIn) {
      const { error: authError } = await supabase.auth.signInWithPassword(credentials);
      setSubmitting(false);
      if (authError) {
        setError(
          authError.message === "Invalid login credentials"
            ? "Wrong email or password. Please try again."
            : authError.message
        );
      }
      return;
    }

    if (signupOpen !== true) {
      setSubmitting(false);
      setError("Account creation is closed. All admin slots are taken.");
      return;
    }

    const { data, error: authError } = await supabase.auth.signUp(credentials);
    setSubmitting(false);

    if (authError) {
      setError(authError.message);
      return;
    }
    if (!data.session) {
      setNotice("Account created. Sign in with your email and password.");
      setMode("signin");
      setPassword("");
    } else {
      setNotice(
        "Account created. It has no editing rights until the owner adds it as an admin."
      );
      await supabase.auth.signOut();
    }
  };

  const canShowSignup = signupOpen === true;

  return (
    <div className="min-h-screen bg-[#0a0b0d] font-body flex items-center justify-center px-6">
      <div className="w-full max-w-sm bg-[#111315] border border-white/10 rounded-lg p-8">
        <h1 className="font-heading font-700 text-white text-xl uppercase tracking-wide mb-1">
          Admin Panel
        </h1>
        <p className="text-sm text-gray-400 mb-6">
          {isSignIn ? "Sign in to edit your website." : "Create the second admin account."}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-gray-300 mb-2">Email</label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-300 mb-2">Password</label>
            <input
              type="password"
              required
              minLength={6}
              autoComplete={isSignIn ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}
          {notice && <p className="text-sm text-green-400">{notice}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full px-4 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-500 transition-colors disabled:opacity-50"
          >
            {submitting ? "Please wait..." : isSignIn ? "Sign In" : "Create Account"}
          </button>
        </form>

        {canShowSignup && (
          <button
            type="button"
            onClick={() => {
              setMode(isSignIn ? "signup" : "signin");
              setError(null);
              setNotice(null);
            }}
            className="mt-6 w-full text-sm text-gray-400 hover:text-white transition-colors"
          >
            {isSignIn ? "Need an account? Create one" : "Already have an account? Sign in"}
          </button>
        )}
      </div>
    </div>
  );
}
