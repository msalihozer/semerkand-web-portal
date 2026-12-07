import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  KeyRound,
  Trash2,
  Copy,
  Check,
  ShieldCheck,
  AlertCircle,
  Power,
  Mail,
  Phone,
  Monitor,
  X,
} from 'lucide-react';
import { AdminUser } from '../../types';
import { apiFetch } from '../../utils/api';

interface AdminUsersTabProps {
  currentUser: AdminUser | null;
  onNotify: (msg: string) => void;
}

export const AdminUsersTab: React.FC<AdminUsersTabProps> = ({ currentUser, onNotify }) => {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New user form
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'admin' | 'superadmin'>('admin');
  const [creating, setCreating] = useState(false);

  // One-time password reveal card
  const [revealedSecret, setRevealedSecret] = useState<{
    email: string;
    displayName: string;
    password: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ users: AdminUser[] }>('/api/admin/users', {}, true);
      setUsers(res.users || []);
    } catch (err: any) {
      setError(err.message || 'Kullanıcı listesi alınamadı.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        user: AdminUser;
        temporaryPassword: string;
        message: string;
      }>(
        '/api/admin/users',
        {
          method: 'POST',
          body: JSON.stringify({
            displayName: displayName.trim(),
            email: email.trim().toLowerCase(),
            phone: phone.trim(),
            role,
          }),
        },
        true
      );
      setDisplayName('');
      setEmail('');
      setPhone('');
      setRole('admin');
      setRevealedSecret({
        email: res.user.email,
        displayName: res.user.displayName,
        password: res.temporaryPassword,
      });
      setCopied(false);
      onNotify(res.message || 'Yeni yetkili kullanıcı eklendi.');
      loadUsers();
    } catch (err: any) {
      setError(err.message || 'Kullanıcı eklenemedi.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (u: AdminUser) => {
    setError(null);
    try {
      await apiFetch(
        `/api/admin/users/${u.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({ active: !u.active }),
        },
        true
      );
      onNotify(`${u.email} ${u.active ? 'pasifleştirildi' : 'aktifleştirildi'}.`);
      loadUsers();
    } catch (err: any) {
      setError(err.message || 'Durum güncellenemedi.');
    }
  };

  const handleResetPassword = async (u: AdminUser) => {
    if (!window.confirm(`${u.email} için yeni rastgele şifre üretilsin ve mevcut oturumu kapatılsın mı?`)) {
      return;
    }
    setError(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        user: AdminUser;
        temporaryPassword: string;
      }>(`/api/admin/users/${u.id}/reset-password`, { method: 'POST' }, true);
      setRevealedSecret({
        email: res.user.email,
        displayName: res.user.displayName,
        password: res.temporaryPassword,
      });
      setCopied(false);
      onNotify(`${u.email} için yeni geçici şifre oluşturuldu.`);
      loadUsers();
    } catch (err: any) {
      setError(err.message || 'Şifre sıfırlanamadı.');
    }
  };

  const handleDeleteUser = async (u: AdminUser) => {
    if (!window.confirm(`${u.email} hesabını kalıcı olarak silmek istiyor musunuz?`)) return;
    setError(null);
    try {
      await apiFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' }, true);
      onNotify(`${u.email} silindi.`);
      loadUsers();
    } catch (err: any) {
      setError(err.message || 'Kullanıcı silinemedi.');
    }
  };

  const copyCredentials = async () => {
    if (!revealedSecret) return;
    const text = `Yönetim Paneli Giriş Bilgileri\nE-posta: ${revealedSecret.email}\nGeçici Şifre: ${revealedSecret.password}\n(İlk girişte kendi şifrenizi belirleyeceksiniz.)`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      {/* Info Banner */}
      <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F9EA8] text-white shadow">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Yetkili Kullanıcılar &amp; E-posta İzin Listesi
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
              <code>/x/admin</code> girişinde önce e-posta sorulur; yalnızca buradaki <strong>aktif</strong> e-postalar şifre adımına geçebilir.
              Eklediğiniz her yeni kullanıcı için sistem otomatik <strong>14 karakterli rastgele şifre</strong> üretir; kullanıcı ilk girişte kendi şifresini belirlemek zorundadır.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* One-time generated password reveal box */}
      {revealedSecret && (
        <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-5 shadow-md space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-slate-950">
                <KeyRound className="h-3 w-3" /> Tek Seferlik Geçici Şifre
              </span>
              <h3 className="mt-1.5 text-sm font-extrabold text-slate-900">
                {revealedSecret.displayName} ({revealedSecret.email})
              </h3>
              <p className="text-xs text-slate-600">
                Bu rastgele şifre güvenlik nedeniyle yalnızca şimdi gösterilir. Kullanıcı ilk girişte kendi şifresini belirleyecektir.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRevealedSecret(null)}
              className="rounded-lg p-1 text-slate-500 hover:bg-amber-200/60 hover:text-slate-900"
              title="Kapat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <code className="rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-base font-extrabold tracking-wider text-slate-950 select-all">
              {revealedSecret.password}
            </code>
            <button
              type="button"
              onClick={copyCredentials}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-slate-800"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? 'Kopyalandı!' : 'Bilgileri Kopyala'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Add New Authorized User Form */}
      <form
        onSubmit={handleCreateUser}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
      >
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 border-b border-slate-100 pb-3">
          <UserPlus className="h-4 w-4 text-[#0F9EA8]" />
          <span>Yeni Yetkili Kullanıcı Ekle</span>
        </h3>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ad Soyad *</label>
            <input
              type="text"
              required
              minLength={2}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ahmet Yılmaz"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-[#0F9EA8]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Yetkili E-posta *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="kullanici@semerkand.tv"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-[#0F9EA8]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Telefon</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+90 5XX XXX XX XX"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-[#0F9EA8]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Rol</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'admin' | 'superadmin')}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-[#0F9EA8]"
            >
              <option value="admin">Yönetici (Admin)</option>
              <option value="superadmin">Süper Yönetici</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F9EA8] px-5 py-2.5 text-xs font-extrabold text-white shadow hover:bg-[#0B858E] disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" />
            <span>{creating ? 'Oluşturuluyor...' : 'Kullanıcı Ekle & Rastgele Şifre Üret'}</span>
          </button>
        </div>
      </form>

      {/* Authorized Users Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="text-sm font-extrabold text-slate-900">
            İzin Verilen Yönetici Hesapları ({users.length})
          </h3>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs font-semibold text-slate-500">Yükleniyor...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Kullanıcı</th>
                  <th className="px-4 py-3">Rol &amp; Durum</th>
                  <th className="px-4 py-3">Son Giriş / Cihaz</th>
                  <th className="px-5 py-3 text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isMe = currentUser?.id === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-slate-900">{u.displayName}</span>
                          {isMe && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                              Siz
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Mail className="h-3 w-3" /> {u.email}
                          </span>
                          {u.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" /> {u.phone}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                              u.role === 'superadmin'
                                ? 'bg-slate-900 text-amber-300'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            <ShieldCheck className="h-3 w-3" />
                            {u.role === 'superadmin' ? 'Süper Yönetici' : 'Yönetici'}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              u.active
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {u.active ? 'Aktif' : 'Pasif'}
                          </span>
                          {u.mustChangePassword && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                              İlk Şifre Bekliyor
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-[11px] text-slate-600">
                        {u.lastLoginAt ? (
                          <div>
                            <p className="font-semibold text-slate-800">
                              {new Date(u.lastLoginAt).toLocaleString('tr-TR')}
                            </p>
                            <p className="flex items-center gap-1 text-slate-500 font-mono">
                              <Monitor className="h-3 w-3" />
                              <span>{u.lastLoginIp || '-'}</span>
                              {u.lastLoginDevice ? ` • ${u.lastLoginDevice}` : ''}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">Henüz giriş yapılmadı</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isMe && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleResetPassword(u)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:border-amber-400 hover:text-amber-700"
                                title="Rastgele Yeni Şifre Üret"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                <span>Şifre Üret</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(u)}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                                  u.active
                                    ? 'border-slate-200 bg-white text-slate-700 hover:border-rose-300 hover:text-rose-700'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                }`}
                              >
                                <Power className="h-3.5 w-3.5" />
                                <span>{u.active ? 'Pasifleştir' : 'Aktifleştir'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-600 hover:text-white"
                                title="Sil"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          {isMe && (
                            <span className="text-[11px] italic text-slate-400">
                              Hesap &amp; Güvenlik&apos;ten düzenleyin
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
