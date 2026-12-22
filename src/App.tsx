import { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  ExternalLink,
  Lightbulb,
  LocateFixed,
  LogIn,
  LogOut,
  MapPinPlus,
  Navigation,
  PhoneCall,
  Play,
  Shield,
  ShieldCheck,
  Sparkles,
  Square,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  CATEGORY_META,
  DEFAULT_CENTER,
  QUICK_HUBS,
  TRAVEL_MODE_LABELS,
} from './data/safetyContent';
import {
  computeRouteProgress,
  decodePolyline,
  formatDistance,
  formatDuration,
  scoreRoutes,
} from './lib/safetyScoring';
import { SafetyMap } from './components/SafetyMap';
import { PlaceSearchInput } from './components/PlaceSearchInput';
import { SafetyGauge } from './components/SafetyGauge';
import { ReportPinModal } from './components/ReportPinModal';
import { SosModal } from './components/SosModal';
import type {
  LatLng,
  Lang,
  SafeHavenPlace,
  SafetyCategory,
  SafetyReportDoc,
  ScoredRoute,
  TravelMode,
  TripCheckinDoc,
} from './types';

type PanelTab = 'route' | 'pins' | 'trips';

export default function App() {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const [lang, setLang] = useState<Lang>('ta');
  const [panelTab, setPanelTab] = useState<PanelTab>('route');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(true);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBanner, setAuthBanner] = useState<'none' | 'popup-fallback'>('none');

  const [center, setCenter] = useState<LatLng>(DEFAULT_CENTER);
  const [originText, setOriginText] = useState('');
  const [destText, setDestText] = useState('');
  const [originPlaceId, setOriginPlaceId] = useState<string | null>(null);
  const [destPlaceId, setDestPlaceId] = useState<string | null>(null);
  const [originCoords, setOriginCoords] = useState<LatLng | null>(null);
  const [destCoords, setDestCoords] = useState<LatLng | null>(null);
  const [travelMode, setTravelMode] = useState<TravelMode>('WALK');

  const [rawRoutes, setRawRoutes] = useState<
    Array<{
      distanceMeters?: number;
      duration?: string;
      description?: string;
      polyline?: { encodedPolyline?: string };
      viewport?: ScoredRoute['viewport'];
    }>
  >([]);
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [loadingHavens, setLoadingHavens] = useState(false);

  const [reports, setReports] = useState<SafetyReportDoc[]>([]);
  const [safeHavens, setSafeHavens] = useState<SafeHavenPlace[]>([]);
  const [trips, setTrips] = useState<TripCheckinDoc[]>([]);
  const [activeFilter, setActiveFilter] = useState<SafetyCategory | 'all'>('all');

  const [dropPinMode, setDropPinMode] = useState(false);
  const [pendingPinLocation, setPendingPinLocation] = useState<LatLng | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [savingTrip, setSavingTrip] = useState(false);
  const [showSosModal, setShowSosModal] = useState(false);

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [liveTrackingMode, setLiveTrackingMode] = useState<'off' | 'gps' | 'sim'>('off');
  const [livePosition, setLivePosition] = useState<LatLng | null>(null);
  const [liveHeading, setLiveHeading] = useState<number | null>(null);
  const [followUser, setFollowUser] = useState(true);

  const isTa = lang === 'ta';
  const standaloneUrl =
    typeof window !== 'undefined' ? new URL(window.location.href) : null;
  if (standaloneUrl && standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
  }
  const inIframe = typeof window !== 'undefined' && window.self !== window.top;

  useEffect(() => {
    if (window.location.hostname === '127.0.0.1') {
      const next = new URL(window.location.href);
      next.hostname = 'localhost';
      window.location.replace(next.toString());
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Publicly readable safetyReports + private user tripCheckins gated on auth
  useEffect(() => {
    const reportsQ = query(collection(db, 'safetyReports'));
    const unsubReports = onSnapshot(
      reportsQ,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SafetyReportDoc, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setReports(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'safetyReports')
    );

    let unsubTrips: Unsubscribe | null = null;
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      unsubTrips?.();
      unsubTrips = null;
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setTrips([]);
        return;
      }

      setAuthBanner('none');
      const tripsQ = query(
        collection(db, 'tripCheckins'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubTrips = onSnapshot(
        tripsQ,
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TripCheckinDoc, 'id'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setTrips(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'tripCheckins')
      );
    });

    return () => {
      unsubReports();
      unsubAuth();
      unsubTrips?.();
    };
  }, []);

  const ensureSignedIn = async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    if (window.location.hostname === '127.0.0.1') {
      const next = new URL(window.location.href);
      next.hostname = 'localhost';
      window.location.replace(next.toString());
      return null;
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setAuthBanner('none');
      return cred.user;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (
        code.includes('popup-blocked') ||
        code.includes('popup-closed-by-user') ||
        code.includes('cancelled-popup-request') ||
        code.includes('unauthorized-domain') ||
        inIframe
      ) {
        setAuthBanner('popup-fallback');
      }
      return null;
    }
  };

  const fetchNearbyHavens = useCallback(
    async (targetCenter: LatLng) => {
      setLoadingHavens(true);
      setErrorBanner(null);
      try {
        const resp = await fetch('/api/places/safe-havens', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ center: targetCenter, radiusMeters: 2800 }),
        });
        const data = await resp.json().catch(() => null);
        if (!resp.ok) {
          setErrorBanner(data?.error || `Safe Havens error (${resp.status})`);
          return;
        }
        const places: SafeHavenPlace[] = (data?.places ?? []).flatMap(
          (p: {
            id?: string;
            displayName?: { text?: string };
            formattedAddress?: string;
            location?: { latitude: number; longitude: number };
            primaryType?: string;
            regularOpeningHours?: { openNow?: boolean };
          }) =>
            p.id && p.location
              ? [
                  {
                    id: p.id,
                    name: p.displayName?.text ?? 'Safe Haven',
                    address: p.formattedAddress ?? '',
                    position: { lat: p.location.latitude, lng: p.location.longitude },
                    type: p.primaryType ?? 'safe_haven',
                    openNow: p.regularOpeningHours?.openNow,
                  },
                ]
              : []
        );
        setSafeHavens(places);
        showToast(
          isTa
            ? `${places.length} பாதுகாப்பு மையங்கள் அருகில் கண்டறியப்பட்டன`
            : `Found ${places.length} nearby safe havens`
        );
      } catch {
        setErrorBanner(isTa ? 'அருகிலுள்ள இடங்களைப் பெற முடியவில்லை.' : 'Failed to fetch nearby safe havens.');
      } finally {
        setLoadingHavens(false);
      }
    },
    [isTa, showToast]
  );

  const handleFindSafeRoutes = async (
    customOrigin?: string,
    customDest?: string,
    customCenter?: LatLng
  ) => {
    const orig = (customOrigin ?? originText).trim();
    const dest = (customDest ?? destText).trim();
    if (!orig || !dest) {
      setErrorBanner(
        isTa ? 'தொடங்கும் இடம் மற்றும் சேரும் இடத்தை உள்ளிடவும்.' : 'Please enter both origin and destination.'
      );
      return;
    }

    setErrorBanner(null);
    setLoadingRoutes(true);

    const originPayload =
      !customOrigin && originPlaceId
        ? { placeId: originPlaceId }
        : !customOrigin && originCoords
          ? originCoords
          : orig;
    const destPayload =
      !customDest && destPlaceId
        ? { placeId: destPlaceId }
        : !customDest && destCoords
          ? destCoords
          : dest;

    try {
      const resp = await fetch('/api/routes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: originPayload,
          destination: destPayload,
          travelMode,
          language: lang,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok) {
        setErrorBanner(data?.error || `Routes API error (${resp.status})`);
        return;
      }

      const list = Array.isArray(data?.routes) ? data.routes : [];
      if (list.length === 0) {
        setErrorBanner(isTa ? 'இந்த இடங்களுக்குப் பாதை கிடைக்கவில்லை.' : 'No routes found for these locations.');
        return;
      }

      setRawRoutes(list);
      setSelectedRouteIdx(0);
      if (customCenter) {
        setCenter(customCenter);
        void fetchNearbyHavens(customCenter);
      } else if (destCoords) {
        void fetchNearbyHavens(destCoords);
      } else if (originCoords) {
        void fetchNearbyHavens(originCoords);
      }
    } catch {
      setErrorBanner(isTa ? 'பாதை விவரங்களைப் பெற முடியவில்லை.' : 'Unable to compute safe routes right now.');
    } finally {
      setLoadingRoutes(false);
    }
  };

  const scoredRoutes = useMemo(
    () => scoreRoutes(rawRoutes, reports, safeHavens, isTa),
    [rawRoutes, reports, safeHavens, isTa]
  );

  useEffect(() => {
    if (scoredRoutes.length > 0 && !scoredRoutes.some((r) => r.index === selectedRouteIdx)) {
      setSelectedRouteIdx(scoredRoutes[0].index);
    }
  }, [scoredRoutes, selectedRouteIdx]);

  const activeRoute = scoredRoutes.find((r) => r.index === selectedRouteIdx) ?? scoredRoutes[0];

  const activePathPoints = useMemo(
    () => (activeRoute?.encodedPolyline ? decodePolyline(activeRoute.encodedPolyline) : []),
    [activeRoute?.encodedPolyline]
  );

  const routeProgress = useMemo(() => {
    if (!activeRoute || !livePosition || activePathPoints.length === 0) return null;
    return computeRouteProgress(
      livePosition,
      activePathPoints,
      activeRoute.distanceMeters,
      activeRoute.durationSeconds
    );
  }, [activeRoute, livePosition, activePathPoints]);

  // Real-time browser GPS watchPosition (100% free, zero extra API calls)
  useEffect(() => {
    if (liveTrackingMode !== 'gps') return;
    if (!navigator.geolocation) {
      setErrorBanner(isTa ? 'இந்த உலாவியில் GPS வசதி இல்லை.' : 'Geolocation is not supported.');
      setLiveTrackingMode('off');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setLivePosition(coords);
        if (typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading)) {
          setLiveHeading(pos.coords.heading);
        }
      },
      () => {
        setErrorBanner(
          isTa
            ? 'நேரடி GPS அனுமதி மறுக்கப்பட்டது அல்லது சிக்னல் கிடைக்கவில்லை.'
            : 'Live GPS permission denied or unavailable.'
        );
        setLiveTrackingMode('off');
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [liveTrackingMode, isTa]);

  // Smooth simulated movement along the chosen route (for testing indoors / desktop)
  useEffect(() => {
    if (liveTrackingMode !== 'sim' || activePathPoints.length === 0) return;
    let idx = 0;
    setLivePosition(activePathPoints[0]);

    const step = Math.max(1, Math.floor(activePathPoints.length / 45));
    const timer = window.setInterval(() => {
      const prev = activePathPoints[idx];
      idx = Math.min(activePathPoints.length - 1, idx + step);
      const next = activePathPoints[idx];
      setLivePosition(next);

      if (prev && next && (prev.lat !== next.lat || prev.lng !== next.lng)) {
        const dLng = ((next.lng - prev.lng) * Math.PI) / 180;
        const y = Math.sin(dLng) * Math.cos((next.lat * Math.PI) / 180);
        const x =
          Math.cos((prev.lat * Math.PI) / 180) * Math.sin((next.lat * Math.PI) / 180) -
          Math.sin((prev.lat * Math.PI) / 180) *
            Math.cos((next.lat * Math.PI) / 180) *
            Math.cos(dLng);
        const brng = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
        setLiveHeading(brng);
      }

      if (idx >= activePathPoints.length - 1) {
        window.clearInterval(timer);
        showToast(isTa ? 'பத்திரமாகச் சேரும் இடத்தை அடைந்தீர்கள்!' : 'Safely arrived at destination!');
      }
    }, 650);

    return () => {
      window.clearInterval(timer);
    };
  }, [liveTrackingMode, activePathPoints, isTa, showToast]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setErrorBanner(isTa ? 'இந்த உலாவியில் GPS வசதி இல்லை.' : 'Geolocation is not supported here.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCenter(coords);
        setOriginCoords(coords);
        setOriginPlaceId(null);
        setOriginText(`${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`);
        void fetchNearbyHavens(coords);
      },
      () => {
        setErrorBanner(isTa ? 'உங்கள் இருப்பிட அனுமதி கிடைக்கவில்லை.' : 'Location permission was denied.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmitReport = async (payload: {
    category: SafetyCategory;
    lightingLevel: number;
    crowdLevel: number;
    areaName: string;
    note: string;
    lat: number;
    lng: number;
  }) => {
    const activeUser = await ensureSignedIn();
    if (!activeUser) throw new Error('Sign in required');

    setSavingReport(true);
    try {
      await addDoc(collection(db, 'safetyReports'), {
        ownerId: activeUser.uid,
        authorName: (activeUser.displayName || 'Traveler').slice(0, 80),
        category: payload.category,
        lightingLevel: payload.lightingLevel,
        crowdLevel: payload.crowdLevel,
        areaName: payload.areaName.slice(0, 140),
        note: payload.note.slice(0, 300),
        lat: payload.lat,
        lng: payload.lng,
        helpfulBy: [],
        helpfulCount: 0,
        createdAt: new Date().toISOString(),
      });
      setDropPinMode(false);
      setPendingPinLocation(null);
      showToast(isTa ? 'உங்கள் பாதுகாப்புப் பதிவு மேப்பில் சேர்க்கப்பட்டது!' : 'Safety pin published to live map!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'safetyReports');
    } finally {
      setSavingReport(false);
    }
  };

  const handleToggleHelpful = async (report: SafetyReportDoc) => {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    if (activeUser.uid === report.ownerId) {
      showToast(isTa ? 'நீங்களே உங்கள் பதிவைச் சரிபார்க்க முடியாது.' : 'You cannot confirm your own pin.');
      return;
    }

    const already = report.helpfulBy.includes(activeUser.uid);
    const nextList = already
      ? report.helpfulBy.filter((u) => u !== activeUser.uid)
      : [...report.helpfulBy, activeUser.uid];
    const nextCount = Math.max(0, report.helpfulCount + (already ? -1 : 1));

    try {
      await updateDoc(doc(db, 'safetyReports', report.id), {
        helpfulBy: nextList,
        helpfulCount: nextCount,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `safetyReports/${report.id}`);
    }
  };

  const handleDeleteReport = async (id: string) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'safetyReports', id));
      showToast(isTa ? 'பதிவு நீக்கப்பட்டது.' : 'Pin removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `safetyReports/${id}`);
    }
  };

  const handleStartCheckin = async () => {
    if (!activeRoute) return;
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;

    setSavingTrip(true);
    try {
      await addDoc(collection(db, 'tripCheckins'), {
        ownerId: activeUser.uid,
        originLabel: (originText || 'Current Location').slice(0, 160),
        destinationLabel: (destText || 'Destination').slice(0, 160),
        travelMode,
        safetyScore: activeRoute.safetyScore,
        durationText: activeRoute.durationText,
        status: 'active',
        createdAt: new Date().toISOString(),
      });
      setPanelTab('trips');
      showToast(isTa ? 'பாதுகாப்புப் பயணப் பதிவு தொடங்கியது!' : 'Safe trip check-in started!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'tripCheckins');
    } finally {
      setSavingTrip(false);
    }
  };

  const handleMarkArrived = async (tripId: string) => {
    if (!auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'tripCheckins', tripId), { status: 'arrived' });
      showToast(isTa ? 'பத்திரமாகச் சென்றடைந்தீர்கள்!' : 'Marked safely arrived!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tripCheckins/${tripId}`);
    }
  };

  const filteredReports =
    activeFilter === 'all'
      ? reports
      : reports.filter((r) => r.category === activeFilter);

  const litReportsCount = reports.filter((r) => CATEGORY_META[r.category].positive).length;
  const hazardReportsCount = reports.length - litReportsCount;

  if (!apiKey) {
    return (
      <div
        role="alert"
        className="flex min-h-screen items-center justify-center bg-[#0A0D12] p-6 text-center"
      >
        <div className="max-w-md rounded-3xl border border-red-500/35 bg-[#11161F] p-7 text-sm text-red-200">
          Missing <code className="font-mono text-amber-300">VITE_GOOGLE_MAPS_API_KEY</code>.
          Configure a restricted Client Key in <code className="font-mono">.env</code>.
        </div>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey}>
      <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#0A0D12] text-[#F4F6FA]">
        {/* Full-Bleed Dark Google Map Canvas */}
        <div className="absolute inset-0">
          <SafetyMap
            lang={lang}
            center={center}
            reports={filteredReports}
            safeHavens={safeHavens}
            routes={scoredRoutes}
            selectedRouteIdx={selectedRouteIdx}
            dropPinMode={dropPinMode}
            pendingPinLocation={pendingPinLocation}
            livePosition={livePosition}
            liveHeading={liveHeading}
            followUser={followUser}
            currentUserId={user?.uid ?? null}
            onMapClickLocation={(pos) => {
              setPendingPinLocation(pos);
              setShowReportModal(true);
            }}
            onToggleHelpful={handleToggleHelpful}
            onDeleteReport={handleDeleteReport}
          />
        </div>

        {/* Live Navigation HUD (shown when GPS or Demo Simulation is active) */}
        <AnimatePresence>
          {liveTrackingMode !== 'off' && activeRoute && (
            <motion.div
              initial={{ opacity: 0, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              className="fixed left-1/2 top-[calc(4.5rem+env(safe-area-inset-top))] -translate-x-1/2 sm:left-auto sm:right-5 sm:top-20 sm:translate-x-0 z-30 w-[92%] max-w-sm lantern-panel rounded-2xl p-3.5 shadow-2xl border border-sky-400/35"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-400 text-slate-950">
                    <Navigation className="h-3.5 w-3.5 fill-slate-950" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <span>
                        {liveTrackingMode === 'gps'
                          ? isTa
                            ? 'நேரடி GPS பயணம்'
                            : 'Live GPS Tracking'
                          : isTa
                            ? 'டெமோ வழிப் பயணம்'
                            : 'Simulated Walk'}
                      </span>
                      <span className="font-mono text-[11px] text-sky-300">
                        {routeProgress?.progressPercent ?? 0}%
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300 truncate">
                      {routeProgress?.arrived
                        ? isTa
                          ? 'சேரும் இடத்தை அடைந்துவிட்டீர்கள்!'
                          : 'You have arrived safely!'
                        : routeProgress?.offRoute
                          ? isTa
                            ? `எச்சரிக்கை: பாதையில் இருந்து ${routeProgress.distanceFromRouteMeters}மீ விலகியுள்ளீர்கள்`
                            : `Off route by ${routeProgress.distanceFromRouteMeters}m`
                          : isTa
                            ? `மீதம்: ${formatDistance(routeProgress?.remainingMeters ?? activeRoute.distanceMeters, true)} · ${formatDuration(routeProgress?.remainingSeconds ?? activeRoute.durationSeconds, true)}`
                            : `Remaining: ${formatDistance(routeProgress?.remainingMeters ?? activeRoute.distanceMeters, false)} · ${formatDuration(routeProgress?.remainingSeconds ?? activeRoute.durationSeconds, false)}`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setFollowUser((f) => !f)}
                    title={isTa ? 'கேமரா பின்பற்று' : 'Follow camera'}
                    className={`rounded-xl p-2 text-xs transition-colors cursor-pointer ${
                      followUser
                        ? 'bg-sky-400 text-slate-950'
                        : 'bg-white/10 text-slate-300 hover:bg-white/20'
                    }`}
                  >
                    <LocateFixed className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLiveTrackingMode('off');
                      setLivePosition(null);
                      setLiveHeading(null);
                    }}
                    title={isTa ? 'நிறுத்து' : 'Stop tracking'}
                    className="rounded-xl bg-red-600/90 p-2 text-white hover:bg-red-500 cursor-pointer"
                  >
                    <Square className="h-3.5 w-3.5 fill-white" />
                  </button>
                </div>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    routeProgress?.offRoute
                      ? 'bg-red-400'
                      : routeProgress?.arrived
                        ? 'bg-emerald-400'
                        : 'bg-sky-400'
                  }`}
                  style={{ width: `${routeProgress?.progressPercent ?? 0}%` }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top Floating Status & Action Bar */}
        <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 pb-2 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:p-5">
          <div className="pointer-events-auto lantern-panel flex items-center gap-3 rounded-2xl px-3.5 py-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400 text-slate-950 shadow-sm">
              <Lightbulb className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-white">
                <span>SafeWay</span>
                <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 border border-emerald-400/25">
                  LIVE
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-400">
                {isTa
                  ? `${litReportsCount} வெளிச்ச வழிகள் · ${hazardReportsCount} இருள் எச்சரிக்கைகள்`
                  : `${litReportsCount} lit spots · ${hazardReportsCount} dark alerts`}
              </p>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (dropPinMode) {
                  setDropPinMode(false);
                  setPendingPinLocation(null);
                } else {
                  setDropPinMode(true);
                  showToast(
                    isTa
                      ? 'மேப்பில் எந்த இடத்திலும் தட்டிப் பாதுகாப்புப் பின் சேர்க்கவும்'
                      : 'Tap anywhere on the map to drop a safety pin'
                  );
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-bold shadow-lg transition-all cursor-pointer ${
                dropPinMode
                  ? 'bg-amber-400 text-slate-950 ring-4 ring-amber-400/30'
                  : 'lantern-panel text-amber-300 hover:bg-white/10'
              }`}
            >
              <MapPinPlus className="h-4 w-4" />
              <span className="hidden sm:inline">
                {dropPinMode
                  ? isTa
                    ? 'மேப்பில் தட்டவும்…'
                    : 'Tap Map…'
                  : isTa
                    ? 'பின் சேர்'
                    : 'Drop Pin'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowSosModal(true)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-red-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-lg shadow-red-950/50 hover:bg-red-500 transition-colors cursor-pointer"
            >
              <PhoneCall className="h-4 w-4" />
              <span>SOS</span>
            </button>

            <button
              type="button"
              onClick={() => setLang((l) => (l === 'ta' ? 'en' : 'ta'))}
              className="lantern-panel rounded-2xl px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              {isTa ? 'EN' : 'தமிழ்'}
            </button>

            {authReady &&
              (user ? (
                <button
                  type="button"
                  onClick={() => signOut(auth)}
                  title={user.email ?? ''}
                  className="lantern-panel inline-flex items-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">{user.displayName?.split(' ')[0]}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void ensureSignedIn()}
                  className="lantern-panel inline-flex items-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-semibold text-amber-300 hover:bg-white/10 cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">{isTa ? 'உள்நுழைக' : 'Sign in'}</span>
                </button>
              ))}
          </div>
        </header>

        {/* Visible Error / Popup Alert Banner */}
        <AnimatePresence>
          {(errorBanner || authBanner === 'popup-fallback') && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              role="alert"
              className="fixed left-1/2 top-20 z-40 w-[92%] max-w-md -translate-x-1/2 rounded-2xl border border-red-500/40 bg-[#1A0E12]/95 px-4 py-3 text-xs text-red-100 shadow-2xl backdrop-blur-md flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-red-400 shrink-0" />
                <span>
                  {errorBanner ||
                    (isTa
                      ? 'உள்நுழைவு சாளரம் தடுக்கப்பட்டுள்ளது. முழு உலாவியில் திறக்கவும்.'
                      : 'Sign-in popup blocked. Open in a browser tab.')}
                </span>
              </div>
              {authBanner === 'popup-fallback' && standaloneUrl ? (
                <a
                  href={standaloneUrl.toString()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-amber-300 underline shrink-0"
                >
                  <span>{isTa ? 'திறக்க' : 'Open'}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  className="text-red-300 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="fixed bottom-6 right-6 z-40 hidden sm:flex items-center gap-2 rounded-2xl border border-amber-400/35 bg-[#11161F]/95 px-4 py-2.5 text-xs font-semibold text-amber-200 shadow-xl backdrop-blur-md"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>{toast}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Left Command Dock (Desktop) / Collapsible Bottom Sheet (Mobile) */}
        <aside className="fixed bottom-0 left-0 right-0 z-20 sm:bottom-5 sm:left-5 sm:right-auto sm:top-20 sm:w-[390px] flex flex-col">
          <div className="lantern-panel flex flex-col rounded-t-3xl sm:rounded-3xl max-h-[62dvh] sm:max-h-full overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0">
            {/* Mobile Sheet Handle */}
            <button
              type="button"
              onClick={() => setMobileSheetOpen((o) => !o)}
              className="flex sm:hidden items-center justify-between px-5 py-3 border-b border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              <span>
                {isTa ? 'பாதுகாப்பு வழி & மேப் கருவிகள்' : 'Safe Route & Map Controls'}
              </span>
              {mobileSheetOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            </button>

            {mobileSheetOpen && (
              <>
                {/* Animated Pill Tabs */}
                <div className="p-2 border-b border-white/10 grid grid-cols-3 gap-1 bg-black/20">
                  {(
                    [
                      { id: 'route', ta: 'பாதுகாப்பு வழி', en: 'Safe Route', icon: Navigation },
                      { id: 'pins', ta: 'தெருப் பின்', en: 'Street Pins', icon: Lightbulb },
                      { id: 'trips', ta: 'பயணப் பதிவு', en: 'Check-ins', icon: ShieldCheck },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = panelTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPanelTab(item.id)}
                        className={`relative flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors cursor-pointer ${
                          active ? 'text-slate-950' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="dock-tab-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-xl bg-amber-400"
                          />
                        )}
                        <Icon className="relative z-10 h-3.5 w-3.5" />
                        <span className="relative z-10">{isTa ? item.ta : item.en}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Panel Body */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {panelTab === 'route' && (
                    <div className="space-y-3.5">
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <div className="flex-1">
                            <PlaceSearchInput
                              value={originText}
                              placeholder={isTa ? 'எங்கிருந்து (Origin)?' : 'Starting point...'}
                              biasCenter={center}
                              dotColor="#F59E0B"
                              onChangeText={(txt) => {
                                setOriginText(txt);
                                setOriginPlaceId(null);
                                setOriginCoords(null);
                              }}
                              onSelectPlace={(p) => {
                                setOriginPlaceId(p.placeId);
                                if (p.location) {
                                  setOriginCoords(p.location);
                                  setCenter(p.location);
                                }
                              }}
                              onError={(msg) => setErrorBanner(msg)}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleUseGps}
                            title={isTa ? 'தற்போதைய GPS' : 'Use my GPS'}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-[#171E2A] text-amber-400 hover:bg-white/10 cursor-pointer"
                          >
                            <Crosshair className="h-4 w-4" />
                          </button>
                        </div>

                        <PlaceSearchInput
                          value={destText}
                          placeholder={isTa ? 'எங்கே செல்ல வேண்டும்?' : 'Where are you heading?'}
                          biasCenter={center}
                          dotColor="#10B981"
                          onChangeText={(txt) => {
                            setDestText(txt);
                            setDestPlaceId(null);
                            setDestCoords(null);
                          }}
                          onSelectPlace={(p) => {
                            setDestPlaceId(p.placeId);
                            if (p.location) setDestCoords(p.location);
                          }}
                          onError={(msg) => setErrorBanner(msg)}
                        />
                      </div>

                      {/* Travel Modes */}
                      <div className="grid grid-cols-4 gap-1.5">
                        {(['WALK', 'TWO_WHEELER', 'DRIVE', 'TRANSIT'] as TravelMode[]).map((m) => {
                          const active = travelMode === m;
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setTravelMode(m)}
                              className={`rounded-xl py-1.5 text-[11px] font-semibold border transition-all cursor-pointer ${
                                active
                                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                              }`}
                            >
                              {isTa ? TRAVEL_MODE_LABELS[m].ta : TRAVEL_MODE_LABELS[m].en}
                            </button>
                          );
                        })}
                      </div>

                      {/* Search & Safe Havens Buttons */}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleFindSafeRoutes()}
                          disabled={loadingRoutes}
                          className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <Compass className="h-4 w-4" />
                          <span>
                            {loadingRoutes
                              ? isTa
                                ? 'கணக்கிடுகிறது…'
                                : 'Scoring…'
                              : isTa
                                ? 'பாதுகாப்பான வழி காட்டு'
                                : 'Find Safe Routes'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void fetchNearbyHavens(destCoords || originCoords || center)}
                          disabled={loadingHavens}
                          title={isTa ? 'அருகிலுள்ள 24/7 பாதுகாப்பு மையங்கள்' : 'Nearby 24/7 Safe Havens'}
                          className="inline-flex items-center gap-1.5 rounded-2xl border border-sky-400/30 bg-sky-500/15 px-3 py-2.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                        >
                          <Building2 className="h-4 w-4" />
                          <span>{loadingHavens ? '…' : isTa ? 'உதவி மையம்' : 'Havens'}</span>
                        </button>
                      </div>

                      {/* Quick Demo Routes */}
                      {scoredRoutes.length === 0 && (
                        <div className="space-y-1.5 pt-1">
                          <div className="text-[11px] font-medium text-slate-400">
                            {isTa ? 'உடனே சோதித்துப் பார்க்க:' : 'Try a quick corridor:'}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {QUICK_HUBS[lang].map((hub) => (
                              <button
                                key={hub.name}
                                type="button"
                                onClick={() => {
                                  setOriginText(hub.origin);
                                  setDestText(hub.destination);
                                  setOriginPlaceId(null);
                                  setDestPlaceId(null);
                                  void handleFindSafeRoutes(hub.origin, hub.destination, hub.center);
                                }}
                                className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:border-amber-400/40 hover:bg-white/10 transition-colors cursor-pointer"
                              >
                                {hub.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Scored Routes List */}
                      {scoredRoutes.length > 0 && (
                        <div className="space-y-2.5 pt-1">
                          {scoredRoutes.map((r, i) => {
                            const selected = r.index === selectedRouteIdx;
                            return (
                              <motion.button
                                key={r.index}
                                type="button"
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.06 }}
                                onClick={() => setSelectedRouteIdx(r.index)}
                                className={`w-full rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                                  selected
                                    ? 'border-emerald-400/60 bg-emerald-500/10'
                                    : 'border-white/10 bg-white/5 hover:bg-white/10'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase ${
                                          r.tag === 'safest'
                                            ? 'bg-emerald-500 text-slate-950'
                                            : r.tag === 'fastest'
                                              ? 'bg-amber-400 text-slate-950'
                                              : 'bg-sky-400 text-slate-950'
                                        }`}
                                      >
                                        {r.tag === 'safest'
                                          ? isTa
                                            ? 'மிகப் பாதுகாப்பானது'
                                            : 'Safest'
                                          : r.tag === 'fastest'
                                            ? isTa
                                              ? 'வேகமானது'
                                              : 'Fastest'
                                            : isTa
                                              ? 'சமநிலை'
                                              : 'Balanced'}
                                      </span>
                                      <span className="font-mono text-xs font-bold text-white">
                                        {r.durationText}
                                      </span>
                                      <span className="font-mono text-[11px] text-slate-400">
                                        · {r.distanceText}
                                      </span>
                                    </div>
                                    <div className="text-xs text-slate-300 truncate">
                                      {r.description}
                                    </div>
                                    <div className="flex flex-wrap gap-2.5 text-[11px] text-slate-400">
                                      <span className="inline-flex items-center gap-1 text-amber-300">
                                        <Lightbulb className="h-3 w-3" /> {r.lightingScore}%
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-emerald-300">
                                        <Users className="h-3 w-3" /> {r.crowdScore}%
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-sky-300">
                                        <Shield className="h-3 w-3" /> {r.safeHavenHits}{' '}
                                        {isTa ? 'மையம்' : 'havens'}
                                      </span>
                                    </div>
                                  </div>
                                  <SafetyGauge score={r.safetyScore} />
                                </div>
                              </motion.button>
                            );
                          })}

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (liveTrackingMode === 'gps') {
                                  setLiveTrackingMode('off');
                                  setLivePosition(null);
                                } else {
                                  setFollowUser(true);
                                  setLiveTrackingMode('gps');
                                }
                              }}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                                liveTrackingMode === 'gps'
                                  ? 'bg-red-600 text-white'
                                  : 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                              }`}
                            >
                              <Navigation className="h-3.5 w-3.5" />
                              <span>
                                {liveTrackingMode === 'gps'
                                  ? isTa
                                    ? 'GPS நிறுத்து'
                                    : 'Stop GPS'
                                  : isTa
                                    ? 'நேரடி GPS பயணம்'
                                    : 'Start Live GPS'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (liveTrackingMode === 'sim') {
                                  setLiveTrackingMode('off');
                                  setLivePosition(null);
                                } else {
                                  setFollowUser(true);
                                  setLiveTrackingMode('sim');
                                }
                              }}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                                liveTrackingMode === 'sim'
                                  ? 'border-red-400/50 bg-red-500/20 text-red-200'
                                  : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              <Play className="h-3.5 w-3.5" />
                              <span>
                                {liveTrackingMode === 'sim'
                                  ? isTa
                                    ? 'டெமோ நிறுத்து'
                                    : 'Stop Demo'
                                  : isTa
                                    ? 'டெமோ நடை'
                                    : 'Simulate Walk'}
                              </span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleStartCheckin()}
                            disabled={savingTrip}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/20 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 transition-colors cursor-pointer"
                          >
                            <ShieldCheck className="h-4 w-4" />
                            <span>
                              {savingTrip
                                ? isTa
                                  ? 'பதிவாகிறது…'
                                  : 'Starting…'
                                : isTa
                                  ? 'இந்தப் பாதையில் பாதுகாப்புப் பயணம் தொடங்கு'
                                  : 'Start Safe Walk Check-in'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {panelTab === 'pins' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setActiveFilter('all')}
                          className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                            activeFilter === 'all'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-white/5 text-slate-300'
                          }`}
                        >
                          {isTa ? `அனைத்தும் (${reports.length})` : `All (${reports.length})`}
                        </button>
                        {(Object.keys(CATEGORY_META) as SafetyCategory[]).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setActiveFilter(cat)}
                            className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
                              activeFilter === cat
                                ? 'border-amber-400 bg-amber-500/20 text-white'
                                : 'border-white/10 bg-white/5 text-slate-300'
                            }`}
                          >
                            {isTa ? CATEGORY_META[cat].ta : CATEGORY_META[cat].en}
                          </button>
                        ))}
                      </div>

                      {filteredReports.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400 space-y-2">
                          <p>
                            {isTa
                              ? 'இன்னும் தெருப் பதிவுகள் இல்லை. மேலே உள்ள "பின் சேர்" அழுத்தி உங்கள் பகுதியின் வெளிச்ச நிலையைப் பகிரலாம்!'
                              : 'No street pins yet. Tap "Drop Pin" above to report street lighting or crowd activity.'}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {filteredReports.slice(0, 20).map((rep) => {
                            const meta = CATEGORY_META[rep.category];
                            return (
                              <button
                                key={rep.id}
                                type="button"
                                onClick={() => setCenter({ lat: rep.lat, lng: rep.lng })}
                                className="w-full rounded-2xl border border-white/10 bg-white/5 p-3 text-left hover:bg-white/10 transition-colors cursor-pointer space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className="rounded-md px-2 py-0.5 text-[10px] font-bold text-slate-950"
                                    style={{ backgroundColor: meta.color }}
                                  >
                                    {isTa ? meta.ta : meta.en}
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-400">
                                    {isTa ? 'வெளிச்சம்' : 'Light'} {rep.lightingLevel}/5 ·{' '}
                                    {isTa ? 'கூட்டம்' : 'Crowd'} {rep.crowdLevel}/5
                                  </span>
                                </div>
                                <div className="text-xs font-semibold text-white">{rep.areaName}</div>
                                {rep.note && (
                                  <p className="text-[11px] text-slate-400 line-clamp-2">{rep.note}</p>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {panelTab === 'trips' && (
                    <div className="space-y-3">
                      {!user ? (
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center space-y-3">
                          <p className="text-xs text-slate-300">
                            {isTa
                              ? 'உங்கள் இரவுப் பயணப் பதிவுகளைப் பார்க்க Google கணக்கில் உள்நுழையவும்.'
                              : 'Sign in with Google to track your private night check-ins.'}
                          </p>
                          <button
                            type="button"
                            onClick={() => void ensureSignedIn()}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
                          >
                            <LogIn className="h-3.5 w-3.5" />
                            <span>{isTa ? 'உள்நுழைக' : 'Sign in'}</span>
                          </button>
                        </div>
                      ) : trips.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
                          {isTa
                            ? 'பாதுகாப்பான வழியைத் தேர்ந்தெடுத்து "பயணம் தொடங்கு" அழுத்தினால் இங்கே பதிவாகும்.'
                            : 'Select a safe route and start a check-in to log your trip here.'}
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {trips.map((t) => (
                            <div
                              key={t.id}
                              className="rounded-2xl border border-white/10 bg-white/5 p-3.5 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                    t.status === 'active'
                                      ? 'bg-amber-400 text-slate-950'
                                      : 'bg-emerald-500/20 text-emerald-300'
                                  }`}
                                >
                                  {t.status === 'active'
                                    ? isTa
                                      ? 'பயணத்தில்'
                                      : 'Active'
                                    : isTa
                                      ? 'சேர்ந்தாச்சு'
                                      : 'Arrived'}
                                </span>
                                <span className="font-mono text-[11px] text-emerald-300">
                                  {isTa ? 'பாதுகாப்பு' : 'Score'}: {t.safetyScore}/100
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-white">
                                {t.originLabel} → {t.destinationLabel}
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-slate-400">
                                <span>{t.durationText}</span>
                                {t.status === 'active' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleMarkArrived(t.id)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    <span>{isTa ? 'சேர்ந்துவிட்டேன்' : 'Mark Arrived'}</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Modals */}
        <AnimatePresence>
          {showReportModal && pendingPinLocation && (
            <ReportPinModal
              lang={lang}
              location={pendingPinLocation}
              saving={savingReport}
              onSubmit={handleSubmitReport}
              onClose={() => {
                setShowReportModal(false);
                setPendingPinLocation(null);
                setDropPinMode(false);
              }}
            />
          )}
        </AnimatePresence>

        {showSosModal && (
          <SosModal
            lang={lang}
            center={center}
            routeSummary={
              activeRoute
                ? `${originText || 'Start'} -> ${destText || 'Dest'} (${activeRoute.safetyScore}/100)`
                : undefined
            }
            onClose={() => setShowSosModal(false)}
          />
        )}
      </div>
    </APIProvider>
  );
}
