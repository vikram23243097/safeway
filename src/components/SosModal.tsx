import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, PhoneCall, Share2, ShieldAlert, X } from 'lucide-react';
import { SOS_HELPLINES } from '../data/safetyContent';
import type { Lang, LatLng } from '../types';

interface SosModalProps {
  lang: Lang;
  center: LatLng;
  routeSummary?: string;
  onClose: () => void;
}

export function SosModal({ lang, center, routeSummary, onClose }: SosModalProps) {
  const isTa = lang === 'ta';
  const [copied, setCopied] = useState(false);

  const mapsLink = `https://www.google.com/maps?q=${center.lat.toFixed(5)},${center.lng.toFixed(5)}`;
  const shareText = isTa
    ? `SafeWay பாதுகாப்புப் பகிர்வு: நான் இப்போது இங்கே பயணிக்கிறேன் — ${mapsLink}${
        routeSummary ? ` (${routeSummary})` : ''
      }`
    : `SafeWay Live Check-in: I am traveling here — ${mapsLink}${
        routeSummary ? ` (${routeSummary})` : ''
      }`;

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'SafeWay Live Safety Check-in',
          text: shareText,
          url: mapsLink,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-lg rounded-3xl border border-red-500/35 bg-[#11161F] p-6 shadow-2xl text-white"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                {isTa ? 'அவசர SOS & இருப்பிடப் பகிர்வு' : 'Emergency SOS & Live Share'}
              </h2>
              <p className="text-xs text-slate-400">
                {isTa
                  ? 'உடனடி அழைப்பு அல்லது குடும்பத்தினருக்கு இருப்பிடப் பகிர்வு'
                  : 'One-tap emergency dispatch or share live location'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 rounded-2xl border border-white/10 bg-[#171E2A] p-4 space-y-3">
          <div className="text-xs text-slate-300 leading-relaxed">{shareText}</div>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
          >
            {copied ? <Check className="h-4 w-4" /> : typeof navigator.share === 'function' ? <Share2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>
              {copied
                ? isTa
                  ? 'நகலெடுக்கப்பட்டது!'
                  : 'Copied to clipboard!'
                : isTa
                  ? 'நம்பிக்கையானவருக்குப் பகிர்'
                  : 'Share Live Location'}
            </span>
          </button>
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {SOS_HELPLINES.map((line) => (
            <a
              key={line.id}
              href={`tel:${line.phone}`}
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 p-3 hover:border-red-400/50 hover:bg-red-500/10 transition-all"
            >
              <div className="min-w-0 pr-2">
                <div className="text-xs font-bold text-white truncate">
                  {isTa ? line.nameTa : line.nameEn}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                  {isTa ? line.descTa : line.descEn}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1 rounded-xl bg-red-600 px-2.5 py-1.5 font-mono text-xs font-bold text-white">
                <PhoneCall className="h-3 w-3" />
                <span>{line.phone}</span>
              </div>
            </a>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
