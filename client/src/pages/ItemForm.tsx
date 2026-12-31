import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { lazy, Suspense, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button, Field, inputClass, LoadError, Notice, PageTitle, Select } from '../components/ui.tsx';
import { ApiError, api } from '../lib/api.ts';
import { CATEGORIES, CATEGORY, CONDITION, rupees } from '../lib/format.ts';
import { uploadPhoto } from '../lib/photos.ts';
import { useToast } from '../lib/toast.tsx';
import type { Listing } from '../lib/types.ts';

const PickMap = lazy(() => import('../components/Map.tsx').then((m) => ({ default: m.PickMap })));
const CITIES: Record<string, [number, number]> = {
  Indore: [22.7196, 75.8577], Bhopal: [23.2599, 77.4126], Bengaluru: [12.9716, 77.5946], Mumbai: [19.076, 72.8777], Pune: [18.5204, 73.8567],
  Delhi: [28.6139, 77.209], Hyderabad: [17.385, 78.4867], Chennai: [13.0827, 80.2707], Kolkata: [22.5726, 88.3639], Jaipur: [26.9124, 75.7873], Ahmedabad: [23.0225, 72.5714],
};
const MAX_PHOTOS = 6;

const EMPTY = {
  title: '', category: '', description: '', condition: 'excellent', price_per_day: '', deposit: '', retail_price: '', min_days: '1', max_days: '30',
  instant_book: false, city: 'Indore', area: '', lat: CITIES.Indore![0], lng: CITIES.Indore![1], photos: [] as string[], included: '',
};
type Form = typeof EMPTY;

export function ItemForm() {
  const id = useParams().id;
  const { data, error, refetch } = useQuery({
    queryKey: ['listings', 'mine'],
    queryFn: async () => (await api.get<{ listings: Listing[] }>('/listings/mine')).listings,
    enabled: Boolean(id),
  });
  if (!id) return <Editor key="new" start={EMPTY} />;
  if (error && !data) return <LoadError error={error} retry={refetch} />;
  if (!data) return <div className="wrap pt-12"><div className="skeleton h-96 rounded-3xl" /></div>;
  const item = data.find((l) => l.id === Number(id));
  if (!item || item.showcase) return <Notice title="This item cannot be edited">It was removed, or it is a showcase item.</Notice>;
  const text = (n: number) => String(n);
  return (
    <Editor key={id} id={id} start={{
      ...item, price_per_day: text(item.price_per_day), deposit: text(item.deposit), retail_price: text(item.retail_price),
      min_days: text(item.min_days), max_days: text(item.max_days), included: item.included.join('\n'),
    }} />
  );
}

function Editor({ id, start }: { id?: string; start: Form }) {
  const [form, setForm] = useState<Form>(start);
  const [uploading, setUploading] = useState(0);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const set = (values: Partial<Form>) => setForm((old) => ({ ...old, ...values }));
  const save = useMutation({
    mutationFn: () => {
      const body = {
        title: form.title, category: form.category, description: form.description, condition: form.condition, price_per_day: Number(form.price_per_day),
        deposit: Number(form.deposit), retail_price: Number(form.retail_price), min_days: Number(form.min_days), max_days: Number(form.max_days),
        instant_book: form.instant_book, city: form.city, area: form.area, lat: form.lat, lng: form.lng, photos: form.photos,
        included: form.included.split('\n').map((line) => line.trim()).filter(Boolean),
      };
      return id ? api.put(`/listings/${id}`, body) : api.post('/listings', body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['listings'] });
      showToast('Sent for review. It goes live after an admin approves it.');
      navigate('/owner/items');
    },
  });
  const wrong = save.error instanceof ApiError ? save.error.field?.split('.')[0] : undefined;
  const problem = (name: string) => (wrong === name ? save.error?.message : undefined);
  const input = (name: 'title' | 'price_per_day' | 'deposit' | 'retail_price' | 'min_days' | 'max_days' | 'area', props: object = {}) => ({
    id: name, required: true, value: form[name], onChange: (e: ChangeEvent<HTMLInputElement>) => set({ [name]: e.target.value }), 'aria-describedby': `${name}-note`, className: inputClass, ...props,
  });
  const number = (min: number, max: number) => ({ type: 'number', inputMode: 'numeric' as const, min, max, step: 1 });

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])].slice(0, MAX_PHOTOS - form.photos.length);
    event.target.value = '';
    setUploading(files.length);
    for (const file of files) {
      try {
        const url = await uploadPhoto(file);
        setForm((old) => ({ ...old, photos: [...old.photos, url] }));
      } catch (err) {
        showToast((err as Error).message, { tone: 'error' });
      }
      setUploading((n) => n - 1);
    }
  }
  const earn = Math.round(Number(form.price_per_day) * 0.9) || 0;
  return (
    <div className="wrap max-w-3xl! pt-8 sm:pt-12">
      <PageTitle title={id ? 'Edit item' : 'List an item'} />
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); save.mutate(); }} className="grid gap-12">
        <fieldset className="grid gap-5">
          <legend className="mb-4 font-display text-2xl font-bold">Photos</legend>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            <AnimatePresence mode="popLayout">
              {form.photos.map((url, i) => (
                <motion.li key={url} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="relative aspect-square">
                  <img src={url} alt={`Photo ${i + 1}`} className="tile size-full rounded-2xl object-cover" />
                  <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => set({ photos: form.photos.filter((p) => p !== url) })} className="absolute top-1.5 right-1.5 grid size-10 place-items-center rounded-xl bg-surface/90"><X className="size-5" /></button>
                  {i === 0 && <span className="absolute bottom-1.5 left-1.5 rounded-lg bg-surface/90 px-2 text-base font-semibold">Cover</span>}
                </motion.li>
              ))}
              {Array.from({ length: uploading }, (_, i) => <motion.li key={`up${i}`} layout className="skeleton aspect-square rounded-2xl" />)}
              {form.photos.length + uploading < MAX_PHOTOS && (
                <motion.li key="add" layout className="aspect-square">
                  <label className="grid size-full cursor-pointer place-content-center justify-items-center gap-1 rounded-2xl border-2 border-dashed border-line p-2 text-center font-semibold text-muted transition-colors hover:border-brand hover:text-brand has-focus-visible:outline-3 has-focus-visible:outline-brand">
                    <ImagePlus aria-hidden className="size-7" />Add photos
                    <input type="file" accept="image/*" multiple onChange={addPhotos} disabled={uploading > 0} className="sr-only" />
                  </label>
                </motion.li>
              )}
            </AnimatePresence>
          </ul>
          {problem('photos') ? <p role="alert" className="text-bad">{problem('photos')}</p> : <p className="text-muted">Up to {MAX_PHOTOS}. Daylight and a plain background work best.</p>}
        </fieldset>

        <fieldset className="grid gap-5">
          <legend className="mb-4 font-display text-2xl font-bold">The item</legend>
          <Field id="title" label="Title" error={problem('title')}><input {...input('title', { minLength: 5, maxLength: 80, placeholder: '4-person camping tent' })} /></Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Select label="Category" required value={form.category} onChange={(e) => set({ category: e.target.value })} options={[['', 'Choose one'], ...CATEGORIES.map((c): [string, string] => [c, CATEGORY[c].name])]} />
            <Select label="Condition" value={form.condition} onChange={(e) => set({ condition: e.target.value })} options={Object.entries(CONDITION)} />
          </div>
          <Field id="description" label="Description" hint="Size, age, marks, and what the renter should bring." error={problem('description')}><textarea id="description" required minLength={20} maxLength={2000} rows={5} value={form.description} onChange={(e) => set({ description: e.target.value })} aria-describedby="description-note" className={inputClass} /></Field>
          <Field id="included" label="What is in the box" hint="One thing per line, up to 10." error={problem('included')}><textarea id="included" rows={3} value={form.included} onChange={(e) => set({ included: e.target.value })} placeholder={'Tent\nRain cover'} aria-describedby="included-note" className={inputClass} /></Field>
        </fieldset>

        <fieldset className="grid gap-5">
          <legend className="mb-4 font-display text-2xl font-bold">Rent and rules</legend>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field id="price_per_day" label="Rent a day (₹)" hint={earn ? `You get ${rupees(earn)}.` : undefined} error={problem('price_per_day')}><input {...input('price_per_day', number(10, 100000))} /></Field>
            <Field id="deposit" label="Deposit (₹)" hint="Covers damage." error={problem('deposit')}><input {...input('deposit', number(0, 200000))} /></Field>
            <Field id="retail_price" label="Price to buy (₹)" error={problem('retail_price')}><input {...input('retail_price', number(100, 5000000))} /></Field>
            <Field id="min_days" label="Shortest rental (days)" error={problem('min_days')}><input {...input('min_days', number(1, 30))} /></Field>
            <Field id="max_days" label="Longest rental (days)" error={problem('max_days')}><input {...input('max_days', number(1, 90))} /></Field>
          </div>
          <label className="flex gap-3 rounded-2xl bg-sunk p-4"><input type="checkbox" checked={form.instant_book} onChange={(e) => set({ instant_book: e.target.checked })} className="mt-1 size-5" /><span><b>Instant booking</b><span className="block text-muted">Paid bookings are accepted without asking you first.</span></span></label>
        </fieldset>

        <fieldset className="grid gap-5">
          <legend className="mb-4 font-display text-2xl font-bold">Pickup</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            <Select label="City" value={form.city} onChange={(e) => { const [lat, lng] = CITIES[e.target.value]!; set({ city: e.target.value, lat, lng }); }} options={Object.keys(CITIES).map((c): [string, string] => [c, c])} />
            <Field id="area" label="Area" error={problem('area')}><input {...input('area', { minLength: 2, maxLength: 60, placeholder: 'Vijay Nagar' })} /></Field>
          </div>
          <div>
            <p className="mb-2 font-semibold">Tap the map near your pickup point</p>
            <Suspense fallback={<div className="skeleton h-72 rounded-3xl" />}><PickMap lat={form.lat} lng={form.lng} onPick={(lat, lng) => set({ lat, lng })} className="h-72 rounded-3xl" /></Suspense>
            <p className="mt-2 text-muted">Renters see a circle around it, not the exact point.</p>
          </div>
        </fieldset>
        <div>
          {save.error && <p role="alert" className="mb-4 rounded-xl bg-bad-soft px-4 py-3 font-medium text-bad">{save.error.message}</p>}
          <Button type="submit" busy={save.isPending} disabled={uploading > 0} className="min-h-14 w-full text-lg sm:w-auto sm:px-10">Send for review</Button>
        </div>
      </form>
    </div>
  );
}
