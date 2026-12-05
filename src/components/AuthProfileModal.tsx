import React, { useEffect, useRef, useState } from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { CheckCircle2, Phone, ShieldCheck, X } from 'lucide-react';
import { DEPARTMENTS, FIELD_LIMITS } from '../lib/constants';
import { auth, googleProvider } from '../lib/firebase';
import { saveUserProfile, type UserProfile } from '../lib/firestore';

interface AuthProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  profile: UserProfile | null;
  defaultDepartmentId: string;
  onProfileSaved: (profile: UserProfile) => void;
  pendingReason?: string | null;
}

export function AuthProfileModal({
  open,
  onClose,
  user,
  profile,
  defaultDepartmentId,
  onProfileSaved,
  pendingReason,
}: AuthProfileModalProps) {
  const [authTab, setAuthTab] = useState<'google' | 'phone'>('google');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Phone OTP state
  const [otpPhone, setOtpPhone] = useState('+91 ');
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  // Student Profile form state
  const [displayName, setDisplayName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [defaultDept, setDefaultDept] = useState(defaultDepartmentId);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setDisplayName(profile?.displayName || user?.displayName || '');
    setPhoneNumber(profile?.phoneNumber || user?.phoneNumber || '');
    setDefaultDept(profile?.defaultDepartment || defaultDepartmentId);
  }, [open, user, profile, defaultDepartmentId]);

  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        recaptchaRef.current.clear();
        recaptchaRef.current = null;
      }
    };
  }, []);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Sign-in window was closed. Please try again.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otpPhone.replace(/\s+/g, '');
    if (!/^\+[0-9]{8,15}$/.test(cleaned)) {
      setErrorMsg('Enter your phone number with country code, e.g. +919876543210.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, 'campusvault-recaptcha', {
          size: 'invisible',
        });
      }
      const result = await signInWithPhoneNumber(auth, cleaned, recaptchaRef.current);
      setConfirmationResult(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed') || msg.includes('auth/configuration-not-found')) {
        setErrorMsg(
          'SMS OTP is not yet enabled in your Firebase Console (Authentication → Sign-in method → Phone). Use Sign in with Google right now and add your phone number in the next step.',
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationResult || otpCode.trim().length < 6) {
      setErrorMsg('Enter the 6-digit verification code sent to your phone.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await confirmationResult.confirm(otpCode.trim());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanName = displayName.trim();
    const cleanPhone = phoneNumber.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!FIELD_LIMITS.phonePattern.test(cleanPhone)) {
      setErrorMsg('Please enter a valid 7 to 20 digit phone number (digits, +, -, spaces).');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      await saveUserProfile({
        uid: user.uid,
        displayName: cleanName,
        email: user.email || '',
        phoneNumber: cleanPhone,
        defaultDepartment: defaultDept,
        isNew: !profile,
      });

      onProfileSaved({
        uid: user.uid,
        displayName: cleanName,
        email: user.email || '',
        phoneNumber: cleanPhone,
        defaultDepartment: defaultDept,
        createdAt: profile?.createdAt || new Date(),
        updatedAt: new Date(),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save student profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="auth-modal-title" className="font-display text-lg font-bold text-slate-900">
            {user ? 'Student Profile' : 'Student Sign In'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {pendingReason && (
            <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
              {pendingReason}
            </p>
          )}

          {errorMsg && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {errorMsg}
            </div>
          )}

          {!user ? (
            <div className="space-y-5">
              {/* Sign-in Method Tabs */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('google');
                    setErrorMsg(null);
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    authTab === 'google'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Google + Phone
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('phone');
                    setErrorMsg(null);
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    authTab === 'phone'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Phone OTP
                </button>
              </div>

              {authTab === 'google' ? (
                <div className="space-y-4">
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Sign in with your Google account, then enter your college phone number and department once to start uploading study files up to 99 MB.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogleSignIn}
                    className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{busy ? 'Opening Google Sign-In...' : 'Continue with Google'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div id="campusvault-recaptcha" />
                  {!confirmationResult ? (
                    <form onSubmit={handleSendOtp} className="space-y-3">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-700">
                          Mobile Number (with country code)
                        </span>
                        <input
                          type="tel"
                          required
                          value={otpPhone}
                          onChange={(e) => setOtpPhone(e.target.value)}
                          placeholder="+91 9876543210"
                          className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <Phone className="w-4 h-4" />
                        <span>{busy ? 'Sending OTP...' : 'Send SMS Verification Code'}</span>
                      </button>
                      <p className="text-xs text-slate-500">
                        Requires Phone authentication enabled in Firebase Console. For instant access right now, use the Google + Phone tab.
                      </p>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="space-y-3">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-700">
                          6-Digit Verification Code
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          placeholder="123456"
                          className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {busy ? 'Verifying...' : 'Verify & Sign In'}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  Signed in as {user.email || user.phoneNumber || user.displayName}
                </span>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Student Name</span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.displayNameMax}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Hemanth Reddy"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">
                  College Phone Number (private, never shown publicly)
                </span>
                <input
                  type="tel"
                  required
                  maxLength={FIELD_LIMITS.phoneMax}
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Your Department</span>
                <select
                  value={defaultDept}
                  onChange={(e) => setDefaultDept(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                >
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.shortName} — {dept.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Saving...' : profile ? 'Update Profile' : 'Save & Continue'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
