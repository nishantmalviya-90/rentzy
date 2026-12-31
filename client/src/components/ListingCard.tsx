import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GitCompareArrows, Heart, Zap } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Link, useLocation, useNavigate, useViewTransitionState } from 'react-router';
import { api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { rupees } from '../lib/format.ts';
import { compare, COMPARE_MAX, useCompare } from '../lib/store.ts';
import { useToast } from '../lib/toast.tsx';
import type { Card } from '../lib/types.ts';
import { Photo } from './Photo.tsx';
import { Rating } from './ui.tsx';

/** The heart changes at once. If the server says no, it changes back. */
export function useFavorite(card: Card) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ['favorites'],
    queryFn: async () => (await api.get<{ listings: Card[] }>('/favorites')).listings,
    enabled: Boolean(user),
  });
  const saved = data.some((item) => item.id === card.id);
  const { mutate } = useMutation({
    mutationFn: (add: boolean) => (add ? api.put(`/favorites/${card.id}`) : api.delete(`/favorites/${card.id}`)),
    onMutate: async (add) => {
      await queryClient.cancelQueries({ queryKey: ['favorites'] });
      const before = queryClient.getQueryData<Card[]>(['favorites']);
      queryClient.setQueryData<Card[]>(['favorites'], (list = []) => (add ? [card, ...list] : list.filter((item) => item.id !== card.id)));
      return before;
    },
    onError: (err, _add, before) => {
      queryClient.setQueryData(['favorites'], before);
      showToast(err.message, { tone: 'error' });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['favorites'] }),
  });
  return {
    saved,
    toggle: () => (user ? mutate(!saved) : navigate('/login', { state: { from: location.pathname + location.search } })),
  };
}

export function HeartButton({ card, className = '' }: { card: Card; className?: string }) {
  const { saved, toggle } = useFavorite(card);
  return (
    <button type="button" onClick={toggle} aria-pressed={saved} aria-label={`Save ${card.title}`} className={`grid size-11 place-items-center rounded-2xl bg-surface/90 backdrop-blur transition-transform active:scale-85 ${className}`}>
      <motion.span key={String(saved)} initial={{ scale: saved ? 0.4 : 1 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 12 }}>
        <Heart aria-hidden className={`size-5 ${saved ? 'fill-[#e0356f] text-[#e0356f]' : 'text-ink'}`} />
      </motion.span>
    </button>
  );
}

export function CompareButton({ id, title, className = '' }: { id: number; title: string; className?: string }) {
  const on = useCompare().includes(id);
  const showToast = useToast();
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`Compare ${title}`}
      title="Compare"
      onClick={() => compare.toggle(id) || showToast(`You can compare up to ${COMPARE_MAX} items. Remove one first.`, { tone: 'error' })}
      className={`grid size-11 place-items-center rounded-2xl backdrop-blur transition-[background-color,transform] active:scale-85 ${on ? 'aurora' : 'bg-surface/90 text-ink'} ${className}`}
    >
      <GitCompareArrows aria-hidden className="size-5" />
    </button>
  );
}

export function ListingCard({ card, query = '', eager }: { card: Card; query?: string; eager?: boolean }) {
  const to = `/items/${card.id}${query}`;
  const opening = useViewTransitionState(to);
  return (
    <article className="group relative">
      <div className="relative">
        <Photo src={card.photos[0]} category={card.category} alt="" eager={eager} className="aspect-square rounded-3xl" imgClass="group-hover:scale-[1.04]" style={opening ? { viewTransitionName: 'item-photo' } : undefined} />
        {/* The second photo fades in under the mouse */}
        {card.photos[1] && (
          <img src={card.photos[1]} alt="" loading="lazy" onError={(event) => event.currentTarget.remove()} className="absolute inset-0 hidden size-full rounded-3xl object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100 [@media(hover:hover)]:block" />
        )}
        {card.instant_book && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-xl bg-peach px-2.5 py-1 text-[0.95rem] font-semibold text-on-peach"><Zap aria-hidden className="size-4 fill-current" />Instant</span>
        )}
      </div>
      <h3 className="mt-3 font-sans text-[1.0625rem] leading-snug font-semibold tracking-normal">
        <Link to={to} viewTransition state={{ card }} className="after:absolute after:inset-0 after:rounded-3xl after:content-[''] focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-brand">{card.title}</Link>
      </h3>
      <p className="flex flex-wrap items-center gap-x-3 text-muted [&_b]:text-ink"><Rating value={card.rating} /><span>{card.area}, {card.city}</span></p>
      <p className="mt-0.5"><b className="font-display text-lg">{rupees(card.price_per_day)}</b> a day</p>
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-2">
        <HeartButton card={card} />
        <CompareButton id={card.id} title={card.title} className="transition-opacity [@media(hover:hover)]:not-aria-pressed:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100" />
      </div>
    </article>
  );
}

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4';

/** Cards glide to their new places when the filters change. */
export function CardGrid({ cards, query, className = GRID }: { cards: Card[]; query?: string; className?: string }) {
  return (
    <ul className={className}>
      <AnimatePresence mode="popLayout" initial={false}>
        {cards.map((card, i) => (
          <motion.li key={card.id} layout="position" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={{ duration: 0.35, delay: Math.min(i, 8) * 0.03, ease: [0.22, 1, 0.36, 1] }}>
            <ListingCard card={card} query={query} eager={i < 4} />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
export const GridSkeleton = ({ count = 8, className = GRID }: { count?: number; className?: string }) => (
  <div role="status" aria-label="Loading items" className={className}>
    {Array.from({ length: count }, (_, i) => (
      <div key={i}><div className="skeleton aspect-square rounded-3xl" /><div className="skeleton mt-3 h-5 w-4/5 rounded" /><div className="skeleton mt-2 h-5 w-1/2 rounded" /></div>
    ))}
  </div>
);
