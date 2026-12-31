export type Role = 'user' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  city: string;
  is_demo: boolean;
}

export const CATEGORIES = ['cameras', 'bikes', 'camping', 'outfits', 'party', 'gaming', 'music', 'tools'] as const;

export type BookingStatus =
  | 'held' | 'requested' | 'accepted' | 'active' | 'disputed' | 'completed' | 'rejected' | 'cancelled' | 'expired';

export interface Listing {
  id: number;
  seed_key: string | null;
  owner_id: number;
  title: string;
  category: string;
  price_per_day: number;
  deposit: number;
  min_days: number;
  max_days: number;
  instant_book: boolean;
  city: string;
  area: string;
  photos: string[];
  status: string;
}

declare global {
  namespace Express {
    interface Request {
      user: User;
    }
  }
}
