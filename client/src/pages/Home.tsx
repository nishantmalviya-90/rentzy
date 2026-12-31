import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { CardGrid, GridSkeleton } from '../components/ListingCard.tsx';
import { Photo } from '../components/Photo.tsx';
import { buttonClass, Money, useTitle } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { addDays, CATEGORIES, CATEGORY, countDays, nextWeekend, plural, rangeText, rupees, today } from '../lib/format.ts';
import type { Card, Category } from '../lib/types.ts';

/** One card of the row: the row's width without its gaps, shared by the cards that fit. */
const CELL = 'w-[calc((100%_-_(var(--fit)_-_1)_*_1rem)/var(--fit))] shrink-0 sm:w-[calc((100%_-_(var(--fit)_-_1)_*_1.25rem)/var(--fit))]';
const ARROW = 'grid size-12 place-items-center rounded-2xl border border-line bg-surface transition-[background-color,transform] hover:bg-brand-soft active:scale-90';

/** True once the opening screen starts to slide away, or at once when it does not play. */
function useIntroDone() {
  const [done, setDone] = useState(() => !document.documentElement.classList.contains('intro'));
  useEffect(() => {
    if (done) return;
    const show = () => setDone(true);
    window.addEventListener('intro-end', show, { once: true });
    return () => window.removeEventListener('intro-end', show);
  }, [done]);
  return done;
}

type When = 'weekend' | 'today' | 'week' | 'month';
const WHEN: Record<When, string> = { weekend: 'the weekend', today: 'today', week: 'a week', month: 'a month' };
function datesFor(when: When) {
  if (when === 'weekend') return nextWeekend();
  const start = when === 'today' ? today() : addDays(today(), 1);
  return { start, end: addDays(start, { today: 0, week: 6, month: 29 }[when]) };
}

/** A real select, dressed as a word inside the headline. */
function Blank({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: [string, string][] }) {
  const text = options.find(([v]) => v === value)?.[1] ?? '';
  return (
    <span className="group/blank relative my-[0.05em] inline-flex max-w-full items-center rounded-[0.24em] leading-[1.14] bg-brand-soft px-[0.28em] pb-[0.06em] text-brand transition-colors focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-brand hover:bg-peach hover:text-on-peach">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={text} initial={{ y: '0.5em', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '-0.5em', opacity: 0 }} transition={{ duration: 0.25 }} className="-my-[0.15em] truncate py-[0.15em]">{text}</motion.span>
      </AnimatePresence>
      <ChevronDown aria-hidden className="ml-[0.12em] size-[0.55em] shrink-0" strokeWidth={3} />
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className="absolute inset-0 size-full cursor-pointer text-lg tracking-normal opacity-0">
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </span>
  );
}

interface Facets {
  categories: { category: Category; items: number; from_price: number }[];
  cities: { city: string; items: number }[];
}
export const useFacets = () => useQuery({ queryKey: ['listings', 'facets'], queryFn: () => api.get<Facets>('/listings/facets'), staleTime: 5 * 60_000 });

function Hero() {
  const ready = useIntroDone();
  const navigate = useNavigate();
  const { data: facets } = useFacets();
  const [category, setCategory] = useState<Category | ''>('');
  const [city, setCity] = useState('');
  const [when, setWhen] = useState<When>('weekend');
  const dates = datesFor(when);
  const days = countDays(dates.start, dates.end);
  const search = new URLSearchParams({ ...(category && { category }), ...(city && { city }), ...dates });
  const { data, isPending } = useQuery({
    queryKey: ['listings', 'hero', search.toString()],
    queryFn: () => api.get<{ listings: Card[]; total: number }>(`/listings?size=10&${search}`),
    placeholderData: keepPreviousData,
  });
  const cards = data?.listings ?? [];
  // While the opening screen covers the page, everything waits below its place
  const enter = (i: number) => ({ className: ready ? 'rise' : 'opacity-0', style: { '--delay': `${0.15 + i * 0.07}s` } as CSSProperties });
  const strip = useRef<HTMLUListElement>(null);
  const slide = (way: 1 | -1) => strip.current?.scrollBy({ left: way * strip.current.clientWidth, behavior: 'smooth' });

  return (
    <section className="overflow-hidden pt-10 sm:pt-16">
      <div className="wrap">
        <h1 className="sr-only">Rent what you need from people nearby</h1>
        <div style={enter(0).style} className={`font-display text-[clamp(2.3rem,7.4vw,5.25rem)] leading-[1.22] font-bold tracking-[-0.04em] lg:text-[min(5.5vw,6rem)] ${enter(0).className}`}>
          I need <Blank label="What do you need?" value={category} onChange={(v) => setCategory(v as Category | '')} options={[['', 'something'], ...CATEGORIES.map((c): [string, string] => [c, CATEGORY[c].one])]} />{' '}
          in <Blank label="Where?" value={city} onChange={setCity} options={[['', 'any city'], ...(facets?.cities ?? []).map((c): [string, string] => [c.city, c.city])]} />{' '}
          for <Blank label="For how long?" value={when} onChange={(v) => setWhen(v as When)} options={Object.entries(WHEN)} />
        </div>
        <div style={enter(1).style} className={`mt-7 flex flex-wrap items-center gap-x-6 gap-y-4 ${enter(1).className}`}>
          <button type="button" onClick={() => navigate(`/browse?${search}`, { viewTransition: true })} className={buttonClass('primary', 'min-h-14 px-7 text-lg')}>
            {data ? (data.total ? `Show ${plural(data.total, 'item')}` : 'Change the search') : 'Show items'}<ArrowRight aria-hidden className="size-5" />
          </button>
          <p className="max-w-md text-muted">Rent it from someone nearby, {rangeText(dates.start, dates.end)}. The prices below are for {days === 1 ? 'that day' : `${days} days`}.</p>
          <div className="ml-auto hidden gap-2 lg:flex">
            <button type="button" aria-label="Earlier items" onClick={() => slide(-1)} className={ARROW}><ArrowLeft aria-hidden className="size-5" /></button>
            <button type="button" aria-label="More items" onClick={() => slide(1)} className={ARROW}><ArrowRight aria-hidden className="size-5" /></button>
          </div>
        </div>

        {/* Live answers to the sentence above. A whole number of cards always fits: 2, 3, 4 or 5 */}
        <ul ref={strip} aria-label="Items for your dates" className="no-bar mt-10 -mx-1 flex snap-x snap-mandatory scroll-px-1 items-start gap-4 overflow-x-auto px-1 pt-1 pb-6 [--fit:2] sm:gap-5 sm:[--fit:3] lg:[--fit:4] xl:[--fit:5]">
          <AnimatePresence mode="popLayout">
            {isPending && Array.from({ length: 5 }, (_, i) => <li key={`s${i}`} className={`skeleton aspect-[4/5] rounded-3xl ${CELL}`} />)}
            {cards.map((card, i) => (
              <motion.li key={card.id} layout exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }} className={`snap-start ${CELL} ${i % 2 ? 'sm:mt-10' : ''}`}>
                <div {...enter(2 + Math.min(i, 5))}>
                  <Link to={`/items/${card.id}?start=${dates.start}&end=${dates.end}`} viewTransition state={{ card }} className="group block rounded-3xl">
                    <Photo src={card.photos[0]} category={card.category} alt="" eager={i < 5} className="aspect-[4/5] rounded-3xl" imgClass="group-hover:scale-105" />
                    <span className="mt-3 block truncate font-semibold">{card.title}</span>
                    <span className="block text-muted"><b className="font-display text-lg text-ink">{rupees(rentOf(card.price_per_day, days))}</b> for {plural(days, 'day')}</span>
                  </Link>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>
      {data?.total === 0 && <p className="wrap pb-6 text-lg text-muted">Nothing matches all three. Try any city, or other dates.</p>}
    </section>
  );
}
/** The same long-stay prices as the server. The server's own number is used for every payment. */
const rentOf = (perDay: number, days: number) => Math.round(perDay * days * (days >= 30 ? 0.75 : days >= 7 ? 0.9 : 1));

const MOSAIC = ['sm:col-span-2 sm:row-span-2', '', '', 'sm:col-span-2', '', '', '', ''];
const COVER: Record<Category, string> = {
  outfits: 'evening-gown', cameras: 'mirrorless-camera', camping: 'camping-tent', bikes: 'trail-motorcycle',
  party: 'party-speaker', music: 'acoustic-guitar', gaming: 'gaming-console', tools: 'sewing-machine',
};

function Categories() {
  const { data } = useFacets();
  return (
    <section className="wrap mt-20 sm:mt-28">
      <h2 className="text-3xl sm:text-5xl">What people lend</h2>
      <ul className="mt-8 grid auto-rows-[10.5rem] grid-cols-2 gap-3 sm:auto-rows-[13rem] sm:grid-cols-4 sm:gap-4">
        {(Object.keys(COVER) as Category[]).map((category, i) => {
          const facet = data?.categories.find((c) => c.category === category);
          return (
            <li key={category} className={MOSAIC[i]}>
              <Link to={`/browse?category=${category}`} viewTransition className="group relative block size-full overflow-hidden rounded-3xl">
                <Photo src={`/photos/${COVER[category]}-1.webp`} category={category} alt="" className="size-full" imgClass="group-hover:scale-105" />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1d0f33]/90 to-transparent p-4 pt-14 text-white">
                  <span className="block font-display text-xl leading-tight font-bold">{CATEGORY[category].name}</span>
                  {facet && <span>from {rupees(facet.from_price)} a day</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const EXAMPLES = [
  { name: 'Gown', price: 1500, retail: 48000, days: 3 },
  { name: 'Ladder', price: 100, retail: 7500, days: 2 },
  { name: 'Tent', price: 350, retail: 14000, days: 4 },
  { name: 'Drone', price: 1800, retail: 110000, days: 2 },
];

/** Move the slider and see when buying starts to make sense. */
function BuyOrRent() {
  const [pick, setPick] = useState(0);
  const item = EXAMPLES[pick]!;
  const [days, setDays] = useState(item.days);
  const rent = rentOf(item.price, days);
  const share = Math.min(100, (rent / item.retail) * 100);
  return (
    <section className="mt-24 bg-sunk py-16 sm:mt-32 sm:py-24">
      <div className="wrap grid items-center gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-16">
        <div>
          <h2 className="text-3xl sm:text-5xl">Is it worth buying?</h2>
          <p className="mt-4 max-w-md text-lg text-muted">Count the days a year you would really use it.</p>
          <div role="group" aria-label="Item" className="mt-7 flex flex-wrap gap-2">
            {EXAMPLES.map((example, i) => (
              <button key={example.name} type="button" aria-pressed={i === pick} onClick={() => { setPick(i); setDays(example.days); }} className="relative min-h-11 rounded-2xl px-4 font-semibold transition-colors aria-pressed:text-white">
                {i === pick && <motion.span layoutId="example" className="aurora absolute inset-0 rounded-2xl" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                <span className="relative">{example.name}</span>
              </button>
            ))}
          </div>
          <label className="mt-8 block">
            <span className="font-semibold">{plural(days, 'day')} a year</span>
            <input type="range" min={1} max={60} value={days} onChange={(event) => setDays(Number(event.target.value))} className="mt-2 block h-8 w-full max-w-md" />
          </label>
        </div>
        <div aria-live="polite" className="space-y-7">
          <div>
            <p className="flex items-baseline justify-between font-semibold"><span>Rent it</span><Money value={rent} className="font-display text-4xl font-bold sm:text-6xl" /></p>
            <div className="mt-2 h-14 rounded-2xl bg-page"><motion.div animate={{ width: `${Math.max(share, 2)}%` }} transition={{ type: 'spring', stiffness: 160, damping: 24 }} className="aurora h-full rounded-2xl" /></div>
          </div>
          <div>
            <p className="flex items-baseline justify-between font-semibold"><span>Buy it</span><Money value={item.retail} className="font-display text-4xl font-bold text-muted sm:text-6xl" /></p>
            <div className="mt-2 h-14 rounded-2xl bg-muted/35" />
          </div>
          <p className="text-lg">{rent < item.retail ? <>Renting costs {share < 1 ? 'less than 1' : Math.round(share)}% of the price. You keep <b>{rupees(item.retail - rent)}</b>.</> : <>At {days} days a year, buying is cheaper. Then you could rent yours out.</>}</p>
        </div>
      </div>
    </section>
  );
}

function Popular() {
  const { data } = useQuery({ queryKey: ['listings', 'popular'], queryFn: () => api.get<{ listings: Card[] }>('/listings?size=8&sort=rating') });
  return (
    <section className="wrap mt-24 sm:mt-32">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h2 className="text-3xl sm:text-5xl">Rated highest by renters</h2>
        <Link to="/browse" viewTransition className={buttonClass('outline')}>Browse all items</Link>
      </div>
      {data ? <CardGrid cards={data.listings} /> : <GridSkeleton />}
    </section>
  );
}

const STEPS: [string, string][] = [
  ['You pay the rent and a deposit', 'Your dates are locked the moment you pay. Nobody else can book them.'],
  ['The owner says yes', 'If they cannot, everything you paid comes back. Instant items skip this step.'],
  ['You meet and use it', 'Pick it up nearby or have it delivered. Chat with the owner whenever you need to.'],
  ['You return it, the deposit returns', 'If something broke, the owner can ask for part of it. If you disagree, an admin decides.'],
];

/** The deposit coin travels along the line as the steps come into view. */
export function Journey({ title }: { title: ReactNode }) {
  const ref = useRef<HTMLOListElement>(null);
  const seen = useInView(ref, { once: true, margin: '-25% 0px' });
  const still = useReducedMotion();
  return (
    <section id="deposit" className="wrap mt-24 sm:mt-32">
      <h2 className="max-w-2xl text-3xl sm:text-5xl">{title}</h2>
      <ol ref={ref} className="relative mt-12 grid gap-8 md:grid-cols-4 md:gap-6">
        <span aria-hidden className="absolute top-0 bottom-0 left-5 w-1 rounded-full bg-line md:inset-x-0 md:top-5 md:bottom-auto md:left-0 md:h-1 md:w-full" />
        <motion.span aria-hidden initial={{ scaleX: still ? 1 : 0 }} animate={{ scaleX: seen ? 1 : 0 }} transition={{ duration: 2.2, ease: 'easeInOut' }} className="aurora absolute top-5 hidden h-1 w-full origin-left rounded-full md:block" />
        {STEPS.map(([step, text], i) => (
          <li key={step} className="relative pl-16 md:pt-16 md:pl-0">
            <motion.span aria-hidden initial={{ scale: 0 }} animate={{ scale: seen ? 1 : 0 }} transition={{ delay: still ? 0 : i * 0.62, type: 'spring', stiffness: 320, damping: 18 }} className="aurora absolute top-0 left-0 grid size-11 place-items-center rounded-2xl font-display text-lg font-bold">{i + 1}</motion.span>
            <h3 className="text-xl">{step}</h3>
            <p className="mt-2 text-muted">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Earn() {
  const [price, setPrice] = useState(500);
  const [days, setDays] = useState(6);
  return (
    <section className="wrap mt-24 sm:mt-32">
      <div className="aurora grid gap-10 rounded-[2.5rem] p-7 sm:p-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <h2 className="text-3xl sm:text-5xl">Your shelf could pay you</h2>
          <p className="mt-4 max-w-md text-lg">Add photos, set a daily rent and choose who can book. You keep 90% of the rent, and the deposit covers damage.</p>
          <Link to="/owner/items/new" className={buttonClass('peach', 'mt-8 min-h-14 px-7 text-lg')}>List an item</Link>
        </div>
        <div className="self-end">
          <p className="font-medium">A month could bring you</p>
          <Money value={price * days * 0.9} className="font-display text-6xl font-bold tracking-[-0.04em] sm:text-7xl" />
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <label><span className="font-semibold">{rupees(price)} a day</span><input type="range" min={50} max={3000} step={50} value={price} onChange={(e) => setPrice(Number(e.target.value))} style={{ accentColor: 'var(--peach)' }} className="mt-1 block h-8 w-full" /></label>
            <label><span className="font-semibold">{plural(days, 'day')} rented</span><input type="range" min={1} max={25} value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ accentColor: 'var(--peach)' }} className="mt-1 block h-8 w-full" /></label>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Home() {
  useTitle('');
  return (
    <>
      <Hero />
      <Categories />
      <BuyOrRent />
      <Popular />
      <Journey title="Where your deposit goes, step by step" />
      <Earn />
    </>
  );
}
