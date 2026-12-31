import { Bike, Camera, Gamepad2, Guitar, PartyPopper, Shirt, Tent, Wrench, type LucideIcon } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import type { Category } from '../lib/types.ts';

export const CATEGORY_ICON: Record<Category, LucideIcon> = {
  cameras: Camera, bikes: Bike, camping: Tent, outfits: Shirt, party: PartyPopper, gaming: Gamepad2, music: Guitar, tools: Wrench,
};

/** A photo on the sunset tile. While it loads, or if it is missing, the tile shows the category's icon. */
export function Photo({ src, category, alt, className = '', imgClass = '', eager, style }: {
  src?: string; category: Category; alt: string; className?: string; imgClass?: string; eager?: boolean; style?: CSSProperties;
}) {
  const [state, setState] = useState<{ src?: string; is: 'loading' | 'ready' | 'missing' }>({ src, is: 'loading' });
  const is = state.src === src ? state.is : 'loading';
  const Icon = CATEGORY_ICON[category];
  return (
    <span className={`tile relative block overflow-hidden ${className}`} style={style}>
      {is !== 'ready' && <Icon aria-hidden strokeWidth={1.25} className="absolute inset-0 m-auto size-1/3 max-h-32 text-white/85" />}
      {src && is !== 'missing' && (
        <img
          key={src}
          src={src}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          // A photo from the browser's cache can be ready before React listens for "load"
          ref={(img) => { if (img?.complete && img.naturalWidth && is !== 'ready') setState({ src, is: 'ready' }); }}
          onLoad={() => setState({ src, is: 'ready' })}
          onError={() => setState({ src, is: 'missing' })}
          className={`absolute inset-0 size-full object-cover transition-[opacity,transform] duration-500 ease-out-soft ${is === 'ready' ? 'opacity-100' : 'opacity-0'} ${imgClass}`}
        />
      )}
    </span>
  );
}
