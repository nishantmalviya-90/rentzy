import { motion } from 'motion/react';
import { useId } from 'react';
import { NavLink } from 'react-router';

/** Page tabs with a line that slides to the open one. */
export function Tabs({ label, tabs }: { label: string; tabs: [to: string, text: string, count?: number][] }) {
  const id = useId();
  return (
    <nav aria-label={label} className="no-bar -mx-4 mb-8 flex gap-1 overflow-x-auto border-b border-line px-4">
      {tabs.map(([to, text, count]) => (
        <NavLink key={to} to={to} end className={({ isActive }) => `relative flex shrink-0 items-center gap-2 px-4 py-3 font-semibold transition-colors ${isActive ? 'text-brand' : 'text-muted hover:text-ink'}`}>
          {({ isActive }) => <>{text}{Boolean(count) && <span className="rounded-full bg-peach px-2 text-sm font-bold text-on-peach">{count}</span>}{isActive && <motion.span layoutId={id} className="aurora absolute inset-x-2 -bottom-px h-1 rounded-t-full" />}</>}
        </NavLink>
      ))}
    </nav>
  );
}
