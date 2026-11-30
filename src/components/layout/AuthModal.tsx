"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, KeyRound, Mail, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface ProviderStatus {
  configured: boolean;
  email: boolean;
  google: boolean;
}

export function AuthModal() {
  const { isAuthModalOpen, setIsAuthModalOpen, refreshSession, showToast } = useApp();

  const [tab, setTab] = useState<"otp" | "password">("otp");
  const [pwMode, setPwMode] = useState<"login" | "register">("login");

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+91 98450 00000");
  const [password, setPassword] = useState("");

  // Email OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [resendCooldown, setResendCooldown] = useState(0);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Live provider availability from Supabase /auth/v1/settings
  const [providers, setProviders] = useState<ProviderStatus | null>(null);
  const [googleSetupNotice, setGoogleSetupNotice] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [infoMsg, setInfoMsg] = useState("");

  useEffect(() => {
    if (!isAuthModalOpen) return;
    setGoogleSetupNotice(false);
    setError("");
    let active = true;
    fetch("/api/auth/providers", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setProviders(data);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [isAuthModalOpen]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleGoogleSignIn = async () => {
    setError("");
    setInfoMsg("");
    setGoogleSetupNotice(false);

    // Pre-check live Supabase Auth settings so the user never hits a raw JSON 400 error page
    setGoogleLoading(true);
    try {
      const provRes = await fetch("/api/auth/providers", { cache: "no-store" });
      const provData: ProviderStatus | null = provRes.ok ? await provRes.json() : providers;
      if (provData) setProviders(provData);

      if (provData && !provData.google) {
        setGoogleSetupNotice(true);
        setGoogleLoading(false);
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: { prompt: "select_account" },
        },
      });
      if (oauthErr) {
        if (oauthErr.message.toLowerCase().includes("provider is not enabled")) {
          setGoogleSetupNotice(true);
        } else {
          setError(oauthErr.message);
        }
        setGoogleLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not initiate Google Sign-In.");
      setGoogleLoading(false);
    }
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError("");
    setInfoMsg("");
    const targetEmail = email.trim();
    if (!targetEmail) {
      setError("Please enter your email address.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        email: targetEmail,
        options: {
          shouldCreateUser: true,
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            full_name: name.trim() || targetEmail.split("@")[0],
          },
        },
      });
      if (otpErr) {
        setError(otpErr.message);
        return;
      }
      setOtpSent(true);
      setResendCooldown(60);
      setInfoMsg(
        `Verification email sent to ${targetEmail}. Enter the 6-digit OTP code from your email or click the Magic Link.`
      );
      showToast(`Verification OTP email sent to ${targetEmail}`, "success");
      setTimeout(() => otpRefs.current[0]?.focus(), 120);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification email.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (codeOverride?: string) => {
    const token = codeOverride ?? otpDigits.join("");
    if (token.length < 6) {
      setError("Enter the 6-digit OTP code from your email.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: verifyErr } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token,
        type: "email",
      });
      if (verifyErr) {
        setError(verifyErr.message);
        return;
      }
      await refreshSession();
      showToast("Email verified! Welcome to SwiftBite.", "success");
      setIsAuthModalOpen(false);
      setOtpSent(false);
      setOtpDigits(["", "", "", "", "", ""]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpDigitChange = (index: number, rawVal: string) => {
    const digitsOnly = rawVal.replace(/\D/g, "");
    if (digitsOnly.length > 1) {
      const pasted = digitsOnly.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      pasted.forEach((d, idx) => {
        next[idx] = d;
      });
      setOtpDigits(next);
      if (pasted.length === 6) {
        void handleVerifyOtp(pasted.join(""));
      } else {
        otpRefs.current[Math.min(5, pasted.length)]?.focus();
      }
      return;
    }
    const next = [...otpDigits];
    next[index] = digitsOnly;
    setOtpDigits(next);
    if (digitsOnly && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfoMsg("");
    setSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (pwMode === "login") {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) {
          setError(signInErr.message);
          return;
        }
        await refreshSession();
        showToast("Welcome back to SwiftBite!", "success");
        setIsAuthModalOpen(false);
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              full_name: name.trim() || email.split("@")[0],
              phone,
            },
          },
        });
        if (signUpErr) {
          setError(signUpErr.message);
          return;
        }
        if (data.session) {
          await refreshSession();
          showToast("Account created! Welcome Bonus ₹500 added to SwiftWallet.", "success");
          setIsAuthModalOpen(false);
        } else {
          setInfoMsg(
            `Confirmation email sent to ${email.trim()}. Verify your inbox to activate your account.`
          );
          showToast("Verification email sent!", "success");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3100";

  return (
    <AnimatePresence>
      {isAuthModalOpen ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setIsAuthModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-[#FFF1ED]/80 via-white to-emerald-50/60 px-6 py-4 dark:border-slate-800 dark:from-[#261410] dark:via-slate-900 dark:to-emerald-950/30">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Sign in to SwiftBite</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Instant access via Email OTP, Password, or Google
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(false)}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Close sign in dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[82vh] overflow-y-auto p-6 space-y-5">
              {/* Google Sign-In Button */}
              <div className="space-y-2.5">
                <motion.button
                  whileTap={{ scale: 0.985 }}
                  type="button"
                  disabled={googleLoading}
                  onClick={() => void handleGoogleSignIn()}
                  className="flex w-full items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-800 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
                >
                  <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.03 21.15 7.21 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.03 14.02A7.2 7.2 0 0 1 4.65 12c0-.7.13-1.38.38-2.02V6.84H1.02A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.02 5.16l4.01-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.03 2.85 1.02 6.84l4.01 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
                    />
                  </svg>
                  <span>{googleLoading ? "Connecting to Google..." : "Continue with Google"}</span>
                </motion.button>

                {googleSetupNotice ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                    <div className="flex items-start gap-2 font-bold">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>Google Provider Disabled in Supabase Dashboard</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed opacity-90">
                      To activate 1-tap Google Sign-In publicly: open your Supabase Project →{" "}
                      <strong>Authentication → Providers → Google</strong>, paste your Google Cloud OAuth
                      Client ID & Secret, and add{" "}
                      <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[10px] dark:bg-amber-900">
                        {origin}/auth/callback
                      </code>{" "}
                      to URL Configuration → Redirect URLs. Meanwhile, Email OTP below works immediately.
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="relative flex items-center">
                <div className="grow border-t border-slate-200 dark:border-slate-700" />
                <span className="mx-3 shrink text-[11px] font-bold uppercase text-slate-400">Or continue with email</span>
                <div className="grow border-t border-slate-200 dark:border-slate-700" />
              </div>

              {/* Auth Method Switcher */}
              <div className="grid grid-cols-2 rounded-2xl bg-slate-100 p-1 text-xs font-bold dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setTab("otp");
                    setError("");
                    setInfoMsg("");
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 transition ${
                    tab === "otp"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <Mail className="h-3.5 w-3.5 text-[#FF5A36]" />
                  Email OTP
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab("password");
                    setError("");
                    setInfoMsg("");
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 transition ${
                    tab === "password"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5 text-emerald-600" />
                  Password
                </button>
              </div>

              {/* Alerts */}
              {error ? (
                <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              {infoMsg ? (
                <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{infoMsg}</span>
                </div>
              ) : null}

              {/* TAB 1: Email OTP */}
              {tab === "otp" ? (
                !otpSent ? (
                  <form onSubmit={handleSendOtp} className="space-y-3">
                    <input
                      type="text"
                      placeholder="Full Name (for new accounts)"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Enter your email address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <motion.button
                      whileTap={{ scale: 0.985 }}
                      type="submit"
                      disabled={submitting}
                      className="w-full rounded-2xl bg-[#FF5A36] py-3 text-sm font-extrabold text-white shadow-md shadow-[#FF5A36]/20 transition hover:bg-[#E64827] disabled:opacity-60"
                    >
                      {submitting ? "Sending Verification Email..." : "Send Verification OTP"}
                    </motion.button>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        Enter 6-digit OTP sent to{" "}
                        <strong className="text-slate-900 dark:text-white">{email}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtpDigits(["", "", "", "", "", ""]);
                        }}
                        className="font-bold text-[#FF5A36] hover:underline"
                      >
                        Change
                      </button>
                    </div>

                    <div className="grid grid-cols-6 gap-2">
                      {otpDigits.map((digit, i) => (
                        <input
                          key={i}
                          ref={(el) => {
                            otpRefs.current[i] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={digit}
                          onChange={(e) => handleOtpDigitChange(i, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Backspace" && !digit && i > 0) {
                              otpRefs.current[i - 1]?.focus();
                            }
                          }}
                          className="h-12 w-full rounded-xl border-2 border-slate-200 bg-white text-center font-mono text-lg font-extrabold text-slate-900 outline-none transition focus:border-[#FF5A36] focus:bg-[#FFF1ED]/30 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={resendCooldown > 0 || submitting}
                        onClick={() => void handleSendOtp()}
                        className="text-xs font-bold text-slate-500 hover:text-[#FF5A36] disabled:opacity-50 dark:text-slate-400"
                      >
                        {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}
                      </button>

                      <motion.button
                        whileTap={{ scale: 0.98 }}
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleVerifyOtp()}
                        className="rounded-2xl bg-emerald-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {submitting ? "Verifying..." : "Verify & Continue"}
                      </motion.button>
                    </div>
                  </div>
                )
              ) : (
                /* TAB 2: Email + Password */
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setPwMode("login")}
                      className={`rounded-xl border py-2 ${
                        pwMode === "login"
                          ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                          : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => setPwMode("register")}
                      className={`rounded-xl border py-2 ${
                        pwMode === "register"
                          ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                          : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      }`}
                    >
                      Create Account
                    </button>
                  </div>

                  <form onSubmit={handlePasswordSubmit} className="space-y-3">
                    {pwMode === "register" ? (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          placeholder="Full Name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                        <input
                          type="text"
                          placeholder="Phone (+91...)"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                      </div>
                    ) : null}

                    <input
                      type="email"
                      required
                      placeholder="Email Address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="Password (min 6 characters)"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />

                    <motion.button
                      whileTap={{ scale: 0.985 }}
                      type="submit"
                      disabled={submitting}
                      className="w-full rounded-2xl bg-[#FF5A36] py-3 text-sm font-extrabold text-white shadow-md hover:bg-[#E64827] disabled:opacity-60"
                    >
                      {submitting
                        ? "Please wait..."
                        : pwMode === "login"
                        ? "Sign In"
                        : "Create Account"}
                    </motion.button>
                  </form>
                </div>
              )}

              <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
                By continuing, you accept SwiftBite&apos;s Terms of Service & Privacy Policy.
              </p>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
