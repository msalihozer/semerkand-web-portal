import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  Mail,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff,
  CheckCircle2,
  KeyRound,
  LogOut,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { AdminUser } from '../../types';

interface AdminLoginProps {
  onSuccess: (user: AdminUser) => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onSuccess }) => {
  const [step, setStep] = useState<'email' | 'password'>('email');
  const [email, setEmail] = useState('');
  const [verifiedName, setVerifiedName] = useState('');
  const [willRequirePasswordChange, setWillRequirePasswordChange] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  const handleCheckEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        allowed: boolean;
        email: string;
        displayName: string;
        mustChangePassword: boolean;
      }>('/api/auth/check-email', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      if (res.allowed) {
        setEmail(res.email);
        setVerifiedName(res.displayName || res.email);
        setWillRequirePasswordChange(Boolean(res.mustChangePassword));
        setStep('password');
      }
    } catch (err: any) {
      setError(err.message || 'Bu e-posta adresi yetkili değil.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; user: AdminUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      setPassword('');
      onSuccess(res.user);
    } catch (err: any) {
      setPassword('');
      setError(err.message || 'Giriş başarısız.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#061824] via-[#0B2A3C] to-[#0D4A56] px-4 py-12 text-white">
      <div className="w-full max-w-md">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 text-xs font-semibold text-cyan-200/80 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Portal Girişine Dön
        </Link>

        <div className="rounded-3xl border border-white/15 bg-slate-950/75 p-8 shadow-2xl backdrop-blur-xl">
          <div className="mb-6 flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 to-amber-400 text-slate-950 shadow-lg">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold">Yönetim Paneli</h1>
              <p className="text-xs text-slate-400">
                {step === 'email' ? '1. Adım — Yetkili E-posta Doğrulaması' : '2. Adım — Şifre Doğrulaması'}
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs font-semibold text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {step === 'email' ? (
            <form onSubmit={handleCheckEmail} className="space-y-4" autoComplete="off">
              <div>
                <label htmlFor="admin-email" className="mb-1.5 block text-xs font-bold text-slate-300">
                  Yetkili E-posta Adresi
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="admin-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ad.soyad@semerkand.tv"
                    required
                    className="w-full rounded-xl border border-white/15 bg-white/5 py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-teal-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:brightness-110 disabled:opacity-60"
              >
                <span>{loading ? 'Kontrol Ediliyor...' : 'Devam Et'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4" autoComplete="off">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-teal-400/25 bg-teal-500/10 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-teal-200">{verifiedName}</p>
                  <p className="truncate text-[11px] font-mono text-slate-300">{email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setPassword('');
                    setError(null);
                  }}
                  className="shrink-0 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-white/15"
                >
                  Değiştir
                </button>
              </div>

              {willRequirePasswordChange && (
                <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-[11px] font-semibold text-amber-200">
                  İlk girişiniz: Yönetici tarafından verilen geçici şifre ile giriş yaptıktan sonra kendi şifrenizi belirleyeceksiniz.
                </div>
              )}

              <div>
                <label htmlFor="admin-password" className="mb-1.5 block text-xs font-bold text-slate-300">
                  Şifre
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="admin-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className="w-full rounded-xl border border-white/15 bg-white/5 py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 outline-none focus:border-teal-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:brightness-110 disabled:opacity-60"
              >
                {loading ? 'Doğrulanıyor...' : 'Güvenli Giriş Yap'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

interface ForcePasswordChangeProps {
  user: AdminUser;
  onComplete: (updatedUser: AdminUser) => void;
  onLogout: () => void;
}

export const ForcePasswordChangeScreen: React.FC<ForcePasswordChangeProps> = ({
  user,
  onComplete,
  onLogout,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rules = [
    { label: 'En az 8 karakter', ok: newPassword.length >= 8 },
    { label: 'En az 1 büyük harf (A-Z)', ok: /[A-Z]/.test(newPassword) },
    { label: 'En az 1 küçük harf (a-z)', ok: /[a-z]/.test(newPassword) },
    { label: 'En az 1 rakam (0-9)', ok: /[0-9]/.test(newPassword) },
    { label: 'En az 1 özel karakter (*, !, @ vb.)', ok: /[^A-Za-z0-9]/.test(newPassword) },
  ];
  const allOk = rules.every((r) => r.ok);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!allOk) {
      setError('Yeni şifreniz tüm güvenlik kurallarını karşılamalıdır.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Yeni şifre ve tekrar alanı eşleşmiyor.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; user: AdminUser }>(
        '/api/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        },
        true
      );
      onComplete(res.user);
    } catch (err: any) {
      setError(err.message || 'Şifre güncellenemedi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#061824] via-[#0B2A3C] to-[#0D4A56] px-4 py-12 text-white">
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-slate-950/80 p-8 shadow-2xl backdrop-blur-xl">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400 text-slate-950 shadow">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold">Kendi Şifrenizi Belirleyin</h1>
              <p className="text-xs text-slate-400">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-bold text-slate-300 hover:bg-rose-600 hover:text-white"
            title="Çıkış"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-5 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3 text-xs text-amber-200">
          Güvenliğiniz için ilk girişte rastgele oluşturulan geçici şifreyi kendi belirleyeceğiniz güçlü bir şifre ile değiştirmeniz zorunludur.
        </p>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/15 p-3 text-xs font-semibold text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-300">Geçici Şifreniz</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-white outline-none focus:border-teal-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-300">Yeni Şifreniz</label>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                autoComplete="new-password"
                className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 pr-10 text-sm text-white outline-none focus:border-teal-400"
              />
              <button
                type="button"
                onClick={() => setShowPwd((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-300">Yeni Şifre (Tekrar)</label>
            <input
              type={showPwd ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              autoComplete="new-password"
              className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-white outline-none focus:border-teal-400"
            />
          </div>

          <ul className="rounded-xl border border-white/10 bg-white/[0.04] p-3 space-y-1">
            {rules.map((r) => (
              <li
                key={r.label}
                className={`flex items-center gap-1.5 text-[11px] font-semibold ${
                  r.ok ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{r.label}</span>
              </li>
            ))}
          </ul>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-r from-teal-400 to-cyan-400 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:brightness-110 disabled:opacity-60"
          >
            {loading ? 'Kaydediliyor...' : 'Şifreyi Kaydet ve Panele Gir'}
          </button>
        </form>
      </div>
    </div>
  );
};
