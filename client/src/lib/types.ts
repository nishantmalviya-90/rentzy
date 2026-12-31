export type Category = 'cameras' | 'bikes' | 'camping' | 'outfits' | 'party' | 'gaming' | 'music' | 'tools';
export type BookingStatus = 'requested' | 'accepted' | 'active' | 'disputed' | 'completed' | 'rejected' | 'cancelled';
export type Action = 'accept' | 'reject' | 'cancel' | 'handover' | 'return' | 'report-damage' | 'accept-claim' | 'resolve';
export type Condition = 'new' | 'excellent' | 'good';

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'admin';
  city: string;
  is_demo: boolean;
}

/** What a listing card shows. */
export interface Card {
  id: number;
  title: string;
  category: Category;
  price_per_day: number;
  deposit: number;
  retail_price: number;
  condition: Condition;
  city: string;
  area: string;
  lat: number;
  lng: number;
  photos: string[];
  instant_book: boolean;
  min_days: number;
  max_days: number;
  status: 'review' | 'live' | 'paused' | 'rejected' | 'archived';
  owner_id: number;
  owner_name: string;
  showcase: boolean;
  rating: number;
  reviews: number;
}
export interface Listing extends Card {
  description: string;
  included: string[];
  times_rented: number;
}
export interface Range {
  start: string;
  end: string;
}
export interface Review {
  id: number;
  rating: number;
  body: string;
  author: string;
  created_at: string;
}
export interface ItemPage {
  listing: Listing & { owner_since: string };
  booked: Range[];
  reviews: Review[];
  similar: Card[];
}

export interface QuoteLine extends Range {
  listingId: number;
  listing: Pick<Card, 'id' | 'title' | 'category' | 'photos' | 'city' | 'area' | 'owner_name' | 'price_per_day' | 'instant_book'> | null;
  days: number;
  full: number;
  saved: number;
  savedPercent: number;
  rent: number;
  deposit: number;
  delivery: number;
  problem: string | null;
}
export interface Quote {
  lines: QuoteLine[];
  coupon: { code: string | null; discount: number; message: string | null };
  rent: number;
  deposit: number;
  delivery: number;
  discount: number;
  total: number;
}

export interface Booking {
  id: number;
  order_id: number;
  listing_id: number;
  start_date: string;
  end_date: string;
  rent: number;
  discount: number;
  delivery_fee: number;
  deposit: number;
  status: BookingStatus;
  refund: number;
  damage_amount: number;
  damage_note: string;
  owner_payout: number;
  title: string;
  category: Category;
  photos: string[];
  city: string;
  area: string;
  owner_id: number;
  owner_name: string;
  renter_id: number;
  renter_name: string;
  delivery: boolean;
  reviewed: boolean;
}
export interface BookingPage {
  booking: Booking & { address: string; phone: string };
  events: { status: BookingStatus; note: string; created_at: string }[];
  party: 'renter' | 'owner' | 'admin';
  actions: Action[];
  cancelRefund: number;
  autopilot: boolean;
}

export interface ChatRow {
  id: number;
  title: string;
  photos: string[];
  category: Category;
  other_name: string;
  last_message: string | null;
  unread: number;
  updated_at: string;
}
export interface ChatPage {
  chat: { id: number; listing_id: number; title: string; photos: string[]; category: Category; price_per_day: number; other_name: string };
  messages: { id: number; sender_id: number; body: string; created_at: string }[];
}
