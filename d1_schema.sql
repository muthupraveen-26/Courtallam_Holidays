-- Auto-generated D1 Schema from actual Supabase columns
-- Generated: 2026-07-08T09:30:01.557Z

CREATE TABLE IF NOT EXISTS hotels (
  id TEXT PRIMARY KEY,
  name TEXT,
  description TEXT,
  images TEXT DEFAULT '[]',
  amenities TEXT DEFAULT '[]',
  rooms_count INTEGER,
  available INTEGER,
  created_at TEXT,
  location TEXT,
  display_order INTEGER
);

CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  name TEXT,
  price REAL,
  category TEXT,
  image TEXT,
  amenities TEXT DEFAULT '[]',
  description TEXT,
  available INTEGER,
  capacity INTEGER,
  check_in_time TEXT,
  check_out_time TEXT,
  weekday_price REAL,
  weekday_original_price REAL,
  weekend_price REAL,
  weekend_original_price REAL,
  images TEXT DEFAULT '[]',
  is_offer INTEGER,
  hotel_id TEXT,
  room_count INTEGER,
  is_24_hours INTEGER,
  is_ac INTEGER,
  exclusions TEXT DEFAULT '[]',
  inclusions TEXT DEFAULT '[]',
  display_order INTEGER,
  is_popular INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS packages (
  id TEXT PRIMARY KEY,
  title TEXT,
  price REAL,
  duration TEXT,
  category TEXT,
  image TEXT,
  description TEXT,
  weekday_price REAL,
  weekday_original_price REAL,
  weekend_price REAL,
  weekend_original_price REAL,
  images TEXT DEFAULT '[]',
  is_offer INTEGER,
  is_popular INTEGER,
  display_order INTEGER,
  inclusions TEXT DEFAULT '[]',
  itinerary TEXT DEFAULT '[]',
  available INTEGER,
  has_min_capacity TEXT,
  min_persons TEXT,
  has_max_capacity TEXT,
  max_persons TEXT,
  mode_of_transport TEXT,
  exclusions TEXT DEFAULT '[]',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transport (
  id TEXT PRIMARY KEY,
  name TEXT,
  price REAL,
  category TEXT,
  image TEXT,
  description TEXT,
  capacity INTEGER,
  weekday_price REAL,
  weekday_original_price REAL,
  weekend_price REAL,
  weekend_original_price REAL,
  images TEXT DEFAULT '[]',
  is_offer INTEGER,
  is_available TEXT,
  mode_of_transport TEXT,
  exclusions TEXT DEFAULT '[]',
  terms TEXT,
  inclusions TEXT DEFAULT '[]',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS banners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  image_url TEXT,
  display_order INTEGER,
  is_active INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS glimpses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT,
  description TEXT,
  image_url TEXT,
  display_order INTEGER,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT,
  is_active INTEGER,
  display_order INTEGER,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  customer_name TEXT,
  rating INTEGER,
  review_text TEXT,
  image_url TEXT,
  display_order INTEGER,
  created_at TEXT,
  is_approved TEXT
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  email TEXT,
  password_hash TEXT,
  role TEXT,
  name TEXT,
  failed_login_attempts INTEGER,
  locked_until TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  item_type TEXT,
  item_id TEXT,
  check_in TEXT,
  guests TEXT,
  status TEXT,
  created_at TEXT,
  check_out TEXT,
  message TEXT,
  amount REAL,
  provider_name TEXT,
  provider_upi TEXT,
  provider_phone TEXT,
  provider_qr_url TEXT,
  payment_notes TEXT,
  booking_documents TEXT DEFAULT '[]',
  unique_booking_id TEXT,
  invoice_pdf_url TEXT,
  advance_amount REAL,
  balance_amount REAL,
  invoice_number TEXT,
  is_duplicate INTEGER,
  terms TEXT,
  item_title TEXT,
  terms_override TEXT,
  commission REAL
);

CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  email TEXT,
  subject TEXT,
  message TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS page_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  page TEXT,
  viewed_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  name TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  name TEXT,
  location TEXT,
  description TEXT,
  images TEXT DEFAULT '[]',
  amenities TEXT DEFAULT '[]',
  provider_name TEXT,
  provider_phone TEXT,
  provider_cost REAL,
  is_active INTEGER DEFAULT 1,
  display_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS vehicles (
  id TEXT PRIMARY KEY,
  name TEXT,
  category TEXT,
  registration_number TEXT,
  capacity INTEGER,
  luggage_capacity INTEGER,
  is_ac INTEGER DEFAULT 1,
  operator_name TEXT,
  driver_id TEXT,
  rate_per_km REAL,
  status TEXT DEFAULT 'Available',
  images TEXT DEFAULT '[]',
  description TEXT,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS drivers (
  id TEXT PRIMARY KEY,
  name TEXT,
  phone TEXT,
  vehicle_id TEXT,
  status TEXT DEFAULT 'Available',
  bata_rate REAL DEFAULT 0,
  notes TEXT,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS enquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  enquiry_code TEXT UNIQUE,
  customer_name TEXT,
  customer_phone TEXT,
  customer_email TEXT,
  service_type TEXT,
  travel_date TEXT,
  return_date TEXT,
  passengers INTEGER DEFAULT 1,
  requirements_json TEXT DEFAULT '{}',
  status TEXT DEFAULT 'New',
  assigned_staff TEXT,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quotations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quotation_code TEXT UNIQUE,
  enquiry_id INTEGER,
  customer_name TEXT,
  customer_phone TEXT,
  customer_email TEXT,
  room_price REAL DEFAULT 0,
  vehicle_price REAL DEFAULT 0,
  extra_price REAL DEFAULT 0,
  subtotal REAL DEFAULT 0,
  discount REAL DEFAULT 0,
  tax REAL DEFAULT 0,
  total_price REAL DEFAULT 0,
  total_amount REAL DEFAULT 0,
  advance_required REAL DEFAULT 0,
  balance_amount REAL DEFAULT 0,
  terms TEXT,
  internal_note TEXT,
  status TEXT DEFAULT 'Draft',
  valid_until TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quotation_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quotation_id INTEGER,
  item_type TEXT,
  item_title TEXT,
  description TEXT,
  quantity INTEGER DEFAULT 1,
  price REAL DEFAULT 0,
  total_price REAL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS seasonal_campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT,
  banner_url TEXT,
  active_text TEXT,
  target_url TEXT,
  start_date TEXT,
  end_date TEXT,
  is_active INTEGER DEFAULT 1,
  display_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sabarimala_routes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  route_name TEXT,
  temple_stops TEXT DEFAULT '[]',
  duration TEXT,
  vehicle_options TEXT DEFAULT '[]',
  starting_price REAL DEFAULT 0,
  description TEXT,
  is_active INTEGER DEFAULT 1,
  display_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_rooms_hotel_id ON rooms(hotel_id);
CREATE INDEX IF NOT EXISTS idx_rooms_display_order ON rooms(display_order);
CREATE INDEX IF NOT EXISTS idx_packages_display_order ON packages(display_order);
CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON bookings(created_at);
CREATE INDEX IF NOT EXISTS idx_page_views_viewed_at ON page_views(viewed_at);
CREATE INDEX IF NOT EXISTS idx_enquiries_code ON enquiries(enquiry_code);
CREATE INDEX IF NOT EXISTS idx_enquiries_phone ON enquiries(customer_phone);
CREATE INDEX IF NOT EXISTS idx_quotations_code ON quotations(quotation_code);

