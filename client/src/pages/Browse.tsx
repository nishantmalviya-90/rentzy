import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CalendarDays, LayoutGrid, Map as MapIcon, Search, SlidersHorizontal, X } from 'lucide-react';
import { motion } from 'motion/react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Calendar, type PartRange } from '../components/Calendar.tsx';
import { CardGrid, GridSkeleton } from '../components/ListingCard.tsx';
import { CATEGORY_ICON } from '../components/Photo.tsx';
import { Button, inputClass, LoadError, Modal, Notice, Select, useTitle } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { CATEGORIES, CATEGORY, plural, rangeText, rupees } from '../lib/format.ts';
import { useDebounced } from '../lib/hooks.ts';
import type { Card, Category } from '../lib/types.ts';
import { useFacets } from './Home.tsx';

const ResultsMap = lazy(() => import('../components/Map.tsx').then((m) => ({ default: m.ResultsMap })));
const TOP_PRICE = 2500;

export function Browse() {
  const [params, setParams] = useSearchParams();
  const get = (key: string) => params.get(key) ?? '';
  const category = get('category') as Category | '';
  const [start, end] = [get('start'), get('end')];
  const map = get('view') === 'map';
  const page = Number(get('page')) || 1;
  const [panel, setPanel] = useState<'filters' | 'dates' | null>(null);
  const [dates, setDates] = useState<PartRange>({});
  const { data: facets } = useFacets();
  useTitle(category && category in CATEGORY ? CATEGORY[category].name : 'Browse');

  /** Every filter lives in the address bar, so a search can be shared and the back button works. */
  function change(values: Record<string, string>) {
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (!('page' in values)) next.delete('page');
      for (const [key, value] of Object.entries(values)) value ? next.set(key, value) : next.delete(key);
      return next;
    }, { replace: true, preventScrollReset: !('page' in values) });
  }

  // Typing and sliding feel instant, and the search runs when they pause
  const [text, setText] = useState(get('q'));
  const [price, setPrice] = useState(Number(get('max')) || TOP_PRICE);
  const settled = useDebounced(`${price}|${text.trim()}`);
  useEffect(() => {
    const [max, ...q] = settled.split('|');
    const next = { q: q.join('|'), max: Number(max) >= TOP_PRICE ? '' : max! };
    if (next.q !== get('q') || next.max !== get('max')) change(next);
    // eslint-disable-next-line
  }, [settled]);
  // A search from the header changes the address, so copy it into the box
  const urlText = get('q');
  useEffect(() => setText((now) => (now.trim() === urlText ? now : urlText)), [urlText]);

  const query = new URLSearchParams(params);
  query.delete('view');
  if (map) { query.set('size', '60'); query.delete('page'); }
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ['listings', 'browse', query.toString()],
    queryFn: () => api.get<{ listings: Card[]; total: number; pages: number }>(`/listings?${query}`),
    placeholderData: keepPreviousData,
  });
  const itemQuery = start && end ? `?start=${start}&end=${end}` : '';
  const active = ['city', 'max', 'rating', 'instant'].filter((key) => get(key)).length;
  const clear = () => { setText(''); setPrice(TOP_PRICE); setParams(map ? { view: 'map' } : {}, { replace: true }); };

  const filters = (
    <div className="space-y-6">
      <Select label="City" value={get('city')} onChange={(e) => change({ city: e.target.value })} options={[['', 'All cities'], ...(facets?.cities ?? []).map((c): [string, string] => [c.city, `${c.city} (${c.items})`])]} />
      <label className="block">
        <span className="font-semibold">Daily rent up to {price >= TOP_PRICE ? 'any amount' : rupees(price)}</span>
        <input type="range" min={100} max={TOP_PRICE} step={50} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="mt-2 block h-8 w-full" />
      </label>
      <Select label="Rating" value={get('rating')} onChange={(e) => change({ rating: e.target.value })} options={[['', 'Any rating'], ['4', '4.0 or higher'], ['4.5', '4.5 or higher']]} />
      <label className="flex min-h-11 items-center gap-3 font-semibold">
        <input type="checkbox" checked={get('instant') === '1'} onChange={(e) => change({ instant: e.target.checked ? '1' : '' })} className="size-5" />
        Instant booking only
      </label>
      <Button kind="ghost" onClick={clear} className="w-full">Clear everything</Button>
    </div>
  );

  return (
    <div className="wrap pt-6 sm:pt-10">
      <h1 className="sr-only">Browse items</h1>
      <div className="flex flex-wrap gap-3">
        <label className="relative min-w-0 flex-1 basis-72">
          <span className="sr-only">Search items</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
          <input type="search" value={text} maxLength={80} onChange={(e) => setText(e.target.value)} placeholder="Search tents, suits, cameras" className={`${inputClass} min-h-14 rounded-2xl pl-12 text-lg`} />
        </label>
        <Button kind="outline" className="min-h-14 flex-1 sm:flex-none" onClick={() => { setDates(start && end ? { start, end } : {}); setPanel('dates'); }}>
          <CalendarDays aria-hidden className="size-5" />{start && end ? rangeText(start, end) : 'Any dates'}
        </Button>
        <Button kind="outline" className="min-h-14 lg:hidden" onClick={() => setPanel('filters')}><SlidersHorizontal aria-hidden className="size-5" />Filters{active ? ` (${active})` : ''}</Button>
      </div>

      <div role="group" aria-label="Category" className="no-bar -mx-4 mt-5 flex gap-1.5 overflow-x-auto px-4 py-1">
        {(['', ...CATEGORIES] as const).map((c) => {
          const Icon = c ? CATEGORY_ICON[c] : LayoutGrid;
          return (
            <button key={c} type="button" aria-pressed={category === c} onClick={() => change({ category: c })} className="relative flex min-h-11 shrink-0 items-center gap-2 rounded-2xl px-4 font-semibold transition-colors hover:bg-sunk aria-pressed:text-white">
              {category === c && <motion.span layoutId="category" className="aurora absolute inset-0 rounded-2xl" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              <Icon aria-hidden className="relative size-5" /><span className="relative">{c ? CATEGORY[c].name : 'Everything'}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[15rem_1fr]">
        <aside aria-label="Filters" className="hidden lg:block"><div className="sticky top-24">{filters}</div></aside>
        <div>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="font-display text-xl font-bold">{data ? `${plural(data.total, 'item')}${start && end ? ' free on your dates' : ''}` : 'Searching…'}</p>
            <div className="flex items-center gap-2">
              <Select hideLabel label="Sort by" value={get('sort') || 'popular'} onChange={(e) => change({ sort: e.target.value })} options={[['popular', 'Most reviewed'], ['rating', 'Highest rated'], ['price-low', 'Lowest rent'], ['price-high', 'Highest rent'], ['newest', 'Newest']]} />
              <Button kind="outline" onClick={() => change({ view: map ? '' : 'map' })}>{map ? <LayoutGrid aria-hidden className="size-5" /> : <MapIcon aria-hidden className="size-5" />}{map ? 'List' : 'Map'}</Button>
            </div>
          </div>
          {error && !data ? <LoadError error={error} retry={refetch} />
            : !data ? <GridSkeleton className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 xl:grid-cols-3" />
            : data.total === 0 ? <Notice title="Nothing matches yet" action={<Button onClick={clear}>Clear everything</Button>}>Try other dates, a higher rent or all cities.</Notice>
            : map ? <Suspense fallback={<div className="skeleton h-[65dvh] rounded-3xl" />}><ResultsMap cards={data.listings} query={itemQuery} className="h-[65dvh] rounded-3xl" /></Suspense>
            : <div className={`transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}><CardGrid cards={data.listings} query={itemQuery} className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 xl:grid-cols-3" /></div>}
          {data && !map && data.pages > 1 && (
            <nav aria-label="Pages" className="mt-12 flex items-center justify-center gap-4">
              <Button kind="outline" disabled={page <= 1} onClick={() => change({ page: String(page - 1) })}>Previous</Button>
              <span className="font-semibold">{page} of {data.pages}</span>
              <Button kind="outline" disabled={page >= data.pages} onClick={() => change({ page: String(page + 1) })}>Next</Button>
            </nav>
          )}
        </div>
      </div>

      <Modal open={panel === 'filters'} onClose={() => setPanel(null)} title="Filters">
        {filters}
        <Button className="mt-3 w-full" onClick={() => setPanel(null)}>Show {plural(data?.total ?? 0, 'item')}</Button>
      </Modal>
      <Modal open={panel === 'dates'} onClose={() => setPanel(null)} title="When do you need it?">
        <Calendar value={dates} onChange={setDates} />
        <p className="mt-3 text-muted">{dates.start ? (dates.end ? rangeText(dates.start, dates.end) : 'Now choose the last day. Tap the same day for one day.') : 'Choose the first day.'}</p>
        <div className="mt-4 flex gap-3">
          <Button kind="outline" className="flex-1" onClick={() => { change({ start: '', end: '' }); setPanel(null); }}><X aria-hidden className="size-5" />Any dates</Button>
          <Button className="flex-1" disabled={!dates.start} onClick={() => { change({ start: dates.start!, end: dates.end ?? dates.start! }); setPanel(null); }}>Use these dates</Button>
        </div>
      </Modal>
    </div>
  );
}
