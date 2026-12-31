import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CalendarCheck, Compass, GitCompareArrows, Heart, LayoutDashboard, LogOut, MessageCircle, Moon, Plus, Search, ShieldCheck, ShoppingBag, Sun, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { api, useServerWaking } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { firstName, timeAgo } from '../lib/format.ts';
import { useLiveUpdates } from '../lib/live.ts';
import { SITE } from '../lib/site.ts';
import { compare, useCart, useCompare } from '../lib/store.ts';
import { toggleTheme, useIsDark } from '../lib/theme.ts';
import { useToast } from '../lib/toast.tsx';
import { Logo, Mark } from './Logo.tsx';
import { Avatar, buttonClass, IconButton } from './ui.tsx';

interface Notices {
  notifications: { id: number; text: string; link: string; read: boolean; created_at: string }[];
  unread: number;
  unreadChats: number;
}
function useNotices() {
  const { user } = useAuth();
  return useQuery({ queryKey: ['notifications'], queryFn: () => api.get<Notices>('/notifications'), enabled: Boolean(user), refetchInterval: 60_000 }).data;
}

const Badge = ({ count }: { count: number }) => (
  <AnimatePresence>
    {count > 0 && (
      <motion.span key={count} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }} className="absolute top-0.5 right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#c22f78] px-1 text-xs font-bold text-white">
        {count > 9 ? '9+' : count}
      </motion.span>
    )}
  </AnimatePresence>
);

/** A button with a panel under it. Closes on Escape, on a click outside and when the page changes. */
function Dropdown({ label, trigger, children, onOpen }: { label: string; trigger: ReactNode; children: ReactNode; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <IconButton label={label} aria-expanded={open} onClick={() => { if (!open) onOpen?.(); setOpen(!open); }}>{trigger}</IconButton>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.96 }} transition={{ duration: 0.18 }} style={{ transformOrigin: 'top right' }} className="absolute top-13 right-0 z-40 max-h-[75dvh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-3xl border border-line bg-surface p-2 shadow-2xl max-sm:fixed max-sm:top-18 max-sm:right-4">
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NotificationBell({ notices }: { notices?: Notices }) {
  const queryClient = useQueryClient();
  const list = notices?.notifications ?? [];
  const markRead = () => { if (notices?.unread) api.post('/notifications/read').then(() => queryClient.invalidateQueries({ queryKey: ['notifications'] }), () => {}); };
  return (
    <Dropdown label={`Notifications${notices?.unread ? `, ${notices.unread} new` : ''}`} onOpen={markRead} trigger={<><Bell className="size-5" /><Badge count={notices?.unread ?? 0} /></>}>
      <p className="px-3 pt-2 pb-1 font-display text-lg font-bold">Notifications</p>
      {list.length === 0 && <p className="px-3 pb-3 text-muted">Booking updates and messages will show up here.</p>}
      {list.map((n) => (
        <Link key={n.id} to={n.link} className="block rounded-2xl px-3 py-2.5 leading-snug hover:bg-sunk">
          {n.text}<span className="block text-base text-muted">{timeAgo(n.created_at)}</span>
        </Link>
      ))}
    </Dropdown>
  );
}

function AccountMenu({ notices }: { notices?: Notices }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const showToast = useToast();
  if (!user) return null;
  const links: [string, string, typeof Bell][] = [
    ['/bookings', 'My bookings', CalendarCheck], ['/favorites', 'Saved items', Heart], ['/messages', 'Messages', MessageCircle],
    ['/owner', 'Owner dashboard', LayoutDashboard], ['/owner/items/new', 'List an item', Plus],
    ...(user.role === 'admin' ? [['/admin', 'Admin', ShieldCheck] as [string, string, typeof Bell]] : []),
  ];
  return (
    <Dropdown label="Your account" trigger={<><Avatar name={user.name} className="size-9" /></>}>
      <div className="px-3 pt-2 pb-3"><p className="font-display text-lg font-bold">{user.name}</p><p className="truncate text-muted">{user.is_demo ? 'Demo account, resets daily' : user.email}</p></div>
      {links.map(([to, text, Icon]) => (
        <Link key={to} to={to} className="flex min-h-12 items-center gap-3 rounded-2xl px-3 font-medium hover:bg-sunk">
          <Icon aria-hidden className="size-5 text-brand" />{text}
          {to === '/messages' && Boolean(notices?.unreadChats) && <span className="ml-auto rounded-full bg-brand-soft px-2 text-base font-bold text-brand">{notices!.unreadChats}</span>}
        </Link>
      ))}
      <button type="button" onClick={() => signOut().then(() => navigate('/'), (err: Error) => showToast(err.message, { tone: 'error' }))} className="mt-1 flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 font-medium text-muted hover:bg-sunk hover:text-ink"><LogOut aria-hidden className="size-5" />Log out</button>
    </Dropdown>
  );
}

function Header({ notices }: { notices?: Notices }) {
  const { user, loading } = useAuth();
  const dark = useIsDark();
  const cartCount = useCart().length;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-page/85 backdrop-blur-xl">
      <div className="wrap flex h-17 items-center gap-1 sm:gap-2">
        <Link to="/" viewTransition aria-label="Rentzy home" className="mr-auto rounded-xl md:mr-3"><Logo /></Link>
        <form role="search" className="relative mr-auto hidden max-w-sm flex-1 md:block" onSubmit={(event) => { event.preventDefault(); const q = new FormData(event.currentTarget).get('q') as string; navigate(`/browse?q=${encodeURIComponent(q.trim())}`); }}>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
          <input name="q" key={pathname} type="search" maxLength={80} aria-label="Search items" placeholder="Search tents, suits, cameras" className="h-11 w-full rounded-2xl bg-sunk pr-3 pl-11 placeholder:text-muted" />
        </form>
        <nav aria-label="Main" className="hidden items-center lg:flex">
          {[['/browse', 'Browse'], ['/how-it-works', 'How it works'], ['/owner', 'Rent out your things']].map(([to, text]) => (
            <NavLink key={to} to={to!} viewTransition className={({ isActive }) => `relative rounded-xl px-3 py-2 font-medium transition-colors hover:text-brand ${isActive ? 'text-brand' : ''}`}>{text}</NavLink>
          ))}
        </nav>
        <IconButton label={dark ? 'Use light colors' : 'Use dark colors'} onClick={(event) => toggleTheme({ x: event.clientX, y: event.clientY })}>
          <motion.span key={String(dark)} initial={{ rotate: -80, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }}>{dark ? <Sun className="size-5" /> : <Moon className="size-5" />}</motion.span>
        </IconButton>
        <Link to="/cart" aria-label={`Cart, ${cartCount} items`} className="relative hidden size-11 place-items-center rounded-2xl hover:bg-sunk md:grid"><ShoppingBag className="size-5" /><Badge count={cartCount} /></Link>
        {user ? <><NotificationBell notices={notices} /><AccountMenu notices={notices} /></> : !loading && <Link to="/login" className={buttonClass('primary', 'ml-1 min-h-11 px-4')}>Log in</Link>}
      </div>
    </header>
  );
}

function TabBar({ notices }: { notices?: Notices }) {
  const cartCount = useCart().length;
  const tabs: [string, string, typeof Bell, number][] = [
    ['/browse', 'Browse', Compass, 0], ['/favorites', 'Saved', Heart, 0], ['/cart', 'Cart', ShoppingBag, cartCount],
    ['/bookings', 'Bookings', CalendarCheck, 0], ['/messages', 'Messages', MessageCircle, notices?.unreadChats ?? 0],
  ];
  return (
    <nav aria-label="Quick links" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <div className="grid grid-cols-5">
        {tabs.map(([to, text, Icon, count]) => (
          <NavLink key={to} to={to} viewTransition className={({ isActive }) => `relative flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-sm font-medium transition-colors ${isActive ? 'text-brand' : 'text-muted'}`}>
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="tab" className="aurora absolute top-0 h-1 w-10 rounded-b-full" />}
                <span className="relative"><Icon aria-hidden className="size-6" /><span className="absolute -top-2 -right-3 size-6"><Badge count={count} /></span></span>{text}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function CompareBar() {
  const ids = useCompare();
  const { pathname } = useLocation();
  return (
    <AnimatePresence>
      {ids.length > 0 && pathname !== '/compare' && (
        <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }} className="fixed inset-x-0 bottom-20 z-20 mx-auto flex w-fit items-center gap-2 rounded-2xl bg-ink py-2 pr-2 pl-4 text-page shadow-2xl md:bottom-6">
          <GitCompareArrows aria-hidden className="size-5" /><span className="font-semibold">{ids.length} of 3</span>
          <Link to="/compare" className="rounded-xl bg-peach px-4 py-2 font-semibold text-on-peach">Compare</Link>
          <button type="button" aria-label="Clear compare list" onClick={compare.clear} className="grid size-10 place-items-center rounded-xl hover:bg-page/15"><X className="size-5" /></button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Footer() {
  const groups: [string, [string, string][]][] = [
    ['Rent', [['/browse', 'Browse all items'], ['/how-it-works', 'How it works'], ['/how-it-works#deposit', 'Deposits and refunds']]],
    ['Earn', [['/owner', 'Rent out your things'], ['/owner/items/new', 'List an item']]],
    ['Project', [[SITE.githubUrl, 'Source code'], ['/credits', 'Photo credits']]],
  ];
  return (
    <footer className="aurora mt-24 pb-28 md:pb-10">
      <div className="wrap pt-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <p className="max-w-xs text-xl leading-snug font-medium">Use it for a weekend. Give it back. Skip the shelf where it would gather dust.</p>
          {groups.map(([title, links]) => (
            <nav key={title} aria-label={title}>
              <p className="font-display text-lg font-bold">{title}</p>
              <ul className="mt-2">{links.map(([to, text]) => <li key={to}>{to.startsWith('http') ? <a href={to} target="_blank" rel="noreferrer" className="inline-block py-1.5 hover:underline">{text}</a> : <Link to={to} className="inline-block py-1.5 hover:underline">{text}</Link>}</li>)}</ul>
            </nav>
          ))}
        </div>
        <p aria-hidden className="mt-12 font-display text-[clamp(5rem,23vw,19rem)] leading-[0.8] font-bold tracking-[-0.06em] text-white/20 select-none">Rentzy</p>
        <p className="mt-8 border-t border-white/30 pt-5">A portfolio project by {SITE.author}. Items and reviews are samples and payments are tests, so no money moves.</p>
      </div>
    </footer>
  );
}

function WakingNote() {
  const waking = useServerWaking();
  return (
    <AnimatePresence>
      {waking && (
        <motion.p role="status" initial={{ y: -60 }} animate={{ y: 0 }} exit={{ y: -60 }} className="fixed inset-x-0 top-19 z-20 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-2xl bg-peach px-4 py-2.5 font-medium text-on-peach shadow-lg">
          <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 2.4, ease: 'linear' }}><Mark className="size-6" /></motion.span>
          The server was asleep and is waking up. This takes up to a minute.
        </motion.p>
      )}
    </AnimatePresence>
  );
}

export function Shell() {
  // Tells the opening screen (public/theme.js) that the page behind it is drawn
  useEffect(() => { window.dispatchEvent(new Event('app-ready')); }, []);
  useLiveUpdates();
  const notices = useNotices();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const bare = pathname.startsWith('/messages'); // the chat fills the screen
  return (
    <>
      <a href="#main" className="absolute -top-20 left-4 z-50 rounded-xl bg-ink px-4 py-2 text-page focus:top-3">Skip to content</a>
      <Header notices={notices} />
      <WakingNote />
      <main id="main" className="min-h-[70dvh]">
        <Suspense fallback={<div role="status" className="grid min-h-[60dvh] place-items-center text-muted">Loading…</div>}><Outlet /></Suspense>
      </main>
      {!bare && <Footer />}
      <CompareBar />
      <TabBar notices={notices} />
      <span className="sr-only">{user ? `Logged in as ${firstName(user.name)}` : ''}</span>
      <ScrollRestoration getKey={(location) => (location.pathname === '/browse' ? location.pathname : location.key)} />
    </>
  );
}
