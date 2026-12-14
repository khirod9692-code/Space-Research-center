import React, { useMemo, useRef, useState } from 'react';
import { Bookmark, Compass, Map as MapIcon, Search, X } from 'lucide-react';
import { CELESTIAL_CATALOG } from '../data/celestialCatalog';
import { CelestialCategory, CelestialObject } from '../types/astronomy';
import { filterCatalog } from '../utils/astronomyMath';

interface SearchAndBookmarksProps {
  selectedId: string;
  bookmarks: string[];
  starMapOpen: boolean;
  onToggleStarMap: () => void;
  onSelectAndFly: (id: string) => void;
  onToggleBookmark: (id: string) => void;
}

const CATEGORY_OPTIONS: { id: CelestialCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'planet', label: 'Planets' },
  { id: 'star', label: 'Stars' },
  { id: 'blackhole', label: 'Black Holes' },
  { id: 'supernova', label: 'Supernovae' },
  { id: 'galaxy', label: 'Galaxies' },
];

export const SearchAndBookmarks: React.FC<SearchAndBookmarksProps> = ({
  selectedId,
  bookmarks,
  starMapOpen,
  onToggleStarMap,
  onSelectAndFly,
  onToggleBookmark,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CelestialCategory | 'all'>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(
    () => filterCatalog(CELESTIAL_CATALOG, query, category),
    [query, category],
  );

  const bookmarkedObjects = useMemo(
    () =>
      bookmarks
        .map((id) => CELESTIAL_CATALOG.find((o) => o.id === id))
        .filter((o): o is CelestialObject => Boolean(o)),
    [bookmarks],
  );

  const handlePick = (id: string) => {
    onSelectAndFly(id);
    setSearchOpen(false);
    setBookmarksOpen(false);
  };

  return (
    <header className="pointer-events-none fixed top-3 left-3 right-3 z-30 flex flex-col gap-2 sm:top-4 sm:left-4 sm:right-auto sm:w-[475px]">
      <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-[#0B0F19]/92 px-2.5 py-2 sm:px-3.5 shadow-lg">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <Compass className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-cyan-400" aria-hidden="true" />
          <h1 className="font-display text-[12px] sm:text-base font-bold tracking-tight text-slate-50 whitespace-nowrap">
            Space Research Center
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setBookmarksOpen(false);
              onToggleStarMap();
            }}
            aria-pressed={starMapOpen}
            className={`inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1.5 rounded-lg border px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              starMapOpen
                ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700/80 bg-slate-900/80 text-cyan-300 hover:border-cyan-500/50 hover:text-white'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Show 3D Map</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setBookmarksOpen((v) => !v);
              setSearchOpen(false);
            }}
            aria-expanded={bookmarksOpen}
            aria-label={`Saved bookmarks (${bookmarkedObjects.length})`}
            className={`inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              bookmarksOpen
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-600 hover:text-white'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="font-mono tabular-nums hidden min-[440px]:inline">
              Saved ({bookmarkedObjects.length})
            </span>
            <span className="font-mono tabular-nums min-[440px]:hidden">
              {bookmarkedObjects.length}
            </span>
          </button>
        </div>
      </div>

      {/* Google Maps-style Search Bar */}
      <div className="pointer-events-auto relative">
        <div className="flex items-center rounded-xl border border-slate-800/90 bg-[#0B0F19]/92 px-3 py-2 shadow-lg focus-within:border-cyan-500/70">
          <Search className="h-4 w-4 shrink-0 text-slate-400 mr-2.5" aria-hidden="true" />
          <label htmlFor="celestial-search" className="sr-only">
            Search stars, galaxies, supernovae, or planets
          </label>
          <input
            ref={inputRef}
            id="celestial-search"
            type="text"
            value={query}
            onFocus={() => {
              setSearchOpen(true);
              setBookmarksOpen(false);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Search Sirius, Betelgeuse, Crab Nebula, Andromeda..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          {(query || searchOpen) && (
            <button
              type="button"
              aria-label="Clear search and close results"
              onClick={() => {
                setQuery('');
                setSearchOpen(false);
                inputRef.current?.blur();
              }}
              className="ml-2 rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Autocomplete Dropdown */}
        {searchOpen && (
          <div className="mt-1.5 rounded-xl border border-slate-800/90 bg-[#0B0F19]/95 p-2 shadow-2xl">
            <div className="mb-2 flex items-center gap-1 overflow-x-auto pb-1">
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    category === cat.id
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="custom-scroll max-h-64 overflow-y-auto divide-y divide-slate-800/60">
              {results.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  No celestial objects match "{query}".
                </div>
              ) : (
                results.map((obj) => {
                  const isSaved = bookmarks.includes(obj.id);
                  const isActive = selectedId === obj.id;
                  return (
                    <div
                      key={obj.id}
                      className={`flex items-center justify-between gap-2 px-2 py-2 rounded-lg transition-colors ${
                        isActive ? 'bg-cyan-500/10' : 'hover:bg-slate-800/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handlePick(obj.id)}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: obj.colorHex }}
                            aria-hidden="true"
                          />
                          <span className="text-sm font-medium text-slate-100 truncate">
                            {obj.name}
                          </span>
                        </div>
                        <div className="mt-0.5 pl-4.5 text-xs text-slate-400 truncate">
                          <span>{obj.designation}</span>
                          {obj.constellation && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{obj.constellation}</span>
                            </>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleBookmark(obj.id)}
                        aria-label={isSaved ? `Remove ${obj.name} from bookmarks` : `Bookmark ${obj.name}`}
                        className={`rounded-md p-1.5 transition-colors cursor-pointer shrink-0 ${
                          isSaved
                            ? 'text-amber-400 hover:bg-amber-500/15'
                            : 'text-slate-500 hover:text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <Bookmark className="h-3.5 w-3.5" fill={isSaved ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Bookmarks Drawer */}
        {bookmarksOpen && (
          <div className="mt-1.5 rounded-xl border border-slate-800/90 bg-[#0B0F19]/95 p-2.5 shadow-2xl">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-slate-300">Bookmarked Targets</span>
              <button
                type="button"
                aria-label="Close bookmarks"
                onClick={() => setBookmarksOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {bookmarkedObjects.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-slate-400">
                No celestial targets saved yet. Bookmark any star, galaxy, or supernova from its telemetry card.
              </p>
            ) : (
              <div className="custom-scroll max-h-56 overflow-y-auto divide-y divide-slate-800/60">
                {bookmarkedObjects.map((obj) => (
                  <div
                    key={obj.id}
                    className="flex items-center justify-between gap-2 px-2 py-2 hover:bg-slate-800/50 rounded-lg"
                  >
                    <button
                      type="button"
                      onClick={() => handlePick(obj.id)}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <div className="text-sm font-medium text-slate-100 truncate">{obj.name}</div>
                      <div className="text-xs text-slate-400 truncate">{obj.designation}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(obj.id)}
                      aria-label={`Remove ${obj.name} bookmark`}
                      className="rounded-md p-1.5 text-amber-400 hover:bg-amber-500/15 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
