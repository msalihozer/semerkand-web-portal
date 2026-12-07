import React, { useState } from 'react';
import { MapPin, Phone, Mail, Send, CheckCircle2, ShieldAlert } from 'lucide-react';
import { useChannelData } from '../context/ChannelDataContext';
import { apiFetch } from '../utils/api';

export const ContactAndAudiencePage: React.FC<{ mode: 'contact' | 'audience' }> = ({ mode }) => {
  const { channelId, data } = useChannelData();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('male');
  const [wantsResponse, setWantsResponse] = useState(true);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!data) return null;
  const { channel } = data;
  const isWay = channelId === 'way';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErr(null);
    try {
      await apiFetch(`/api/channels/${channelId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          type: mode,
          fullName,
          email,
          phone,
          gender: mode === 'audience' ? gender : '',
          wantsResponse,
          message,
        }),
      });
      setSent(true);
      setFullName('');
      setEmail('');
      setPhone('');
      setMessage('');
    } catch (e: any) {
      setErr(e.message || 'Mesaj gönderilemedi.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls = `w-full rounded-xl border px-4 py-2.5 text-sm outline-none transition ${
    isWay
      ? 'border-white/15 bg-[#071622] text-white placeholder:text-slate-500 focus:border-teal-400'
      : 'border-slate-200 bg-slate-50/50 text-slate-900 focus:border-[#0F9EA8] focus:bg-white'
  }`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <span
          className={`text-xs font-extrabold tracking-[0.2em] uppercase ${
            isWay ? 'text-teal-400' : 'text-[#0F9EA8]'
          }`}
        >
          {channel.name}
        </span>
        <h1 className="mt-1 text-3xl sm:text-4xl font-extrabold">
          {mode === 'audience' ? 'İzleyici Temsilcisi' : 'Bize Ulaşın'}
        </h1>
        <p className="mt-1 text-sm opacity-75">
          {mode === 'audience'
            ? 'Yayınlarımızla ilgili görüş, öneri ve taleplerinizi doğrudan İzleyici Temsilcimize iletebilirsiniz.'
            : 'Sorularınız, yayın önerileriniz ve kurumsal iletişim için aşağıdaki formu kullanabilirsiniz.'}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div
          className={`lg:col-span-7 rounded-3xl border p-6 sm:p-8 ${
            isWay ? 'border-white/10 bg-[#0B2031]' : 'border-slate-200 bg-white shadow-sm'
          }`}
        >
          {sent ? (
            <div className="py-12 text-center">
              <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
              <h2 className="mt-4 text-xl font-extrabold">Mesajınız Başarıyla İletildi</h2>
              <p className="mt-2 text-sm opacity-75">
                Talebiniz {channel.shortName} ekibine ulaştı. En kısa sürede değerlendirilecektir.
              </p>
              <button
                onClick={() => setSent(false)}
                className="mt-6 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950"
              >
                Yeni Mesaj Gönder
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {err && (
                <div className="flex items-center gap-2 rounded-xl bg-rose-500/15 p-3 text-xs font-semibold text-rose-400">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>{err}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold">Ad Soyad *</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Adınız ve soyadınız"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold">E-Posta *</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ornek@eposta.com"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold">Telefon</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+90 (5xx) xxx xx xx"
                  className={inputCls}
                />
              </div>

              {mode === 'audience' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-1">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold">Cinsiyet</label>
                    <div className="flex gap-4 text-sm">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="gender"
                          checked={gender === 'male'}
                          onChange={() => setGender('male')}
                        />
                        <span>Erkek</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="gender"
                          checked={gender === 'female'}
                          onChange={() => setGender('female')}
                        />
                        <span>Kadın</span>
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold">Yanıt Almak İster misiniz?</label>
                    <div className="flex gap-4 text-sm">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="resp"
                          checked={wantsResponse}
                          onChange={() => setWantsResponse(true)}
                        />
                        <span>Evet</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="resp"
                          checked={!wantsResponse}
                          onChange={() => setWantsResponse(false)}
                        />
                        <span>Hayır</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-bold">Mesajınız *</label>
                <textarea
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Mesajınızı buraya yazın..."
                  className={inputCls}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:-translate-y-0.5 disabled:opacity-60 ${
                  isWay ? 'bg-teal-400 hover:bg-teal-300' : 'bg-amber-400 hover:bg-amber-300'
                }`}
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? 'Gönderiliyor...' : 'Mesajı Gönder'}</span>
              </button>
            </form>
          )}
        </div>

        <aside className="lg:col-span-5 space-y-5">
          <div
            className={`rounded-3xl border p-6 ${
              isWay ? 'border-white/10 bg-[#0B2031]' : 'border-slate-200 bg-white shadow-sm'
            }`}
          >
            <h2 className="text-base font-extrabold mb-4">İletişim Bilgileri</h2>
            <ul className="space-y-4 text-sm">
              <li className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                <span>{channel.contact.address}</span>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="h-5 w-5 text-[#0F9EA8] shrink-0" />
                <a href={`tel:${channel.contact.phone}`} className="font-semibold hover:underline">
                  {channel.contact.phone}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="h-5 w-5 text-[#0F9EA8] shrink-0" />
                <a href={`mailto:${channel.contact.email}`} className="font-semibold hover:underline">
                  {channel.contact.email}
                </a>
              </li>
              {channel.contact.kep && (
                <li className="text-xs opacity-70 pt-2 border-t border-current/10">
                  <strong>KEP Adresi:</strong> {channel.contact.kep}
                </li>
              )}
            </ul>
          </div>

          {channel.contact.mapEmbedUrl &&
            /^https:\/\/(www\.google\.com|maps\.google\.com)\/maps\/embed/i.test(
              channel.contact.mapEmbedUrl
            ) && (
              <div className="overflow-hidden rounded-3xl border border-current/10 h-64 shadow-sm">
                <iframe
                  src={channel.contact.mapEmbedUrl}
                  title="Semerkand Konum"
                  className="h-full w-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  sandbox="allow-scripts allow-same-origin"
                  allowFullScreen
                />
              </div>
            )}
        </aside>
      </div>
    </div>
  );
};
