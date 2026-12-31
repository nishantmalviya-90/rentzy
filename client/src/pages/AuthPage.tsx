import { useMutation } from '@tanstack/react-query';
import { ArrowRight, KeyRound, ShieldCheck, ShoppingBag } from 'lucide-react';
import { motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Button, Field, inputClass, useTitle } from '../components/ui.tsx';
import { ApiError } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';

const DEMOS = [
  { as: 'renter', name: 'Riya, a renter', text: 'Book, pay, chat, cancel and review', to: '/bookings', icon: ShoppingBag },
  { as: 'owner', name: 'Aarav, an owner', text: 'Accept requests, hand over, see earnings', to: '/owner', icon: KeyRound },
  { as: 'admin', name: 'The admin', text: 'Approve items, settle damage reports', to: '/admin', icon: ShieldCheck },
];

export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const login = mode === 'login';
  useTitle(login ? 'Log in' : 'Create an account');
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const enter = useMutation({
    mutationFn: ({ path, body }: { path: Parameters<typeof signIn>[0]; body: object; to?: string }) => signIn(path, body),
    onSuccess: (_user, { to }) => navigate(from ?? to ?? '/browse', { replace: true, viewTransition: true }),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    enter.mutate(login ? { path: '/auth/login', body: { email: form.email, password: form.password } } : { path: '/auth/signup', body: form });
  };
  const field = enter.error instanceof ApiError ? enter.error.field : undefined;
  const input = (name: keyof typeof form, props: object) => ({ id: name, value: form[name], onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }), required: true, className: inputClass, ...props });

  return (
    <div className="wrap grid gap-12 pt-10 sm:pt-16 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
      <section>
        <h1 className="text-4xl sm:text-6xl">Look around first</h1>
        <p className="mt-4 max-w-md text-lg text-muted">Open a ready account with one tap. Nothing to fill in, and it resets every day.</p>
        <ul className="mt-8 grid gap-3">
          {DEMOS.map(({ as, name, text, to, icon: Icon }, i) => (
            <motion.li key={as} initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 * i, ease: [0.22, 1, 0.36, 1], duration: 0.5 }}>
              <button type="button" disabled={enter.isPending} onClick={() => enter.mutate({ path: '/auth/demo', body: { as }, to })} className="group flex w-full items-center gap-4 rounded-3xl bg-sunk p-4 text-left transition-[background-color,transform] hover:bg-brand-soft active:scale-[0.99] disabled:opacity-60 sm:p-5">
                <span className="aurora grid size-14 shrink-0 place-items-center rounded-2xl"><Icon aria-hidden className="size-6" /></span>
                <span className="flex-1"><b className="font-display text-xl">{name}</b><span className="block text-muted">{text}</span></span>
                <ArrowRight aria-hidden className="size-6 text-brand transition-transform group-hover:translate-x-1" />
              </button>
            </motion.li>
          ))}
        </ul>
      </section>
      <section className="self-start rounded-[2rem] border border-line bg-surface p-6 sm:p-8">
        <h2 className="text-2xl">{login ? 'Log in to your account' : 'Create an account'}</h2>
        <form onSubmit={submit} className="mt-6 grid gap-5">
          {!login && <Field id="name" label="Name" error={field === 'name' ? enter.error?.message : undefined}><input {...input('name', { autoComplete: 'name', minLength: 2, maxLength: 60 })} /></Field>}
          <Field id="email" label="Email" error={field === 'email' ? enter.error?.message : undefined}><input {...input('email', { type: 'email', autoComplete: 'email' })} /></Field>
          <Field id="password" label="Password" hint={login ? undefined : 'At least 8 characters.'} error={field === 'password' ? enter.error?.message : undefined}><input {...input('password', { type: 'password', autoComplete: login ? 'current-password' : 'new-password', minLength: login ? 1 : 8, maxLength: 72 })} /></Field>
          {enter.error && !field && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 font-medium text-bad">{enter.error.message}</p>}
          <Button type="submit" busy={enter.isPending} className="min-h-14 text-lg">{login ? 'Log in' : 'Create account'}</Button>
        </form>
        <p className="mt-5 text-muted">{login ? 'New here? ' : 'Already have an account? '}<Link to={login ? '/signup' : '/login'} state={{ from }} className="font-semibold text-brand hover:underline">{login ? 'Create an account' : 'Log in'}</Link></p>
      </section>
    </div>
  );
}
