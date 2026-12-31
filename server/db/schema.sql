-- Runs on every start. Every statement is safe to repeat.

-- Lets one exclusion rule compare a number (listing) and a date range together
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  city          TEXT NOT NULL DEFAULT '',
  is_demo       BOOLEAN NOT NULL DEFAULT false,
  suspended     BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Uploaded photos. Free hosts wipe their disk on restart, so the files live in the database.
CREATE TABLE IF NOT EXISTS images (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id   INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mime       TEXT NOT NULL,
  bytes      BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS listings (
  id            SERIAL PRIMARY KEY,
  seed_key      TEXT UNIQUE,
  owner_id      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  category      TEXT NOT NULL,
  description   TEXT NOT NULL,
  condition     TEXT NOT NULL CHECK (condition IN ('new', 'excellent', 'good')),
  price_per_day INT NOT NULL CHECK (price_per_day > 0),
  deposit       INT NOT NULL CHECK (deposit >= 0),
  retail_price  INT NOT NULL CHECK (retail_price > 0),
  min_days      INT NOT NULL DEFAULT 1 CHECK (min_days >= 1),
  max_days      INT NOT NULL DEFAULT 60,
  instant_book  BOOLEAN NOT NULL DEFAULT false,
  city          TEXT NOT NULL,
  area          TEXT NOT NULL,
  lat           DOUBLE PRECISION NOT NULL,
  lng           DOUBLE PRECISION NOT NULL,
  photos        JSONB NOT NULL DEFAULT '[]',
  included      JSONB NOT NULL DEFAULT '[]',
  status        TEXT NOT NULL DEFAULT 'review' CHECK (status IN ('review', 'live', 'paused', 'rejected', 'archived')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (max_days >= min_days)
);
CREATE INDEX IF NOT EXISTS listings_browse ON listings (status, category, city);
CREATE INDEX IF NOT EXISTS listings_owner ON listings (owner_id);

CREATE TABLE IF NOT EXISTS favorites (
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id INT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);

CREATE TABLE IF NOT EXISTS coupons (
  code         TEXT PRIMARY KEY,
  percent      INT NOT NULL CHECK (percent BETWEEN 1 AND 90),
  max_discount INT NOT NULL CHECK (max_discount > 0),
  min_rent     INT NOT NULL DEFAULT 0,
  active       BOOLEAN NOT NULL DEFAULT true,
  demo_only    BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One checkout. It can hold bookings from several owners.
CREATE TABLE IF NOT EXISTS orders (
  id          SERIAL PRIMARY KEY,
  renter_id   INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status      TEXT NOT NULL DEFAULT 'awaiting' CHECK (status IN ('awaiting', 'paid', 'expired')),
  coupon_code TEXT,
  delivery    BOOLEAN NOT NULL DEFAULT false,
  address     TEXT NOT NULL DEFAULT '',
  phone       TEXT NOT NULL DEFAULT '',
  total       INT NOT NULL,
  gateway_ref TEXT NOT NULL UNIQUE,
  payment_id  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS orders_renter ON orders (renter_id);

CREATE TABLE IF NOT EXISTS bookings (
  id            SERIAL PRIMARY KEY,
  order_id      INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  listing_id    INT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  start_date    DATE NOT NULL,
  end_date      DATE NOT NULL,
  -- Prices are copied here, so a later price change never alters an old booking
  price_per_day INT NOT NULL,
  rent          INT NOT NULL,
  discount      INT NOT NULL DEFAULT 0,
  delivery_fee  INT NOT NULL DEFAULT 0,
  deposit       INT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'held' CHECK (status IN
                ('held', 'requested', 'accepted', 'active', 'disputed', 'completed', 'rejected', 'cancelled', 'expired')),
  refund        INT NOT NULL DEFAULT 0,
  damage_amount INT NOT NULL DEFAULT 0,
  damage_note   TEXT NOT NULL DEFAULT '',
  owner_payout  INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date),
  -- The database itself refuses two running bookings of one item on the same day, even if two people pay at once
  CONSTRAINT no_double_booking EXCLUDE USING gist (
    listing_id WITH =,
    daterange(start_date, end_date, '[]') WITH &&
  ) WHERE (status IN ('held', 'requested', 'accepted', 'active'))
);
CREATE INDEX IF NOT EXISTS bookings_order ON bookings (order_id);
CREATE INDEX IF NOT EXISTS bookings_listing ON bookings (listing_id);

CREATE TABLE IF NOT EXISTS booking_events (
  id         SERIAL PRIMARY KEY,
  booking_id INT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  status     TEXT NOT NULL,
  note       TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS booking_events_booking ON booking_events (booking_id);

CREATE TABLE IF NOT EXISTS reviews (
  id         SERIAL PRIMARY KEY,
  listing_id INT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  booking_id INT UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  author_id  INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating     INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body       TEXT NOT NULL,
  seeded     BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reviews_listing ON reviews (listing_id);

CREATE TABLE IF NOT EXISTS conversations (
  id         SERIAL PRIMARY KEY,
  listing_id INT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  renter_id  INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (listing_id, renter_id)
);
CREATE TABLE IF NOT EXISTS messages (
  id              SERIAL PRIMARY KEY,
  conversation_id INT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body            TEXT NOT NULL,
  read            BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_conversation ON messages (conversation_id, id);

CREATE TABLE IF NOT EXISTS notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  link       TEXT NOT NULL,
  read       BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications (user_id, id DESC);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
)
