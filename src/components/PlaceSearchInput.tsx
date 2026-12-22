import { useEffect, useRef, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import type { LatLng, PlaceSuggestion } from '../types';

interface PlaceSearchInputProps {
  value: string;
  placeholder: string;
  biasCenter: LatLng;
  dotColor: string;
  onChangeText: (text: string) => void;
  onSelectPlace: (place: { label: string; placeId: string; location?: LatLng }) => void;
  onError: (msg: string) => void;
}

export function PlaceSearchInput({
  value,
  placeholder,
  biasCenter,
  dotColor,
  onChangeText,
  onSelectPlace,
  onError,
}: PlaceSearchInputProps) {
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const sessionTokenRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    const q = value.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setOpen(false);
      return;
    }

    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(async () => {
      try {
        sessionTokenRef.current ??= crypto.randomUUID();
        const resp = await fetch('/api/places/autocomplete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: q,
            sessionToken: sessionTokenRef.current,
            center: biasCenter,
          }),
        });
        const data = await resp.json().catch(() => null);
        if (!resp.ok) {
          onError(data?.error || `Autocomplete error (${resp.status})`);
          return;
        }
        const items: PlaceSuggestion[] = (data?.suggestions ?? [])
          .map((s: { placePrediction?: { placeId?: string; text?: { text?: string } } }) => ({
            placeId: s.placePrediction?.placeId || '',
            text: s.placePrediction?.text?.text || '',
          }))
          .filter((x: PlaceSuggestion) => x.placeId && x.text);
        setSuggestions(items);
        setOpen(items.length > 0);
      } catch {
        onError('Unable to fetch place suggestions.');
      }
    }, 260);

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [value, biasCenter.lat, biasCenter.lng]);

  const handlePick = async (item: PlaceSuggestion) => {
    skipNextFetchRef.current = true;
    setOpen(false);
    setSuggestions([]);
    onChangeText(item.text);

    const token = sessionTokenRef.current;
    sessionTokenRef.current = null;

    try {
      const u = `/api/places/${encodeURIComponent(item.placeId)}${
        token ? `?sessionToken=${encodeURIComponent(token)}` : ''
      }`;
      const resp = await fetch(u);
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.location) {
        onSelectPlace({
          label: item.text,
          placeId: item.placeId,
          location: {
            lat: data.location.latitude,
            lng: data.location.longitude,
          },
        });
      } else {
        onSelectPlace({ label: item.text, placeId: item.placeId });
      }
    } catch {
      onSelectPlace({ label: item.text, placeId: item.placeId });
    }
  };

  return (
    <div className="relative">
      <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-[#171E2A]/90 px-3.5 py-2.5 focus-within:border-amber-400/60 transition-colors">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: dotColor }}
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChangeText(e.target.value)}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          placeholder={placeholder}
          className="w-full bg-transparent text-base sm:text-sm text-white placeholder:text-slate-400 focus:outline-none"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChangeText('');
              setSuggestions([]);
              setOpen(false);
            }}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-56 overflow-y-auto rounded-2xl border border-white/10 bg-[#11161F] p-1.5 shadow-2xl">
          {suggestions.map((item) => (
            <li key={item.placeId}>
              <button
                type="button"
                onClick={() => void handlePick(item)}
                className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left text-xs text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span className="leading-snug">{item.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
