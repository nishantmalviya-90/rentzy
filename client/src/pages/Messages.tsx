import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, SendHorizontal } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, useParams } from 'react-router';
import { RowsSkeleton } from '../components/BookingRow.tsx';
import { Photo } from '../components/Photo.tsx';
import { buttonClass, IconButton, inputClass, LoadError, Notice, useTitle } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { rupees, timeAgo } from '../lib/format.ts';
import { sendTyping, useTyping } from '../lib/live.ts';
import { useToast } from '../lib/toast.tsx';
import type { ChatPage, ChatRow } from '../lib/types.ts';

function Conversation({ id }: { id: number }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [text, setText] = useState('');
  const { data, error, refetch } = useQuery({ queryKey: ['chats', id], queryFn: () => api.get<ChatPage>(`/chats/${id}`) });
  const typing = useTyping(id);
  const list = useRef<HTMLOListElement>(null);
  const opened = useRef(false);
  const send = useMutation({
    mutationFn: (body: string) => api.post(`/chats/${id}/messages`, { body }),
    // The message appears at once. If sending fails, it goes back into the box.
    onMutate: (body) => {
      const before = queryClient.getQueryData<ChatPage>(['chats', id]);
      if (before) queryClient.setQueryData(['chats', id], { ...before, messages: [...before.messages, { id: -Date.now(), sender_id: user!.id, body, created_at: new Date().toISOString() }] });
      setText('');
      return before;
    },
    onError: (err, body, before) => { queryClient.setQueryData(['chats', id], before); setText(body); showToast(err.message, { tone: 'error' }); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['chats'] }),
  });
  const count = data?.messages.length;
  useEffect(() => {
    if (!count) return;
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: opened.current ? 'smooth' : 'instant' });
    opened.current = true;
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }, [count, typing, queryClient]);

  if (error && !data) return <LoadError error={error} retry={refetch} />;
  if (!data) return <div className="p-6"><RowsSkeleton /></div>;
  const submit = (event: FormEvent) => { event.preventDefault(); if (text.trim()) send.mutate(text.trim()); };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b border-line p-3 sm:p-4">
        <Link to="/messages" aria-label="All messages" className="grid size-11 place-items-center rounded-2xl hover:bg-sunk lg:hidden"><ChevronLeft className="size-6" /></Link>
        <Photo src={data.chat.photos[0]} category={data.chat.category} alt="" eager className="size-12 shrink-0 rounded-xl" />
        <div className="min-w-0"><h1 className="truncate text-xl">{data.chat.other_name}</h1><Link to={`/items/${data.chat.listing_id}`} className="block truncate text-muted hover:text-brand">{data.chat.title}, {rupees(data.chat.price_per_day)} a day</Link></div>
      </div>
      <ol ref={list} aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4 sm:p-6">
        {data.messages.length === 0 && <li className="m-auto text-muted">Ask about pickup, condition or how it works.</li>}
        <AnimatePresence initial={false}>
          {data.messages.map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <motion.li key={m.id} initial={m.id < 0 || !mine ? { opacity: 0, y: 14, scale: 0.96 } : false} animate={{ opacity: 1, y: 0, scale: 1 }} className={`max-w-[80%] ${mine ? 'self-end' : 'self-start'}`}>
                <p className={`rounded-3xl px-4 py-2.5 break-words whitespace-pre-wrap ${mine ? 'rounded-br-md bg-[#6a35e0] text-white' : 'rounded-bl-md bg-sunk'}`}>{m.body}</p>
                <p className={`mt-0.5 px-2 text-sm text-muted ${mine ? 'text-right' : ''}`}>{timeAgo(m.created_at)}</p>
              </motion.li>
            );
          })}
        </AnimatePresence>
        {typing && <li role="status" className="flex items-center gap-2 self-start text-muted"><span aria-hidden className="dots text-brand"><i /><i /><i /></span>{typing} is typing</li>}
      </ol>
      <form onSubmit={submit} className="flex gap-2 border-t border-line p-3 sm:p-4">
        <label htmlFor="message" className="sr-only">Message</label>
        <input id="message" autoComplete="off" maxLength={1000} value={text} onChange={(e) => { setText(e.target.value); sendTyping(id); }} placeholder="Write a message" className={inputClass} />
        <IconButton label="Send" type="submit" disabled={!text.trim()} className="aurora size-12! text-white! disabled:opacity-50"><SendHorizontal className="size-5" /></IconButton>
      </form>
    </div>
  );
}

export function Messages() {
  const id = Number(useParams().id) || null;
  useTitle('Messages');
  const { data, error, refetch } = useQuery({ queryKey: ['chats'], queryFn: async () => (await api.get<{ chats: ChatRow[] }>('/chats')).chats });
  return (
    <div className="wrap grid h-[calc(100dvh-4.25rem-4.75rem)] grid-cols-1 md:h-[calc(100dvh-4.25rem)] lg:grid-cols-[22rem_1fr]">
      <section aria-label="All chats" className={`min-h-0 overflow-y-auto border-line pt-6 lg:block lg:border-r lg:pr-4 ${id ? 'hidden' : ''}`}>
        <h2 className="mb-4 text-3xl">Messages</h2>
        {error && !data ? <LoadError error={error} retry={refetch} /> : !data ? <RowsSkeleton />
          : data.length === 0 ? <Notice title="No messages yet" action={<Link to="/browse" className={buttonClass()}>Browse items</Link>}>Open an item and ask its owner a question.</Notice>
          : (
            <ul className="pb-4">
              {data.map((chat) => (
                <motion.li key={chat.id} layout>
                  <NavLink to={`/messages/${chat.id}`} className={({ isActive }) => `flex gap-3 rounded-2xl p-3 transition-colors ${isActive ? 'bg-brand-soft' : 'hover:bg-sunk'}`}>
                    <Photo src={chat.photos[0]} category={chat.category} alt="" className="size-14 shrink-0 rounded-xl" />
                    <span className="min-w-0 flex-1">
                      <span className="flex justify-between gap-2"><b className="truncate">{chat.other_name}</b><span className="shrink-0 text-base text-muted">{timeAgo(chat.updated_at)}</span></span>
                      <span className="flex items-center gap-2"><span className={`truncate ${chat.unread ? 'font-semibold' : 'text-muted'}`}>{chat.last_message ?? chat.title}</span>{chat.unread > 0 && <span aria-label={`${chat.unread} unread`} className="ml-auto size-2.5 shrink-0 rounded-full bg-[#c22f78]" />}</span>
                    </span>
                  </NavLink>
                </motion.li>
              ))}
            </ul>
          )}
      </section>
      <section aria-label="Chat" className={`min-h-0 ${id ? '' : 'hidden lg:block'}`}>
        {id ? <Conversation key={id} id={id} /> : <div className="grid h-full place-items-center text-muted">Choose a chat to read it.</div>}
      </section>
    </div>
  );
}
