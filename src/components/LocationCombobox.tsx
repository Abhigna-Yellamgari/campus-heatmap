import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CampusLocation, LocationGroup } from '../types';

interface LocationComboboxProps {
  locations: CampusLocation[];
  value: string;
  onChange: (locationId: string) => void;
  placeholder?: string;
  allowEmptyLabel?: string;
  id?: string;
}

const GROUP_ORDER: LocationGroup[] = [
  'Boys Hostels',
  'Girls Hostels',
  'Department Blocks',
  'Other Campus Locations',
];

export function LocationCombobox({
  locations,
  value,
  onChange,
  placeholder = 'Search RGUKT Basar building...',
  allowEmptyLabel,
  id,
}: LocationComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = locations.find((l) => l.locationId === value);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? locations.filter(
          (l) =>
            l.buildingName.toLowerCase().includes(q) ||
            l.locationGroup.toLowerCase().includes(q) ||
            l.locationId.toLowerCase().includes(q),
        )
      : locations;

    return GROUP_ORDER.map((group) => ({
      group,
      items: filtered.filter((item) => item.locationGroup === group),
    })).filter((section) => section.items.length > 0);
  }, [locations, query]);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-left hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E] focus:border-[#0F766E] cursor-pointer"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={`truncate ${selected ? 'text-[#0B1F3A] font-medium' : 'text-slate-500'}`}>
          {selected
            ? `${selected.buildingName}`
            : allowEmptyLabel || placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg z-40 overflow-hidden">
          <div className="p-2 border-b border-slate-100 flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 ml-1 shrink-0" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type building, hostel, or block name..."
              className="w-full py-1.5 pr-2 text-sm text-[#0B1F3A] placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <div className="max-h-72 overflow-y-auto py-1" role="listbox">
            {allowEmptyLabel && !query.trim() && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="w-full px-3.5 py-2 text-sm text-left text-slate-700 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
              >
                <span>{allowEmptyLabel}</span>
                {!value && <Check className="w-4 h-4 text-[#0F766E]" />}
              </button>
            )}

            {grouped.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-slate-500">
                No campus location matches "{query}".
              </div>
            ) : (
              grouped.map((section) => (
                <div key={section.group}>
                  <div className="px-3.5 pt-2.5 pb-1 text-xs font-semibold text-slate-500 bg-slate-50/70">
                    {section.group}
                  </div>
                  {section.items.map((loc) => {
                    const isSelected = loc.locationId === value;
                    return (
                      <button
                        key={loc.locationId}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onChange(loc.locationId);
                          setOpen(false);
                          setQuery('');
                        }}
                        className={`w-full px-3.5 py-2 text-sm text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-teal-50 text-[#0F766E] font-medium'
                            : 'text-[#0B1F3A] hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{loc.buildingName}</span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-xs text-slate-400">{loc.locationId}</span>
                          {isSelected && <Check className="w-4 h-4 text-[#0F766E]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
