import React, { useState } from 'react';
import { Plus, Trash2, Edit3, Save, Upload, X, Eye, Link2, Film } from 'lucide-react';
import { Category, ChannelId, Episode, Program, SliderItem } from '../../types';
import { apiFetch } from '../../utils/api';

async function uploadMediaFile(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await apiFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd }, true);
  return res.url;
}

// ===================================================
// 1. SLIDERS MANAGER
// ===================================================
export const SlidersManager: React.FC<{
  channelId: ChannelId;
  sliders: SliderItem[];
  onRefresh: () => void;
  onNotify: (m: string) => void;
}> = ({ channelId, sliders, onRefresh, onNotify }) => {
  const [editing, setEditing] = useState<Partial<SliderItem> | null>(null);
  const [uploading, setUploading] = useState(false);

  const startNew = () =>
    setEditing({
      title: '',
      subtitle: '',
      badge: 'ÖNE ÇIKAN',
      imageUrl: '/assets/sliders/aziz-istanbul.png',
      linkUrl: `/${channelId}/programlar`,
      buttonText: 'İncele',
      order: sliders.length + 1,
      active: true,
    });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.id) {
      await apiFetch(
        `/api/admin/${channelId}/sliders/${editing.id}`,
        { method: 'PUT', body: JSON.stringify(editing) },
        true
      );
      onNotify('Slayt güncellendi.');
    } else {
      await apiFetch(
        `/api/admin/${channelId}/sliders`,
        { method: 'POST', body: JSON.stringify(editing) },
        true
      );
      onNotify('Yeni slayt eklendi.');
    }
    setEditing(null);
    onRefresh();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Bu slaytı silmek istediğinize emin misiniz?')) return;
    await apiFetch(`/api/admin/${channelId}/sliders/${id}`, { method: 'DELETE' }, true);
    onNotify('Slayt silindi.');
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Anasayfa Slider Yönetimi</h2>
          <p className="text-xs text-slate-500">
            Anasayfa vitrin görsellerini, başlıklarını ve yönlendirme adreslerini yönetin.
          </p>
        </div>
        <button
          onClick={startNew}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
        >
          <Plus className="h-4 w-4" /> Yeni Slayt Ekle
        </button>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-amber-200 bg-white p-5 shadow-md space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold">
              {editing.id ? 'Slaytı Düzenle' : 'Yeni Slayt Oluştur'}
            </h3>
            <button type="button" onClick={() => setEditing(null)}>
              <X className="h-4 w-4 text-slate-500" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              required
              value={editing.title || ''}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              placeholder="Başlık *"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <input
              value={editing.badge || ''}
              onChange={(e) => setEditing({ ...editing, badge: e.target.value })}
              placeholder="Rozet (örn: YENİ BÖLÜM)"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <input
              value={editing.subtitle || ''}
              onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
              placeholder="Alt açıklama"
              className="sm:col-span-2 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <input
              value={editing.linkUrl || ''}
              onChange={(e) => setEditing({ ...editing, linkUrl: e.target.value })}
              placeholder="Hedef URL (örn: /hd/program/hasbihal)"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <div className="flex gap-2">
              <input
                value={editing.buttonText || ''}
                onChange={(e) => setEditing({ ...editing, buttonText: e.target.value })}
                placeholder="Buton Metni"
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <input
                type="number"
                value={editing.order || 1}
                onChange={(e) => setEditing({ ...editing, order: Number(e.target.value) })}
                placeholder="Sıra"
                className="w-20 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
              <input
                value={editing.imageUrl || ''}
                onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                placeholder="Görsel URL"
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5" />
                <span>{uploading ? 'Yükleniyor...' : 'Görsel Yükle'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setUploading(true);
                    try {
                      const url = await uploadMediaFile(f);
                      setEditing((prev) => (prev ? { ...prev, imageUrl: url } : prev));
                    } finally {
                      setUploading(false);
                    }
                  }}
                />
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={editing.active !== false}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                />
                <span>Aktif</span>
              </label>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F9EA8] px-5 py-2.5 text-xs font-extrabold text-white"
            >
              <Save className="h-4 w-4" /> Slaytı Kaydet
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {sliders.map((sl) => (
          <div
            key={sl.id}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="relative h-40 bg-slate-900">
              <img src={sl.imageUrl} alt={sl.title} className="h-full w-full object-cover" />
              <span
                className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                  sl.active ? 'bg-emerald-500 text-white' : 'bg-slate-600 text-white'
                }`}
              >
                {sl.active ? `Aktif • Sıra ${sl.order}` : 'Pasif'}
              </span>
            </div>
            <div className="p-4">
              <h4 className="font-extrabold text-sm text-slate-900">{sl.title}</h4>
              <p className="mt-1 text-xs text-slate-500 line-clamp-2">{sl.subtitle}</p>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="truncate text-[11px] text-slate-400">{sl.linkUrl}</span>
                <div className="flex gap-1">
                  <button
                    onClick={() => setEditing(sl)}
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(sl.id)}
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ===================================================
// 2. CATEGORIES MANAGER
// ===================================================
export const CategoriesManager: React.FC<{
  channelId: ChannelId;
  categories: Category[];
  onRefresh: () => void;
  onNotify: (m: string) => void;
}> = ({ channelId, categories, onRefresh, onNotify }) => {
  const [editing, setEditing] = useState<Partial<Category> | null>(null);

  const startNew = () =>
    setEditing({
      name: '',
      description: '',
      color: '#0F9EA8',
      order: categories.length + 1,
      active: true,
      showInFooter: true,
    });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.id) {
      await apiFetch(
        `/api/admin/${channelId}/categories/${editing.id}`,
        { method: 'PUT', body: JSON.stringify(editing) },
        true
      );
      onNotify('Kategori güncellendi.');
    } else {
      await apiFetch(
        `/api/admin/${channelId}/categories`,
        { method: 'POST', body: JSON.stringify(editing) },
        true
      );
      onNotify('Yeni kategori eklendi.');
    }
    setEditing(null);
    onRefresh();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Bu kategoriyi silmek istediğinize emin misiniz?')) return;
    await apiFetch(`/api/admin/${channelId}/categories/${id}`, { method: 'DELETE' }, true);
    onNotify('Kategori silindi.');
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Kategoriler</h2>
          <p className="text-xs text-slate-500">
            Buradan eklenen kategoriler program menüsünde ve sayfa alt alanında (Footer) dinamik görünür.
          </p>
        </div>
        <button
          onClick={startNew}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950"
        >
          <Plus className="h-4 w-4" /> Yeni Kategori Ekle
        </button>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-amber-200 bg-white p-5 shadow-md space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold">
              {editing.id ? 'Kategoriyi Düzenle' : 'Yeni Kategori'}
            </h3>
            <button type="button" onClick={() => setEditing(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              required
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              placeholder="Kategori Adı *"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <input
              value={editing.description || ''}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              placeholder="Kısa açıklama"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={editing.color || '#0F9EA8'}
                onChange={(e) => setEditing({ ...editing, color: e.target.value })}
                className="h-10 w-12 rounded-xl border border-slate-300 p-1"
              />
              <input
                type="number"
                value={editing.order || 1}
                onChange={(e) => setEditing({ ...editing, order: Number(e.target.value) })}
                className="w-20 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                title="Sıra"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex gap-5 text-xs font-bold">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.active !== false}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                />
                <span>Aktif</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.showInFooter !== false}
                  onChange={(e) => setEditing({ ...editing, showInFooter: e.target.checked })}
                />
                <span>Footer’da Göster</span>
              </label>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F9EA8] px-5 py-2 text-xs font-extrabold text-white"
            >
              <Save className="h-4 w-4" /> Kaydet
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">Kategori</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Açıklama</th>
              <th className="px-4 py-3">Footer</th>
              <th className="px-4 py-3 text-right">İşlem</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {categories.map((cat) => (
              <tr key={cat.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-bold text-slate-900">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    {cat.name}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-500">{cat.slug}</td>
                <td className="px-4 py-3 text-slate-600">{cat.description}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      cat.showInFooter ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {cat.showInFooter ? 'Görünür' : 'Gizli'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => setEditing(cat)}
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(cat.id)}
                    className="ml-1 rounded-lg p-1.5 text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ===================================================
// 3. PROGRAMS MANAGER
// ===================================================
export const ProgramsManager: React.FC<{
  channelId: ChannelId;
  categories: Category[];
  programs: Program[];
  onRefresh: () => void;
  onNotify: (m: string) => void;
}> = ({ channelId, categories, programs, onRefresh, onNotify }) => {
  const [editing, setEditing] = useState<Partial<Program> | null>(null);
  const [uploading, setUploading] = useState(false);

  const startNew = () =>
    setEditing({
      name: '',
      categoryId: categories[0]?.id || '',
      slogan: '',
      presenter: '',
      broadcastDay: '',
      description: '',
      coverImage: '/assets/programs/semerkand-sohbetleri.png',
      bannerImage: '/assets/programs/semerkand-sohbetleri.png',
      featured: true,
      active: true,
    });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.id) {
      await apiFetch(
        `/api/admin/${channelId}/programs/${editing.id}`,
        { method: 'PUT', body: JSON.stringify(editing) },
        true
      );
      onNotify('Program güncellendi.');
    } else {
      await apiFetch(
        `/api/admin/${channelId}/programs`,
        { method: 'POST', body: JSON.stringify(editing) },
        true
      );
      onNotify('Yeni program oluşturuldu.');
    }
    setEditing(null);
    onRefresh();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Programı ve bağlı bölümlerini silmek istediğinize emin misiniz?')) return;
    await apiFetch(`/api/admin/${channelId}/programs/${id}`, { method: 'DELETE' }, true);
    onNotify('Program silindi.');
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Programlar</h2>
          <p className="text-xs text-slate-500">
            Kanala ait tüm programları, sunucuları, yayın saatlerini ve kapak görsellerini yönetin.
          </p>
        </div>
        <button
          onClick={startNew}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950"
        >
          <Plus className="h-4 w-4" /> Yeni Program Ekle
        </button>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-amber-200 bg-white p-5 shadow-md space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold">
              {editing.id ? 'Programı Düzenle' : 'Yeni Program Ekle'}
            </h3>
            <button type="button" onClick={() => setEditing(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              required
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              placeholder="Program Adı *"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <select
              value={editing.categoryId || ''}
              onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              value={editing.slogan || ''}
              onChange={(e) => setEditing({ ...editing, slogan: e.target.value })}
              placeholder="Slogan"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <input
              value={editing.presenter || ''}
              onChange={(e) => setEditing({ ...editing, presenter: e.target.value })}
              placeholder="Sunucu / Ekip"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <input
              value={editing.broadcastDay || ''}
              onChange={(e) => setEditing({ ...editing, broadcastDay: e.target.value })}
              placeholder="Yayın Günü & Saati (örn: Pazartesi • 21:00)"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <div className="flex gap-2">
              <input
                value={editing.coverImage || ''}
                onChange={(e) =>
                  setEditing({ ...editing, coverImage: e.target.value, bannerImage: e.target.value })
                }
                placeholder="Kapak Görseli URL"
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white">
                <Upload className="h-3.5 w-3.5" />
                <span>{uploading ? '...' : 'Yükle'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setUploading(true);
                    try {
                      const url = await uploadMediaFile(f);
                      setEditing((p) => (p ? { ...p, coverImage: url, bannerImage: url } : p));
                    } finally {
                      setUploading(false);
                    }
                  }}
                />
              </label>
            </div>
            <textarea
              rows={3}
              value={editing.description || ''}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              placeholder="Program açıklaması"
              className="sm:col-span-2 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex gap-5 text-xs font-bold">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editing.featured)}
                  onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
                />
                <span>Öne Çıkan</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.active !== false}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                />
                <span>Aktif</span>
              </label>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F9EA8] px-5 py-2 text-xs font-extrabold text-white"
            >
              <Save className="h-4 w-4" /> Kaydet
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {programs.map((prg) => {
          const cat = categories.find((c) => c.id === prg.categoryId);
          return (
            <div
              key={prg.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="relative h-36 bg-slate-900">
                <img src={prg.coverImage} alt={prg.name} className="h-full w-full object-cover" />
                {cat && (
                  <span
                    className="absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white"
                    style={{ backgroundColor: cat.color }}
                  >
                    {cat.name}
                  </span>
                )}
              </div>
              <div className="p-4">
                <h4 className="font-extrabold text-sm text-slate-900">{prg.name}</h4>
                <p className="mt-1 text-xs text-slate-500 line-clamp-2">{prg.description}</p>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {prg.broadcastDay || prg.presenter}
                  </span>
                  <div className="flex gap-1">
                    <button
                      onClick={() => setEditing(prg)}
                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(prg.id)}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ===================================================
// 4. EPISODES & MEDIA URLs MANAGER
// ===================================================
export const EpisodesManager: React.FC<{
  channelId: ChannelId;
  programs: Program[];
  episodes: Episode[];
  onRefresh: () => void;
  onNotify: (m: string) => void;
}> = ({ channelId, programs, episodes, onRefresh, onNotify }) => {
  const [filterProgramId, setFilterProgramId] = useState<string>('all');
  const [editing, setEditing] = useState<Partial<Episode> | null>(null);

  const startNew = () => {
    const defaultProgId = filterProgramId !== 'all' ? filterProgramId : programs[0]?.id || '';
    const prog = programs.find((p) => p.id === defaultProgId);
    setEditing({
      programId: defaultProgId,
      episodeNo: episodes.filter((e) => e.programId === defaultProgId).length + 1,
      title: '',
      description: '',
      videoUrl: '',
      thumbnailUrl: prog?.coverImage || '/assets/programs/semerkand-sohbetleri.png',
      duration: '45:00',
      publishedAt: new Date().toISOString().slice(0, 10),
      isSuggested: true,
      isPopular: false,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.id) {
      await apiFetch(
        `/api/admin/${channelId}/episodes/${editing.id}`,
        { method: 'PUT', body: JSON.stringify(editing) },
        true
      );
      onNotify('Bölüm bilgileri ve video adresi güncellendi.');
    } else {
      await apiFetch(
        `/api/admin/${channelId}/episodes`,
        { method: 'POST', body: JSON.stringify(editing) },
        true
      );
      onNotify('Yeni bölüm eklendi.');
    }
    setEditing(null);
    onRefresh();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Bu bölümü silmek istediğinize emin misiniz?')) return;
    await apiFetch(`/api/admin/${channelId}/episodes/${id}`, { method: 'DELETE' }, true);
    onNotify('Bölüm silindi.');
    onRefresh();
  };

  const filtered =
    filterProgramId === 'all'
      ? episodes
      : episodes.filter((e) => e.programId === filterProgramId);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Bölümler &amp; İçerik Adresleri</h2>
          <p className="text-xs text-slate-500">
            Programlara bölüm ekleyin; her bölüm için doğrudan MP4, HLS (.m3u8) veya YouTube adresi tanımlayın.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={filterProgramId}
            onChange={(e) => setFilterProgramId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
          >
            <option value="all">Tüm Programlar ({episodes.length})</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            onClick={startNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950"
          >
            <Plus className="h-4 w-4" /> Bölüm Ekle
          </button>
        </div>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-amber-200 bg-white p-5 shadow-md space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <Film className="h-4 w-4 text-[#0F9EA8]" />
              {editing.id ? 'Bölümü Düzenle' : 'Yeni Bölüm & İçerik Adresi Ekle'}
            </h3>
            <button type="button" onClick={() => setEditing(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              required
              value={editing.programId || ''}
              onChange={(e) => setEditing({ ...editing, programId: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            >
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              value={editing.episodeNo || 1}
              onChange={(e) => setEditing({ ...editing, episodeNo: Number(e.target.value) })}
              placeholder="Bölüm No"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <input
              value={editing.duration || ''}
              onChange={(e) => setEditing({ ...editing, duration: e.target.value })}
              placeholder="Süre (örn: 48:20)"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <input
              required
              value={editing.title || ''}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              placeholder="Bölüm Başlığı *"
              className="sm:col-span-2 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <input
              type="date"
              value={editing.publishedAt || ''}
              onChange={(e) => setEditing({ ...editing, publishedAt: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Video / İçerik Adresi (HLS .m3u8, MP4 veya YouTube URL) *
              </label>
              <div className="relative">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  value={editing.videoUrl || ''}
                  onChange={(e) => setEditing({ ...editing, videoUrl: e.target.value })}
                  placeholder="https://.../video.m3u8 veya https://.../bolum.mp4 veya https://youtube.com/watch?v=..."
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-4 text-sm"
                />
              </div>
            </div>
            <input
              value={editing.thumbnailUrl || ''}
              onChange={(e) => setEditing({ ...editing, thumbnailUrl: e.target.value })}
              placeholder="Kapak Görseli URL"
              className="sm:col-span-3 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={editing.description || ''}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              placeholder="Bölüm açıklaması / konuk bilgisi"
              className="sm:col-span-3 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-5 text-xs font-bold">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editing.isSuggested)}
                  onChange={(e) => setEditing({ ...editing, isSuggested: e.target.checked })}
                />
                <span>Anasayfa Önerilenler</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editing.isPopular)}
                  onChange={(e) => setEditing({ ...editing, isPopular: e.target.checked })}
                />
                <span>Popüler</span>
              </label>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F9EA8] px-5 py-2 text-xs font-extrabold text-white"
            >
              <Save className="h-4 w-4" /> Kaydet
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">Bölüm</th>
              <th className="px-4 py-3">Program</th>
              <th className="px-4 py-3">İçerik Adresi (URL)</th>
              <th className="px-4 py-3">İzlenme</th>
              <th className="px-4 py-3 text-right">İşlem</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((ep) => {
              const prog = programs.find((p) => p.id === ep.programId);
              return (
                <tr key={ep.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={ep.thumbnailUrl}
                        alt=""
                        className="h-10 w-16 rounded-lg object-cover bg-slate-900 shrink-0"
                      />
                      <div>
                        <p className="font-bold text-slate-900">{ep.title}</p>
                        <p className="text-[11px] text-slate-500">
                          Bölüm #{ep.episodeNo} • {ep.duration}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-700">{prog?.name || '—'}</td>
                  <td className="px-4 py-3 max-w-xs truncate text-slate-500 font-mono text-[11px]">
                    {ep.videoUrl}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 text-slate-600">
                      <Eye className="h-3.5 w-3.5" /> {(ep.views || 0).toLocaleString('tr-TR')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      onClick={() => setEditing(ep)}
                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(ep.id)}
                      className="ml-1 rounded-lg p-1.5 text-rose-600 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
