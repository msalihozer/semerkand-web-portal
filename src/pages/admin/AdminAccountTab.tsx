import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  User,
  Mail,
  Phone,
  Lock,
  Save,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { AdminUser } from '../../types';
import { apiFetch } from '../../utils/api';

interface AdminAccountTabProps {
  adminUser: AdminUser | null;
  onUserUpdated: (user: AdminUser) => void;
  onNotify: (msg: string) => void;
}

export const AdminAccountTab: React.FC<AdminAccountTabProps> = ({
  adminUser,
  onUserUpdated,
  onNotify,
}) => {
  const [username, setUsername] = useState(adminUser?.username || '');
  const [displayName, setDisplayName] = useState(adminUser?.displayName || '');
  const [email, setEmail] = useState(adminUser?.email || '');
  const [phone, setPhone] = useState(adminUser?.phone || '');
  const [profileCurrentPassword, setProfileCurrentPassword] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);

  useEffect(() => {
    if (adminUser) {
      setUsername(adminUser.username || '');
      setDisplayName(adminUser.displayName || '');
      setEmail(adminUser.email || '');
      setPhone(adminUser.phone || '');
    }
  }, [adminUser]);

  const pwdRules = [
    { label: 'En az 8 karakter', ok: newPassword.length >= 8 },
    { label: 'En az 1 büyük harf (A-Z)', ok: /[A-Z]/.test(newPassword) },
    { label: 'En az 1 küçük harf (a-z)', ok: /[a-z]/.test(newPassword) },
    { label: 'En az 1 rakam (0-9)', ok: /[0-9]/.test(newPassword) },
    { label: 'En az 1 özel karakter (*, !, @ vb.)', ok: /[^A-Za-z0-9]/.test(newPassword) },
  ];
  const allPwdRulesMet = pwdRules.every((r) => r.ok);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSaving(true);
    try {
      const res = await apiFetch<{ ok: boolean; user: AdminUser; message: string }>(
        '/api/auth/profile',
        {
          method: 'PUT',
          body: JSON.stringify({
            username: username.trim(),
            displayName: displayName.trim(),
            email: email.trim(),
            phone: phone.trim(),
            currentPassword: profileCurrentPassword,
          }),
        },
        true
      );
      setProfileCurrentPassword('');
      onUserUpdated(res.user);
      onNotify(res.message || 'Yönetici bilgileri güncellendi.');
    } catch (err: any) {
      setProfileError(err.message || 'Bilgiler güncellenemedi.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);

    if (!allPwdRulesMet) {
      setPwdError('Yeni şifre tüm güvenlik kurallarını karşılamalıdır.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('Yeni şifre ve tekrar alanı eşleşmiyor.');
      return;
    }

    setPwdSaving(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        '/api/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        },
        true
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onNotify(res.message || 'Şifreniz başarıyla güncellendi.');
    } catch (err: any) {
      setPwdError(err.message || 'Şifre değiştirilemedi.');
    } finally {
      setPwdSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Security Policy Header */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Kişisel Hesap &amp; Şifre Güvenliği
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Yönetim paneli gizli <code>/x/admin</code> yolunda, yetkili e-posta doğrulaması, HttpOnly çerez, CSRF ve otomatik IP engelleme ile korunur.
                Yeni yetkili kullanıcı eklemek için sol menüdeki <strong>Kullanıcılar</strong> sekmesini kullanabilirsiniz.
              </p>
            </div>
          </div>
          {adminUser?.updatedAt && (
            <span className="rounded-lg bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-slate-600 border border-emerald-200">
              Son güncelleme: {new Date(adminUser.updatedAt).toLocaleString('tr-TR')}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <div className="border-b border-slate-100 pb-3">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <User className="h-4 w-4 text-[#0F9EA8]" />
              <span>Yönetici Bilgileri</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Kullanıcı adı, e-posta, telefon ve görünen adınızı buradan güncelleyebilirsiniz.
            </p>
          </div>

          {profileError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{profileError}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Kullanıcı Adı</label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                minLength={3}
                maxLength={32}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#0F9EA8]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Görünen Ad</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              minLength={2}
              maxLength={80}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0F9EA8]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">E-posta Adresi</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#0F9EA8]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Telefon Numarası</label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+90 5XX XXX XX XX"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#0F9EA8]"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Onay İçin Mevcut Şifreniz
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                value={profileCurrentPassword}
                onChange={(e) => setProfileCurrentPassword(e.target.value)}
                required
                placeholder="Değişiklikleri onaylamak için mevcut şifre"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#0F9EA8] focus:bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={profileSaving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F9EA8] px-5 py-2.5 text-xs font-extrabold text-white shadow hover:bg-[#0B858E] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{profileSaving ? 'Kaydediliyor...' : 'Yönetici Bilgilerini Kaydet'}</span>
          </button>
        </form>

        {/* Password Change Form */}
        <form
          onSubmit={handleChangePassword}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <div className="border-b border-slate-100 pb-3">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <KeyRound className="h-4 w-4 text-amber-500" />
              <span>Şifre Değiştir</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Şifrenizi güncellediğinizde diğer tüm cihazlardaki eski oturumlar otomatik olarak sonlandırılır.
            </p>
          </div>

          {pwdError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{pwdError}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Mevcut Şifre</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0F9EA8]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Yeni Şifre</label>
            <div className="relative">
              <input
                type={showNewPwd ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                autoComplete="new-password"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-[#0F9EA8]"
              />
              <button
                type="button"
                onClick={() => setShowNewPwd((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label={showNewPwd ? 'Şifreyi gizle' : 'Şifreyi göster'}
              >
                {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Yeni Şifre (Tekrar)</label>
            <input
              type={showNewPwd ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              autoComplete="new-password"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0F9EA8]"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
            <p className="text-[11px] font-bold text-slate-600">Şifre Güvenlik Kriterleri:</p>
            <ul className="space-y-1">
              {pwdRules.map((rule) => (
                <li
                  key={rule.label}
                  className={`flex items-center gap-1.5 text-[11px] font-semibold ${
                    rule.ok ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{rule.label}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="submit"
            disabled={pwdSaving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-extrabold text-white shadow hover:bg-slate-800 disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" />
            <span>{pwdSaving ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
