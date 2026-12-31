import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, MessageCircle, Share2, Star, ZoomIn } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { lazy, Suspense, useState, type MouseEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { Calendar, type PartRange } from '../components/Calendar.tsx';
import { CardGrid, CompareButton, HeartButton } from '../components/ListingCard.tsx';
import { Photo } from '../components/Photo.tsx';
import { Avatar, Button, buttonClass, IconButton, LoadError, Modal, Money, Notice, Rating, Row, useTitle } from '../components/ui.tsx';
import { ApiError, api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { CATEGORY, CONDITION, firstName, plural, rangeText, rupees, timeAgo } from '../lib/format.ts';
import { cart } from '../lib/store.ts';
import { useToast } from '../lib/toast.tsx';
import type { Card, ItemPage, Quote } from '../lib/types.ts';

const AreaMap = lazy(() => import('../components/Map.tsx').then((m) => ({ default: m.AreaMap })));

function Gallery({ card }: { card: Card }) {
  const [index, setIndex] = useState(0);
  const [missing, setMissing] = useState<string[]>([]);
  const [origin, setOrigin] = useState<string>();
  const [open, setOpen] = useState(false);
  const photos = card.photos.filter((src) => !missing.includes(src));
  const src = photos[index] ?? photos[0];
  const move = (n: number) => setIndex((index + n + photos.length) % photos.length);
  const follow = (event: MouseEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    setOrigin(`${((event.clientX - box.left) / box.width) * 100}% ${((event.clientY - box.top) / box.height) * 100}%`);
  };
  return (
    <div>
      <div className="relative">
        {/* Moving the mouse looks closer at that spot. A tap opens the photo in full. */}
        <button type="button" aria-label="Open the photo in full size" onClick={() => src && setOpen(true)} onMouseMove={follow} onMouseLeave={() => setOrigin(undefined)} className="block w-full cursor-zoom-in rounded-[2rem]">
          <motion.span key={src} initial={index || photos.length < card.photos.length ? { opacity: 0.4 } : false} animate={{ opacity: 1 }} className="block">
            <span className="block overflow-hidden rounded-[2rem]" style={{ viewTransitionName: 'item-photo' }}>
              <span className="block transition-transform duration-300 ease-out" style={{ transform: origin ? 'scale(1.7)' : 'none', transformOrigin: origin }}>
                <Photo src={src} category={card.category} alt={card.title} eager className="aspect-[4/3.6] lg:aspect-[4/3.4] w-full lg:max-h-[72dvh]" />
              </span>
            </span>
          </motion.span>
        </button>
        {src && <span aria-hidden className="pointer-events-none absolute right-4 bottom-4 grid size-11 place-items-center rounded-2xl bg-surface/90"><ZoomIn className="size-5" /></span>}
        <div className="absolute top-4 right-4 flex gap-2"><CompareButton id={card.id} title={card.title} /><HeartButton card={card} /></div>
      </div>
      {photos.length > 1 && (
        <div className="mt-3 flex gap-3">
          {photos.map((photo, i) => (
            <button key={photo} type="button" aria-label={`Photo ${i + 1}`} aria-pressed={i === index} onClick={() => setIndex(i)} className="relative size-20 overflow-hidden rounded-2xl sm:size-24">
              <img src={photo} alt="" onError={() => setMissing((list) => [...list, photo])} className="tile size-full object-cover" />
              {i === index && <motion.span layoutId="thumb" className="absolute inset-0 rounded-2xl border-4 border-brand" />}
            </button>
          ))}
        </div>
      )}
      <Modal wide open={open} onClose={() => setOpen(false)} title={card.title}>
        <img src={src} alt={card.title} className="mx-auto max-h-[70dvh] rounded-2xl" />
        {photos.length > 1 && <div className="mt-3 flex justify-center gap-3"><IconButton label="Previous photo" onClick={() => move(-1)}><ChevronLeft className="size-6" /></IconButton><IconButton label="Next photo" onClick={() => move(1)}><ChevronRight className="size-6" /></IconButton></div>}
      </Modal>
    </div>
  );
}

function BookingBox({ page }: { page: ItemPage }) {
  const { listing, booked } = page;
  const { user } = useAuth();
  const navigate = useNavigate();
  const showToast = useToast();
  const [params] = useSearchParams();
  const [range, setRange] = useState<PartRange>(() => {
    const [start, end] = [params.get('start'), params.get('end')];
    return start && end ? { start, end } : {};
  });
  const ready = range.start && range.end ? { listingId: listing.id, start: range.start, end: range.end } : null;
  const { data: quote, error, isFetching } = useQuery({
    queryKey: ['listings', 'quote', ready],
    queryFn: () => api.post<Quote>('/orders/quote', { items: [ready] }),
    enabled: Boolean(ready),
    placeholderData: keepPreviousData,
  });
  const line = ready ? quote?.lines[0] : undefined;
  const problem = !isFetching && (error?.message ?? line?.problem);
  const own = user?.id === listing.owner_id;

  function add(goToCart: boolean) {
    cart.add(ready!);
    if (goToCart) navigate('/cart', { viewTransition: true });
    else showToast('Added to your cart', { to: '/cart' });
  }
  return (
    <div className="rounded-[2rem] border border-line bg-surface p-5 sm:p-6">
      <p><span className="font-display text-4xl font-bold tracking-[-0.03em]">{rupees(listing.price_per_day)}</span> a day</p>
      <p className="mt-1 text-muted">10% less from 7 days, 25% less from 30 days</p>
      <div className="mt-4 border-t border-line pt-3"><Calendar value={range} onChange={setRange} booked={booked} minDays={listing.min_days} maxDays={listing.max_days} /></div>
      <p className="mt-1 text-muted">
        {!range.start ? `Choose the first day.${listing.min_days > 1 ? ` The shortest rental is ${listing.min_days} days.` : ''}`
          : !range.end ? 'Now choose the last day. Tap the same day for one day.' : rangeText(range.start, range.end)}
      </p>
      <AnimatePresence initial={false}>
        {line && !problem && line.days > 0 && (
          <motion.dl initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-4 space-y-2 border-t border-line pt-4">
              <Row label={`${rupees(listing.price_per_day)} for ${plural(line.days, 'day')}`}>{rupees(line.full)}</Row>
              {line.saved > 0 && <Row label={`Long rental, ${line.savedPercent}% off`}><span className="text-good">-{rupees(line.saved)}</span></Row>}
              <Row label="Deposit, comes back to you">{rupees(line.deposit)}</Row>
              <Row label="Pay now" strong><Money value={line.rent + line.deposit} /></Row>
            </div>
          </motion.dl>
        )}
      </AnimatePresence>
      {ready && problem && <p role="alert" className="mt-3 rounded-xl bg-bad-soft px-4 py-3 font-medium text-bad">{problem}</p>}
      {own ? <Link to="/owner/items" className={buttonClass('outline', 'mt-5 w-full')}>This is your item. Manage it</Link> : (
        <div className="mt-5 grid gap-3">
          <Button className="min-h-14 text-lg" disabled={!ready || Boolean(problem) || !line} onClick={() => add(true)}>{listing.instant_book ? 'Book now' : 'Request to book'}</Button>
          <Button kind="outline" disabled={!ready || Boolean(problem) || !line} onClick={() => add(false)}>Add to cart</Button>
        </div>
      )}
    </div>
  );
}

export function Item() {
  const id = Number(useParams().id);
  const location = useLocation();
  const navigate = useNavigate();
  const showToast = useToast();
  const { user } = useAuth();
  const { data: page, error, refetch } = useQuery({ queryKey: ['listings', 'item', id], queryFn: () => api.get<ItemPage>(`/listings/${id}`) });
  // The tapped card already has the photo and title, so the page opens without waiting for the server
  const passed = (location.state as { card?: Card } | null)?.card;
  const card = page?.listing ?? (passed?.id === id ? passed : undefined);
  useTitle(card?.title ?? 'Item');
  const chat = useMutation({
    mutationFn: () => api.post<{ id: number }>('/chats', { listingId: id }),
    onSuccess: (data) => navigate(`/messages/${data.id}`),
    onError: (err) => showToast(err.message, { tone: 'error' }),
  });

  if (error && !page) {
    return error instanceof ApiError && error.status === 404
      ? <Notice title="This item is gone" action={<Link to="/browse" className={buttonClass()}>Browse other items</Link>}>{error.message}</Notice>
      : <LoadError error={error} retry={refetch} />;
  }
  if (!card) return <div role="status" aria-label="Loading item" className="wrap grid gap-10 pt-8 lg:grid-cols-[1.35fr_1fr]"><div className="skeleton aspect-[4/3.4] rounded-[2rem]" /><div className="skeleton h-96 rounded-[2rem]" /></div>;

  async function share() {
    const url = `${window.location.origin}/items/${id}`;
    try {
      if (navigator.share) await navigator.share({ title: card!.title, url });
      else {
        await navigator.clipboard.writeText(url);
        showToast('Link copied');
      }
    } catch {
      // Closing the share window is not a problem
    }
  }

  return (
    <div className="wrap pt-6 sm:pt-10">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-muted">
        <Link to="/browse" viewTransition className="hover:text-brand">Browse</Link><ChevronRight aria-hidden className="size-4" />
        <Link to={`/browse?category=${card.category}`} viewTransition className="hover:text-brand">{CATEGORY[card.category].name}</Link>
      </nav>
      <div className="grid gap-10 lg:grid-cols-[1.35fr_1fr] lg:gap-14">
        <div className="min-w-0">
          <Gallery key={id} card={card} />
          <div className="mt-8 flex items-start justify-between gap-4">
            <h1 className="text-3xl sm:text-5xl">{card.title}</h1>
            <IconButton label="Share this item" onClick={share}><Share2 className="size-5" /></IconButton>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-lg">
            <Rating value={card.rating} count={card.reviews} /><span>{card.area}, {card.city}</span><span>{CONDITION[card.condition]}</span>
          </div>
          {page ? (
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
              <p className="mt-6 max-w-2xl text-lg whitespace-pre-line">{page.listing.description}</p>
              {page.listing.included.length > 0 && (
                <>
                  <h2 className="mt-10 text-2xl">In the box</h2>
                  <ul className="mt-4 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">{page.listing.included.map((thing) => <li key={thing} className="flex items-center gap-3"><Check aria-hidden className="size-5 shrink-0 text-good" />{thing}</li>)}</ul>
                </>
              )}
              <div className="mt-10 flex flex-wrap items-center gap-4 border-y border-line py-6">
                <Avatar name={card.owner_name} className="size-14 text-lg" />
                <div className="mr-auto"><p className="font-display text-xl font-bold">{card.owner_name}</p><p className="text-muted">Owner since {new Date(page.listing.owner_since).getFullYear()}. This item was rented {plural(page.listing.times_rented, 'time')}.</p></div>
                {user?.id !== card.owner_id && <Button kind="outline" busy={chat.isPending} onClick={() => (user ? chat.mutate() : navigate('/login', { state: { from: location.pathname + location.search } }))}><MessageCircle aria-hidden className="size-5" />Ask {firstName(card.owner_name)}</Button>}
              </div>
              <h2 className="mt-10 text-2xl">Where you pick it up</h2>
              <p className="mt-1 text-muted">Around {card.area}. You get the exact place from the owner after the booking.</p>
              <Suspense fallback={<div className="skeleton mt-4 h-72 rounded-3xl" />}><AreaMap lat={card.lat} lng={card.lng} className="mt-4 h-72 rounded-3xl" /></Suspense>
            </motion.div>
          ) : <div className="skeleton mt-6 h-40 rounded-3xl" />}
        </div>
        <div><div className="lg:sticky lg:top-24">{page ? <BookingBox key={id} page={page} /> : <div className="skeleton h-[34rem] rounded-[2rem]" />}</div></div>
      </div>

      {page && (
        <>
          <section className="mt-16">
            <h2 className="text-3xl">What renters say</h2>
            {page.reviews.length === 0 && <p className="mt-3 text-muted">No reviews yet. The first renter can write one after the return.</p>}
            <ul className="mt-6 grid gap-x-12 gap-y-8 md:grid-cols-2">
              {page.reviews.map((review) => (
                <li key={review.id}>
                  <p className="flex items-center gap-1" aria-label={`${review.rating} out of 5 stars`}>{Array.from({ length: 5 }, (_, i) => <Star key={i} aria-hidden className={`size-5 ${i < review.rating ? 'fill-current text-star' : 'text-line'}`} />)}</p>
                  <p className="mt-2 text-lg">{review.body}</p>
                  <p className="mt-1 text-muted">{review.author}, {timeAgo(review.created_at)}</p>
                </li>
              ))}
            </ul>
          </section>
          {page.similar.length > 0 && <section className="mt-20"><h2 className="mb-7 text-3xl">You could also rent</h2><CardGrid cards={page.similar} /></section>}
        </>
      )}
    </div>
  );
}
