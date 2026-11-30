import React, { useState } from 'react';
import { Mail, Lock, User, Eye, EyeOff, LogIn, UserPlus, AlertCircle, CheckCircle2, Sun, Moon } from 'lucide-react';

interface AuthScreenProps {
  isDark: boolean;
  onToggleDark: () => void;
  onSuccess: (userData: any, showOnboarding?: boolean) => void;
  onSuspended: (data: {
      statusToken: string;
      suspensionEndsAt: string;
      serverTimeUtc: string;
  }) => void;
}

export function AuthScreen({ isDark, onToggleDark, onSuccess, onSuspended }: AuthScreenProps) {
  const [isLogin, setIsLogin] = useState(true);
  // PICABILITY_LEGAL_CONSENT_V1
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    dateOfBirth: ''
  });

    const validateEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    const passwordRequirements = [
        {
            label: 'At least 8 characters',
            met: formData.password.length >= 8
        },
        {
            label: 'One uppercase letter',
            met: /[A-Z]/.test(formData.password)
        },
        {
            label: 'One lowercase letter',
            met: /[a-z]/.test(formData.password)
        },
        {
            label: 'One number',
            met: /\d/.test(formData.password)
        },
        {
            label: 'One special character',
            met: /[^A-Za-z0-9]/.test(formData.password)
        }
    ];

    const passwordIsValid =
        passwordRequirements.every(
            requirement =>
                requirement.met
        );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

      if (!isLogin && !validateEmail(formData.email)) {
          setError('Please enter a valid email address.');
          return;
      }
      if (
          !isLogin &&
          !passwordIsValid
      ) {
          setError(
              'Please complete every password requirement.'
          );

          return;
      }

      if (
          isLogin &&
          !formData.password
      ) {
          setError(
              'Password is required.'
          );

          return;
      }

    if (!isLogin && !acceptedTerms) {
      setError('Please agree to the Terms of Service and acknowledge the Privacy Policy.');
      return;
    }

    setLoading(true);

    try {
      // The keys here match the property names in your RegisterDto.cs and LoginDto.cs
      const authData = isLogin
        ? {
            Email: formData.email,
            Password: formData.password
          }
        : {
            Username: formData.username,
            Email: formData.email,
            Password: formData.password,
            DateOfBirth: formData.dateOfBirth || null,
            AcceptedTerms: acceptedTerms,
            TermsVersion: '2026-11-24'
          };

      // Match the port found in your Backend's launchSettings.json
      // const BASE_URL = 'http://localhost:5232';
      const BASE_URL = 'https://kbk-picability-backend.onrender.com';
      const endpoint = isLogin ? `${BASE_URL}/api/auth/login` : `${BASE_URL}/api/auth/register`;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(authData),
      });

      const result = await response.json();

      if (
          isLogin &&
          response.status === 403 &&
          result.code === 'ACCOUNT_SUSPENDED' &&
          typeof result.statusToken === 'string' &&
          Number.isFinite(Date.parse(result.suspensionEndsAt)) &&
          Number.isFinite(Date.parse(result.serverTimeUtc))
      ) {
          onSuspended(result);
          return;
      }

        if (response.ok) {
            setSuccess(
                isLogin
                    ? 'Welcome back!'
                    : 'Account created!'
            );

            window.setTimeout(() => {
                onSuccess(
                    result,
                    !isLogin
                );
            }, 600);
        } else {
        // Identity sometimes returns an array of error objects
        const errorMsg = Array.isArray(result)
          ? result[0].description
          : result.message || 'Authentication failed.';
        setError(errorMsg);
      }
    } catch (err) {
      setError('Server connection issue. Please ensure the Backend is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`min-h-screen p-6 transition-colors duration-300 flex flex-col ${
      isDark ? 'bg-gradient-to-br from-slate-900 to-slate-800' : 'bg-gradient-to-br from-slate-50 to-slate-100'
    }`}>

      <div className="flex items-center justify-between mb-8">
        <div className="w-12 h-12" />
        <h1 className={`text-2xl font-semibold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
          {isLogin ? 'Welcome Back' : 'Join Us'}
        </h1>
        <button
          onClick={onToggleDark}
          className={`flex items-center justify-center w-12 h-12 rounded-2xl shadow-sm hover:shadow-md transition-all duration-200 ${
            isDark ? 'bg-slate-800' : 'bg-white'
          }`}
        >
          {isDark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-slate-600" />}
        </button>
      </div>

      <div className="max-w-md mx-auto w-full">
        <div className={`rounded-3xl p-8 shadow-xl transition-all duration-300 ${
          isDark ? 'bg-slate-800/50 backdrop-blur-md border border-slate-700' : 'bg-white'
        }`}>

          <form onSubmit={handleSubmit} className="space-y-5">
            {!isLogin && (
              <div className="space-y-2">
                <label className={`text-sm font-medium ml-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>Username</label>
                <div className="relative">
                  <User className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="username"
                    className={`w-full pl-12 pr-4 py-3.5 rounded-2xl outline-none transition-all ${
                      isDark ? 'bg-slate-900 text-white focus:ring-2 ring-teal-500' : 'bg-slate-50 text-slate-900 focus:ring-2 ring-teal-600'
                    }`}
                    value={formData.username}
                    onChange={(e) => setFormData({...formData, username: e.target.value})}
                  />
                 </div>
              </div>
            )}

            {!isLogin && (
              <div className="space-y-2">
                <label
                  htmlFor="registration-date-of-birth"
                  className={`text-sm font-medium ml-1 ${
                    isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  Date of Birth
                </label>

                <input
                  id="registration-date-of-birth"
                  type="date"
                  required
                  value={formData.dateOfBirth}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      dateOfBirth: e.target.value
                    })
                  }
                  className={`w-full px-4 py-3.5 rounded-2xl outline-none ${
                    isDark
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-50 text-slate-900'
                  }`}
                />

                <p className={`text-xs ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}>
                  You must be 13 years old or older to use Picability.
                </p>
              </div>
            )}

            <div className="space-y-2">
                <label className={`text-sm font-medium ml-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {isLogin ? 'Email or username' : 'Email'}
                </label>
              <div className="relative">
                <Mail className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  placeholder="name@email.com"
                  className={`w-full pl-12 pr-4 py-3.5 rounded-2xl outline-none transition-all ${
                    isDark ? 'bg-slate-900 text-white focus:ring-2 ring-teal-500' : 'bg-slate-50 text-slate-900 focus:ring-2 ring-teal-600'
                  }`}
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className={`text-sm font-medium ml-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  className={`w-full pl-12 pr-12 py-3.5 rounded-2xl outline-none transition-all ${
                    isDark ? 'bg-slate-900 text-white focus:ring-2 ring-teal-500' : 'bg-slate-50 text-slate-900 focus:ring-2 ring-teal-600'
                  }`}
                  value={formData.password}
                  onChange={(e) => setFormData({...formData, password: e.target.value})}
                />
                              <button
                                  type="button"
                                  onClick={() =>
                                      setShowPassword(
                                          !showPassword
                                      )
                                  }
                                  className="absolute right-4 top-3.5 text-slate-400 hover:text-teal-500"
                              >
                                  {showPassword ? (
                                      <EyeOff className="w-5 h-5" />
                                  ) : (
                                      <Eye className="w-5 h-5" />
                                  )}
                              </button>
                          </div>

                          {!isLogin && (
                              <div
                                  className={`mt-3 rounded-2xl px-4 py-3 border ${isDark
                                          ? 'bg-slate-900/45 border-slate-700/60'
                                          : 'bg-slate-50 border-slate-200'
                                      }`}
                              >
                                  <p
                                      className={`text-xs font-semibold mb-2.5 ${isDark
                                              ? 'text-slate-300'
                                              : 'text-slate-600'
                                          }`}
                                  >
                                      Password must include:
                                  </p>

                                  <div className="space-y-1.5">
                                      {passwordRequirements.map(
                                          requirement => (
                                              <div
                                                  key={
                                                      requirement.label
                                                  }
                                                  className={`flex items-center gap-2 text-xs transition-colors ${requirement.met
                                                          ? 'text-emerald-500'
                                                          : isDark
                                                              ? 'text-slate-500'
                                                              : 'text-slate-500'
                                                      }`}
                                              >
                                                  <CheckCircle2
                                                      className={`w-3.5 h-3.5 shrink-0 ${requirement.met
                                                              ? 'opacity-100'
                                                              : 'opacity-60'
                                                          }`}
                                                  />

                                                  <span>
                                                      {
                                                          requirement.label
                                                      }
                                                  </span>
                                              </div>
                                          )
                                      )}
                                  </div>
                              </div>
                          )}
                      </div>

            {error && (
              <div className="flex items-center gap-2 p-4 rounded-2xl bg-rose-500/10 text-rose-500 text-sm border border-rose-500/20">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {error}
              </div>
            )}
            {success && (
              <div className="flex items-center gap-2 p-4 rounded-2xl bg-emerald-500/10 text-emerald-500 text-sm border border-emerald-500/20">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                {success}
              </div>
            )}

            {/* PICABILITY_LEGAL_CONSENT_V1 */}
            {!isLogin && (
              <label className={`flex items-start gap-3 mt-4 text-xs leading-relaxed ${
                isDark ? 'text-slate-300' : 'text-slate-600'
              }`}>
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  required
                  className="mt-1 h-4 w-4 shrink-0 accent-teal-600"
                />
                <span>
                  I agree to the{' '}
                  <a href="https://picability.vercel.app/terms/"
                    className="text-teal-500 underline">
                    Terms of Service
                  </a>
                  {' '}and acknowledge the{' '}
                  <a href="https://picability.vercel.app/privacy/"
                    className="text-teal-500 underline">
                    Privacy Policy
                  </a>.
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-4 rounded-2xl font-semibold shadow-lg transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2 ${
                loading ? 'opacity-70 cursor-not-allowed' : ''
              } bg-gradient-to-r from-teal-600 to-cyan-700 text-white`}
            >
              {loading ? (
                <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  {isLogin ? <LogIn className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                  {isLogin ? 'Sign In' : 'Create Account'}
                </>
              )}
            </button>

          </form>

          <div className="mt-4 text-center text-xs">
            <a href="https://picability.vercel.app/privacy/"
              className="text-teal-500 hover:underline">Privacy Policy</a>
            <span className="mx-2 text-slate-400">|</span>
            <a href="https://picability.vercel.app/terms/"
              className="text-teal-500 hover:underline">Terms of Service</a>
          </div>

          <div className="mt-6 text-center">
            <button
              onClick={() => { setIsLogin(!isLogin); setError(''); setSuccess(''); }}
              className={`text-sm font-medium transition-colors hover:underline ${
                isDark ? 'text-slate-400 hover:text-teal-400' : 'text-slate-500 hover:text-teal-600'
              }`}
            >
              {isLogin ? "Don't have an account? Sign up" : "Already have an account? Log in"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
