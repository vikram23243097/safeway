import { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Building2,
  Eye,
  Lightbulb,
  Moon,
  Navigation,
  Shield,
  ThumbsUp,
  Trash2,
  Users,
} from 'lucide-react';
import { CATEGORY_META, DEFAULT_CENTER } from '../data/safetyContent';
import type {
  LatLng,
  Lang,
  SafeHavenPlace,
  SafetyCategory,
  SafetyReportDoc,
  ScoredRoute,
} from '../types';

interface SafetyMapProps {
  lang: Lang;
  center: LatLng;
  reports: SafetyReportDoc[];
  safeHavens: SafeHavenPlace[];
  routes: ScoredRoute[];
  selectedRouteIdx: number;
  dropPinMode: boolean;
  pendingPinLocation: LatLng | null;
  livePosition: LatLng | null;
  liveHeading: number | null;
  followUser: boolean;
  currentUserId: string | null;
  onMapClickLocation: (pos: LatLng) => void;
  onToggleHelpful: (report: SafetyReportDoc) => Promise<void>;
  onDeleteReport: (id: string) => Promise<void>;
}

function CategoryIcon({ category, className }: { category: SafetyCategory; className?: string }) {
  switch (category) {
    case 'street_light':
      return <Lightbulb className={className} />;
    case 'busy_crowd':
      return <Users className={className} />;
    case 'safe_haven':
      return <Shield className={className} />;
    case 'dark_spot':
      return <Moon className={className} />;
    case 'isolated':
      return <AlertTriangle className={className} />;
  }
}

function RoutePolylineOverlay({
  routes,
  selectedRouteIdx,
}: {
  routes: ScoredRoute[];
  selectedRouteIdx: number;
}) {
  const map = useMap();
  const geometryLib = useMapsLibrary('geometry');

  useEffect(() => {
    if (!map || !geometryLib || routes.length === 0) return;

    const lines: google.maps.Polyline[] = [];
    const bounds = new google.maps.LatLngBounds();
    let hasBounds = false;

    // Draw unselected routes first, then selected route on top
    const ordered = [...routes].sort((a, b) =>
      a.index === selectedRouteIdx ? 1 : b.index === selectedRouteIdx ? -1 : 0
    );

    for (const r of ordered) {
      if (!r.encodedPolyline) continue;
      const path = geometryLib.encoding.decodePath(r.encodedPolyline);
      path.forEach((pt) => {
        bounds.extend(pt);
        hasBounds = true;
      });
      const isSelected = r.index === selectedRouteIdx;
      const strokeColor =
        r.tag === 'safest' ? '#10B981' : r.tag === 'fastest' ? '#F59E0B' : '#38BDF8';

      if (isSelected) {
        // Subtle outer glow polyline
        lines.push(
          new google.maps.Polyline({
            path,
            map,
            strokeColor,
            strokeOpacity: 0.28,
            strokeWeight: 12,
            zIndex: 9,
          })
        );
      }

      lines.push(
        new google.maps.Polyline({
          path,
          map,
          strokeColor: isSelected ? strokeColor : '#64748B',
          strokeOpacity: isSelected ? 0.95 : 0.45,
          strokeWeight: isSelected ? 5 : 3.5,
          zIndex: isSelected ? 10 : 5,
        })
      );
    }

    if (hasBounds) {
      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 640;
      map.fitBounds(
        bounds,
        isDesktop
          ? { top: 84, right: 40, bottom: 90, left: 420 }
          : { top: 76, right: 20, bottom: 260, left: 20 }
      );
    }

    return () => {
      lines.forEach((l) => l.setMap(null));
    };
  }, [map, geometryLib, routes, selectedRouteIdx]);

  return null;
}

function MapPanController({
  center,
  livePosition,
  followUser,
}: {
  center: LatLng;
  livePosition: LatLng | null;
  followUser: boolean;
}) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    if (followUser && livePosition) {
      map.panTo(livePosition);
    }
  }, [map, followUser, livePosition?.lat, livePosition?.lng]);

  useEffect(() => {
    if (!map || (followUser && livePosition)) return;
    map.panTo(center);
  }, [map, center.lat, center.lng, followUser, livePosition]);

  return null;
}

export function SafetyMap({
  lang,
  center,
  reports,
  safeHavens,
  routes,
  selectedRouteIdx,
  dropPinMode,
  pendingPinLocation,
  livePosition,
  liveHeading,
  followUser,
  currentUserId,
  onMapClickLocation,
  onToggleHelpful,
  onDeleteReport,
}: SafetyMapProps) {
  const isTa = lang === 'ta';
  const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';

  const [selectedReport, setSelectedReport] = useState<SafetyReportDoc | null>(null);
  const [selectedHaven, setSelectedHaven] = useState<SafeHavenPlace | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
      setAuthError(
        isTa
          ? 'Google Maps அங்கீகாரப் பிழை (gm_authFailure). API Key கட்டுப்பாடுகளைச் சரிபார்க்கவும்.'
          : 'Google Maps authentication failed (gm_authFailure). Please check key restrictions.'
      );
    };
  }, [isTa]);

  if (authError) {
    return (
      <div
        role="alert"
        className="flex h-full w-full items-center justify-center bg-[#0A0D12] p-6 text-center"
      >
        <div className="max-w-md rounded-2xl border border-red-500/40 bg-red-950/50 p-6 text-sm text-red-200">
          {authError}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative h-full w-full ${dropPinMode ? 'cursor-crosshair' : ''}`}>
      <Map
        defaultCenter={center ?? DEFAULT_CENTER}
        defaultZoom={13}
        mapId={mapId}
        colorScheme="DARK"
        internalUsageAttributionIds={['gmp_git_agentskills_v1']}
        gestureHandling="greedy"
        disableDefaultUI
        zoomControl
        style={{ width: '100%', height: '100%' }}
        onClick={(e) => {
          if (e.detail.latLng) {
            setSelectedReport(null);
            setSelectedHaven(null);
            if (dropPinMode) {
              onMapClickLocation({
                lat: e.detail.latLng.lat,
                lng: e.detail.latLng.lng,
              });
            }
          }
        }}
      >
        <MapPanController
          center={center}
          livePosition={livePosition}
          followUser={followUser}
        />
        <RoutePolylineOverlay routes={routes} selectedRouteIdx={selectedRouteIdx} />

        {/* Live Animated Traveler Beacon */}
        {livePosition && (
          <AdvancedMarker position={livePosition} zIndex={50}>
            <div className="relative flex h-12 w-12 items-center justify-center">
              <span className="absolute inset-0 rounded-full bg-sky-400/45 animate-beacon" />
              <div
                className="relative flex h-8 w-8 items-center justify-center rounded-full bg-sky-400 text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.8)] ring-[3px] ring-white transition-transform duration-300"
                style={{
                  transform:
                    liveHeading !== null ? `rotate(${Math.round(liveHeading)}deg)` : undefined,
                }}
              >
                <Navigation className="h-4 w-4 fill-slate-950" />
              </div>
            </div>
          </AdvancedMarker>
        )}

        {/* Pending drop pin preview */}
        {pendingPinLocation && (
          <AdvancedMarker position={pendingPinLocation}>
            <div className="relative flex h-9 w-9 items-center justify-center">
              <span className="absolute inset-0 rounded-full bg-amber-400/50 animate-beacon" />
              <div className="relative flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-lg ring-2 ring-white">
                <Eye className="h-4 w-4" />
              </div>
            </div>
          </AdvancedMarker>
        )}

        {/* Community Street Safety Pins */}
        {reports.map((rep) => {
          const meta = CATEGORY_META[rep.category];
          return (
            <AdvancedMarker
              key={rep.id}
              position={{ lat: rep.lat, lng: rep.lng }}
              title={rep.areaName}
              onClick={() => {
                setSelectedHaven(null);
                setSelectedReport(rep);
              }}
            >
              <div className="relative flex h-8 w-8 items-center justify-center group cursor-pointer">
                {meta.positive && (
                  <span
                    className="absolute inset-0 rounded-full opacity-30 group-hover:opacity-60 transition-opacity"
                    style={{ backgroundColor: meta.color }}
                  />
                )}
                <div
                  className="relative flex h-7 w-7 items-center justify-center rounded-full text-slate-950 shadow-md ring-2 ring-[#0A0D12] transition-transform group-hover:scale-110"
                  style={{ backgroundColor: meta.color }}
                >
                  <CategoryIcon category={rep.category} className="h-3.5 w-3.5" />
                </div>
              </div>
            </AdvancedMarker>
          );
        })}

        {/* Nearby 24/7 Safe Havens (Police, Hospital, Pharmacy, Transit) */}
        {safeHavens.map((haven) => (
          <AdvancedMarker
            key={haven.id}
            position={haven.position}
            title={haven.name}
            onClick={() => {
              setSelectedReport(null);
              setSelectedHaven(haven);
            }}
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-sky-400 text-slate-950 shadow-md ring-2 ring-[#0A0D12] hover:scale-110 transition-transform cursor-pointer">
              <Building2 className="h-3.5 w-3.5" />
            </div>
          </AdvancedMarker>
        ))}

        {/* Report InfoWindow */}
        {selectedReport && (
          <InfoWindow
            position={{ lat: selectedReport.lat, lng: selectedReport.lng }}
            onCloseClick={() => setSelectedReport(null)}
          >
            <div className="min-w-[210px] max-w-[260px] p-1 text-slate-900 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-bold text-slate-950"
                  style={{ backgroundColor: CATEGORY_META[selectedReport.category].color }}
                >
                  {isTa
                    ? CATEGORY_META[selectedReport.category].ta
                    : CATEGORY_META[selectedReport.category].en}
                </span>
                <span className="text-[10px] text-slate-500">
                  {new Date(selectedReport.createdAt).toLocaleDateString()}
                </span>
              </div>
              <div className="text-sm font-bold text-slate-900">{selectedReport.areaName}</div>
              <div className="flex gap-3 text-xs text-slate-600">
                <span>
                  {isTa ? 'வெளிச்சம்' : 'Light'}: <strong>{selectedReport.lightingLevel}/5</strong>
                </span>
                <span>
                  {isTa ? 'கூட்டம்' : 'Crowd'}: <strong>{selectedReport.crowdLevel}/5</strong>
                </span>
              </div>
              {selectedReport.note && (
                <p className="text-xs text-slate-700 leading-snug">{selectedReport.note}</p>
              )}
              <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => void onToggleHelpful(selectedReport)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-amber-100 px-2.5 py-1 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <ThumbsUp className="h-3 w-3" />
                  <span>
                    {isTa ? 'சரி' : 'Confirm'} ({selectedReport.helpfulCount})
                  </span>
                </button>
                {currentUserId === selectedReport.ownerId && (
                  <button
                    type="button"
                    onClick={() => {
                      void onDeleteReport(selectedReport.id);
                      setSelectedReport(null);
                    }}
                    className="rounded-lg p-1 text-red-600 hover:bg-red-50 cursor-pointer"
                    title={isTa ? 'நீக்கு' : 'Delete'}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </InfoWindow>
        )}

        {/* Safe Haven InfoWindow */}
        {selectedHaven && (
          <InfoWindow
            position={selectedHaven.position}
            onCloseClick={() => setSelectedHaven(null)}
          >
            <div className="min-w-[200px] max-w-[250px] p-1 text-slate-900 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-700">
                {selectedHaven.type.replace(/_/g, ' ')}
              </div>
              <div className="text-sm font-bold text-slate-900">{selectedHaven.name}</div>
              <div className="text-xs text-slate-600">{selectedHaven.address}</div>
              {selectedHaven.openNow !== undefined && (
                <div
                  className={`text-xs font-semibold ${
                    selectedHaven.openNow ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {selectedHaven.openNow
                    ? isTa
                      ? 'இப்போது திறந்துள்ளது'
                      : 'Open now'
                    : isTa
                      ? 'நேரம் சரிபார்க்கவும்'
                      : 'Check hours'}
                </div>
              )}
            </div>
          </InfoWindow>
        )}
      </Map>
    </div>
  );
}
