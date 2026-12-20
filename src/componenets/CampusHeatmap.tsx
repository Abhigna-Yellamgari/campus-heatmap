import L from 'leaflet';
import { RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  RGUKT_CAMPUS_BOUNDARY,
  RGUKT_CAMPUS_CENTER,
  RGUKT_OSM_WAY_REF,
  type CampusLocation,
  type ComplaintCategory,
  type ComplaintRecord,
  type ComplaintStatus,
} from '../types';
import { LocationCombobox } from './LocationCombobox';
import { StatusText } from './StatusText';

interface CampusHeatmapProps {
  mode: 'admin' | 'worker';
  locations: CampusLocation[];
  categories: ComplaintCategory[];
  complaints: ComplaintRecord[];
  loading: boolean;
  onRefresh: () => void;
  focusLocationId?: string | null;
}

interface HotspotGroup {
  location: CampusLocation;
  complaints: ComplaintRecord[];
  byCategory: Array<{ categoryName: string; count: number }>;
  pendingCount: number;
  activeCount: number;
  resolvedCount: number;
}

function createTextEl(tag: string, className: string, text: string): HTMLElement {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  return el;
}

function buildHotspotPopupElement(group: HotspotGroup): HTMLElement {
  const root = document.createElement('div');
  root.className = 'p-4 max-h-80 overflow-y-auto text-[#0B1F3A]';

  const header = document.createElement('div');
  header.className = 'pb-2.5 mb-2.5 border-b border-slate-200';
  header.appendChild(createTextEl('div', 'font-display font-bold text-sm text-[#0B1F3A]', group.location.buildingName));
  header.appendChild(
    createTextEl(
      'div',
      'text-xs text-slate-500 mt-0.5',
      `${group.location.locationGroup} · ${group.location.locationId}`,
    ),
  );
  header.appendChild(
    createTextEl(
      'div',
      'text-xs font-semibold text-[#0F766E] mt-1 tabular-nums',
      `${group.complaints.length} ${group.complaints.length === 1 ? 'complaint' : 'complaints'}`,
    ),
  );
  root.appendChild(header);

  const catSection = document.createElement('div');
  catSection.className = 'mb-3';
  catSection.appendChild(createTextEl('div', 'text-xs font-semibold text-slate-600 mb-1', 'Categories'));
  for (const cat of group.byCategory) {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between text-xs py-0.5';
    row.appendChild(createTextEl('span', 'text-[#0B1F3A]', cat.categoryName));
    row.appendChild(createTextEl('span', 'font-mono font-semibold text-[#0F766E] tabular-nums', String(cat.count)));
    catSection.appendChild(row);
  }
  root.appendChild(catSection);

  const listSection = document.createElement('div');
  listSection.className = 'space-y-2 border-t border-slate-200 pt-2.5';
  for (const c of group.complaints) {
    const item = document.createElement('div');
    item.className = 'text-xs space-y-0.5 pb-2 border-b border-slate-100 last:border-b-0 last:pb-0';

    const top = document.createElement('div');
    top.className = 'flex items-center justify-between gap-2';
    top.appendChild(createTextEl('span', 'font-mono font-semibold text-[#0B1F3A]', c.complaintId));
    top.appendChild(createTextEl('span', 'font-semibold text-slate-700', c.status));
    item.appendChild(top);

    item.appendChild(createTextEl('div', 'font-medium text-[#0B1F3A]', `${c.categoryName} · ${c.title}`));
    item.appendChild(createTextEl('div', 'text-slate-600 leading-snug', c.description));
    item.appendChild(
      createTextEl('div', 'text-slate-500', `Worker: ${c.assignedWorkerName ?? 'Unassigned'}`),
    );
    listSection.appendChild(item);
  }
  root.appendChild(listSection);
  return root;
}

function buildLocationRefPopup(loc: CampusLocation): HTMLElement {
  const root = document.createElement('div');
  root.className = 'p-3.5 text-[#0B1F3A]';
  root.appendChild(createTextEl('div', 'font-display font-bold text-sm', loc.buildingName));
  root.appendChild(
    createTextEl('div', 'text-xs text-slate-500 mt-0.5', `${loc.locationGroup} · ${loc.locationId}`),
  );
  root.appendChild(
    createTextEl('div', 'text-xs text-slate-600 mt-1.5', '0 matching complaints at this building'),
  );
  return root;
}

export function CampusHeatmap({
  mode,
  locations,
  categories,
  complaints,
  loading,
  onRefresh,
  focusLocationId,
}: CampusHeatmapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, L.Layer>>(new Map());

  const [filterLocationId, setFilterLocationId] = useState(focusLocationId ?? '');
  const [filterCategoryId, setFilterCategoryId] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [buildingSearch, setBuildingSearch] = useState('');

  useEffect(() => {
    if (focusLocationId) {
      setFilterLocationId(focusLocationId);
    }
  }, [focusLocationId]);

  const filteredComplaints = useMemo(() => {
    return complaints.filter((c) => {
      if (filterLocationId && c.locationId !== filterLocationId) return false;
      if (filterCategoryId && c.categoryId !== filterCategoryId) return false;
      if (filterStatus && c.status !== filterStatus) return false;
      return true;
    });
  }, [complaints, filterLocationId, filterCategoryId, filterStatus]);

  const locationMap = useMemo(() => {
    const map = new Map<string, CampusLocation>();
    for (const loc of locations) map.set(loc.locationId, loc);
    return map;
  }, [locations]);

  const hotspots = useMemo(() => {
    const byLoc = new Map<string, ComplaintRecord[]>();
    for (const c of filteredComplaints) {
      const loc = locationMap.get(c.locationId);
      if (loc && loc.latitude !== null && loc.longitude !== null) {
        const list = byLoc.get(c.locationId) ?? [];
        list.push(c);
        byLoc.set(c.locationId, list);
      }
    }

    const groups: HotspotGroup[] = [];
    for (const [locId, items] of byLoc.entries()) {
      const loc = locationMap.get(locId)!;
      const catCounts = new Map<string, number>();
      let pendingCount = 0;
      let activeCount = 0;
      let resolvedCount = 0;
      for (const item of items) {
        catCounts.set(item.categoryName, (catCounts.get(item.categoryName) ?? 0) + 1);
        if (item.status === 'Pending') pendingCount += 1;
        else if (item.status === 'Resolved') resolvedCount += 1;
        else activeCount += 1;
      }
      groups.push({
        location: loc,
        complaints: items,
        byCategory: Array.from(catCounts.entries())
          .map(([categoryName, count]) => ({ categoryName, count }))
          .sort((a, b) => b.count - a.count),
        pendingCount,
        activeCount,
        resolvedCount,
      });
    }

    return groups.sort((a, b) => b.complaints.length - a.complaints.length);
  }, [filteredComplaints, locationMap]);

  const hotspotByLocId = useMemo(() => {
    const map = new Map<string, HotspotGroup>();
    for (const g of hotspots) map.set(g.location.locationId, g);
    return map;
  }, [hotspots]);

  // Initialize Leaflet map centered on RGUKT Basar campus
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: RGUKT_CAMPUS_CENTER,
      zoom: 16,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 20,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    // Fit tightly to the core campus building area (hostels, academic blocks, sports, main gate)
    map.fitBounds(
      [
        [18.8792, 77.9163],
        [18.8851, 77.9261],
      ],
      { padding: [24, 24] },
    );

    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      markersByIdRef.current.clear();
    };
  }, []);

  // Render campus perimeter, all 36 pre-mapped buildings, and live automatic hotspots
  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    markersByIdRef.current.clear();

    // Actual RGUKT Basar campus boundary polygon (OpenStreetMap way/572516268)
    L.polygon(RGUKT_CAMPUS_BOUNDARY, {
      color: '#0B1F3A',
      weight: 1.5,
      opacity: 0.55,
      dashArray: '6 5',
      fillColor: '#0F766E',
      fillOpacity: 0.04,
      interactive: false,
    }).addTo(layerGroup);

    // Subtle reference markers for all 36 campus buildings without matching complaints
    for (const loc of locations) {
      if (loc.latitude === null || loc.longitude === null) continue;
      if (hotspotByLocId.has(loc.locationId)) continue;
      if (filterLocationId && loc.locationId !== filterLocationId) continue;

      const marker = L.circleMarker([loc.latitude, loc.longitude], {
        radius: 5,
        color: '#0B1F3A',
        weight: 1.5,
        fillColor: '#FFFFFF',
        fillOpacity: 0.95,
      });
      marker.bindTooltip(loc.buildingName, {
        direction: 'top',
        offset: [0, -6],
      });
      marker.bindPopup(buildLocationRefPopup(loc), { maxWidth: 280 });
      marker.addTo(layerGroup);
      markersByIdRef.current.set(loc.locationId, marker);
    }

    // Automatic complaint hotspots at exact building coordinates
    for (const group of hotspots) {
      const lat = group.location.latitude!;
      const lng = group.location.longitude!;
      const total = group.complaints.length;

      const bg =
        group.pendingCount > 0
          ? '#B45309'
          : group.activeCount > 0
            ? '#0F766E'
            : '#15803D';

      const size = Math.min(54, 34 + total * 3);

      // Heat halo proportional to complaint volume
      L.circle([lat, lng], {
        radius: Math.min(95, 32 + total * 12),
        color: bg,
        weight: 1,
        opacity: 0.45,
        fillColor: bg,
        fillOpacity: 0.18,
        interactive: false,
      }).addTo(layerGroup);

      const iconEl = document.createElement('div');
      iconEl.className = 'flex items-center justify-center rounded-full text-white font-mono font-semibold border-2 border-white shadow-md tabular-nums';
      iconEl.style.width = `${size}px`;
      iconEl.style.height = `${size}px`;
      iconEl.style.backgroundColor = bg;
      iconEl.style.fontSize = '13px';
      iconEl.textContent = String(total);

      const marker = L.marker([lat, lng], {
        icon: L.divIcon({
          className: 'rgukt-hotspot-icon',
          html: iconEl.outerHTML,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        }),
      });

      marker.bindTooltip(`${group.location.buildingName} (${total})`, {
        direction: 'top',
        offset: [0, -size / 2],
      });
      marker.bindPopup(buildHotspotPopupElement(group), { maxWidth: 340 });
      marker.addTo(layerGroup);
      markersByIdRef.current.set(group.location.locationId, marker);
    }

    if (filterLocationId) {
      const selectedLoc = locationMap.get(filterLocationId);
      if (selectedLoc && selectedLoc.latitude !== null && selectedLoc.longitude !== null) {
        map.setView([selectedLoc.latitude, selectedLoc.longitude], 18);
        const marker = markersByIdRef.current.get(selectedLoc.locationId);
        if (marker && 'openPopup' in marker) {
          (marker as L.Layer & { openPopup: () => void }).openPopup();
        }
      }
    }
  }, [hotspots, hotspotByLocId, locations, filterLocationId, locationMap]);

  const focusLocation = (loc: CampusLocation) => {
    if (!mapRef.current || loc.latitude === null || loc.longitude === null) return;
    mapRef.current.setView([loc.latitude, loc.longitude], 18, { animate: true });
    const marker = markersByIdRef.current.get(loc.locationId);
    if (marker && 'openPopup' in marker) {
      (marker as L.Layer & { openPopup: () => void }).openPopup();
    }
  };

  const handleResetView = () => {
    setFilterLocationId('');
    setFilterCategoryId('');
    setFilterStatus('');
    mapRef.current?.fitBounds(
      [
        [18.8792, 77.9163],
        [18.8851, 77.9261],
      ],
      { padding: [24, 24] },
    );
  };

  const sidebarLocations = useMemo(() => {
    const q = buildingSearch.trim().toLowerCase();
    return locations
      .filter((loc) => {
        if (!q) return true;
        return (
          loc.buildingName.toLowerCase().includes(q) ||
          loc.locationGroup.toLowerCase().includes(q) ||
          loc.locationId.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const countA = hotspotByLocId.get(a.locationId)?.complaints.length ?? 0;
        const countB = hotspotByLocId.get(b.locationId)?.complaints.length ?? 0;
        if (countA !== countB) return countB - countA;
        return a.locationId.localeCompare(b.locationId);
      });
  }, [locations, buildingSearch, hotspotByLocId]);

  const statuses: ComplaintStatus[] =
    mode === 'worker'
      ? ['Assigned', 'In Progress', 'Resolved']
      : ['Pending', 'Assigned', 'In Progress', 'Resolved'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
            RGUKT Basar Campus Heatmap
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {mode === 'admin'
              ? 'All 36 campus buildings are pre-mapped inside the RGUKT Basar boundary. Reported complaints automatically appear as hotspots.'
              : 'Your assigned complaints are highlighted automatically at their RGUKT Basar building locations.'}
            {' '}
            <span className="font-mono text-xs text-slate-500">{RGUKT_OSM_WAY_REF}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(filterLocationId || filterCategoryId || filterStatus) && (
            <button
              type="button"
              onClick={handleResetView}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Reset View
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#122B4E] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Map</span>
          </button>
        </div>
      </div>

      {/* Filters Row */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Location</label>
          <LocationCombobox
            locations={locations}
            value={filterLocationId}
            onChange={setFilterLocationId}
            allowEmptyLabel="All 36 campus locations"
          />
        </div>
        <div>
          <label htmlFor="map-filter-cat" className="block text-xs font-semibold text-slate-600 mb-1">
            Category
          </label>
          <select
            id="map-filter-cat"
            value={filterCategoryId}
            onChange={(e) => setFilterCategoryId(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat.categoryId} value={cat.categoryId}>
                {cat.categoryName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="map-filter-status" className="block text-xs font-semibold text-slate-600 mb-1">
            Status
          </label>
          <select
            id="map-filter-status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
          >
            <option value="">All statuses</option>
            {statuses.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Map + Campus Locations Side Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div
            ref={mapContainerRef}
            className="w-full h-[540px] sm:h-[580px]"
            aria-label="RGUKT Basar interactive campus map"
          />

          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-amber-700 inline-block" aria-hidden="true" />
                <span>Pending</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-[#0F766E] inline-block" aria-hidden="true" />
                <span>Assigned / In Progress</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-emerald-700 inline-block" aria-hidden="true" />
                <span>Resolved</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full border-2 border-[#0B1F3A] bg-white inline-block" aria-hidden="true" />
                <span>Campus Building (0 active)</span>
              </span>
            </div>
            <div className="font-mono text-slate-500 tabular-nums">
              {hotspots.length} active hotspots · {filteredComplaints.length} complaints
            </div>
          </div>
        </div>

        {/* Side Panel: Active Hotspots & Quick Jump to Any Campus Building */}
        <div className="xl:col-span-4 space-y-5">
          {hotspots.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h2 className="font-display text-sm font-bold text-[#0B1F3A] mb-2">
                Active Hotspots
              </h2>
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                {hotspots.map((g) => (
                  <button
                    key={g.location.locationId}
                    type="button"
                    onClick={() => focusLocation(g.location)}
                    className="w-full py-2.5 text-left hover:bg-slate-50 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0B1F3A] truncate">
                        {g.location.buildingName}
                      </span>
                      <span className="font-mono font-bold text-[#0F766E] shrink-0 tabular-nums">
                        {g.complaints.length}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {g.byCategory.map((c) => `${c.categoryName} (${c.count})`).join(' · ')}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusText
                        status={
                          g.pendingCount > 0
                            ? 'Pending'
                            : g.activeCount > 0
                              ? 'In Progress'
                              : 'Resolved'
                        }
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="font-display text-sm font-bold text-[#0B1F3A]">
                RGUKT Basar Buildings
              </h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {locations.length} mapped
              </span>
            </div>
            <input
              type="text"
              value={buildingSearch}
              onChange={(e) => setBuildingSearch(e.target.value)}
              placeholder="Jump to hostel, block, or facility..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-[#0B1F3A] mb-3 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
            />
            <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100">
              {sidebarLocations.map((loc) => {
                const count = hotspotByLocId.get(loc.locationId)?.complaints.length ?? 0;
                return (
                  <button
                    key={loc.locationId}
                    type="button"
                    onClick={() => focusLocation(loc)}
                    className="w-full py-2.5 text-left flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#0B1F3A] truncate">
                        {loc.buildingName}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {loc.locationGroup} · <span className="font-mono">{loc.locationId}</span>
                      </div>
                    </div>
                    {count > 0 && (
                      <span className="font-mono text-xs font-bold text-[#0F766E] shrink-0 tabular-nums">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
