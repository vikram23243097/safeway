import { useState } from 'react';
import { motion } from 'framer-motion';
import { MapPin, X } from 'lucide-react';
import { CATEGORY_META } from '../data/safetyContent';
import type { LatLng, Lang, SafetyCategory } from '../types';

interface ReportPinModalProps {
  lang: Lang;
  location: LatLng;
  saving: boolean;
  onSubmit: (payload: {
    category: SafetyCategory;
    lightingLevel: number;
    crowdLevel: number;
    areaName: string;
    note: string;
    lat: number;
    lng: number;
  }) => Promise<void>;
  onClose: () => void;
}

const CATEGORIES: SafetyCategory[] = [
  'street_light',
  'busy_crowd',
  'safe_haven',
  'dark_spot',
  'isolated',
];

export function ReportPinModal({
  lang,
  location,
  saving,
  onSubmit,
  onClose,
}: ReportPinModalProps) {
  const isTa = lang === 'ta';
  const [category, setCategory] = useState<SafetyCategory>('street_light');
  const [lightingLevel, setLightingLevel] = useState(4);
  const [crowdLevel, setCrowdLevel] = useState(4);
  const [areaName, setAreaName] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');

  const handleCategoryChange = (cat: SafetyCategory) => {
    setCategory(cat);
    if (cat === 'dark_spot') {
      setLightingLevel(1);
      setCrowdLevel(2);
    } else if (cat === 'isolated') {
      setLightingLevel(2);
      setCrowdLevel(1);
    } else if (cat === 'street_light') {
      setLightingLevel(5);
      setCrowdLevel(3);
    } else if (cat === 'busy_crowd') {
      setLightingLevel(4);
      setCrowdLevel(5);
    } else {
      setLightingLevel(5);
      setCrowdLevel(4);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!areaName.trim()) {
      setErr(isTa ? 'தெரு அல்லது பகுதி பெயரை எழுதவும்.' : 'Please enter street or area name.');
      return;
    }
    setErr('');
    try {
      await onSubmit({
        category,
        lightingLevel,
        crowdLevel,
        areaName: areaName.trim(),
        note: note.trim(),
        lat: location.lat,
        lng: location.lng,
      });
      onClose();
    } catch {
      setErr(isTa ? 'சேமிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.' : 'Could not save report. Please retry.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-md rounded-3xl border border-white/10 bg-[#11161F] p-6 shadow-2xl text-white"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">
              {isTa ? 'தெரு பாதுகாப்புப் பதிவு' : 'Pin Street Safety'}
            </h2>
            <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-amber-400">
              <MapPin className="h-3 w-3" />
              <span>
                {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {CATEGORIES.map((cat) => {
              const meta = CATEGORY_META[cat];
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategoryChange(cat)}
                  className={`rounded-2xl border p-2.5 text-left text-xs transition-all cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-amber-500/15 text-white'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span>{isTa ? meta.ta : meta.en}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              {isTa ? 'தெரு / பகுதி பெயர்' : 'Street / Landmark Name'}
            </label>
            <input
              type="text"
              required
              maxLength={140}
              value={areaName}
              onChange={(e) => setAreaName(e.target.value)}
              placeholder={isTa ? 'எ.கா: தி. நகர் உஸ்மான் சாலை' : 'e.g., Usman Road, T. Nagar'}
              className="w-full rounded-2xl border border-white/10 bg-[#171E2A] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>{isTa ? 'வெளிச்சம்' : 'Lighting'}</span>
                <span className="font-mono text-amber-400">{lightingLevel}/5</span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                value={lightingLevel}
                onChange={(e) => setLightingLevel(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>{isTa ? 'நடமாட்டம்' : 'Crowd'}</span>
                <span className="font-mono text-emerald-400">{crowdLevel}/5</span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                value={crowdLevel}
                onChange={(e) => setCrowdLevel(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              {isTa ? 'கூடுதல் குறிப்பு (விருப்பம்)' : 'Short note (optional)'}
            </label>
            <textarea
              rows={2}
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isTa
                  ? 'இரவு 10 மணி வரை கடைகள் திறந்திருக்கும் / 2 விளக்குகள் எரியவில்லை...'
                  : 'Shops open till 11 PM / 2 street lamps out near corner...'
              }
              className="w-full rounded-2xl border border-white/10 bg-[#171E2A] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {err && <p className="text-xs text-red-400">{err}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-2xl bg-amber-400 py-3 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving
              ? isTa
                ? 'சேமிக்கிறது...'
                : 'Publishing...'
              : isTa
                ? 'மேப்பில் பதிவிடு'
                : 'Publish Safety Pin'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
