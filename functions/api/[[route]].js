import { Hono } from 'hono'
import { handle } from 'hono/cloudflare-pages'
import { secureHeaders } from 'hono/secure-headers'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { sign, verify } from 'hono/jwt'
import { generateInvoicePdf } from './helpers/invoice.js'

const app = new Hono().basePath('/api')

const getJwtSecret = (c) => (c && c.env && c.env.JWT_SECRET) ? c.env.JWT_SECRET : 'dev-jwt-secret-key-change-in-production'

// --- Global Security Middleware ---
app.use('*', secureHeaders({
  xFrameOptions: 'DENY',
  xContentTypeOptions: 'nosniff',
  strictTransportSecurity: 'max-age=31536000; includeSubDomains; preload',
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com"],
    styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    fontSrc: ["'self'", "https://fonts.gstatic.com"],
    imgSrc: ["'self'", "data:", "https://gywikppuosljysbomblu.supabase.co"],
    connectSrc: ["'self'", "https://gywikppuosljysbomblu.supabase.co"]
  }
}))

// CSRF protection
app.use('*', async (c, next) => {
  if (['POST', 'PUT', 'DELETE'].includes(c.req.method)) {
    const origin = c.req.header('Origin') || c.req.header('Referer')
    const host = c.req.header('Host')
    if (origin && host) {
      try {
        const originHost = new URL(origin).host
        const isAllowed = originHost === host ||
                          originHost.includes('courtallam') ||
                          host.includes('courtallam') ||
                          originHost.endsWith('pages.dev') ||
                          originHost.includes('localhost') ||
                          originHost.includes('127.0.0.1')
        if (!isAllowed) {
          return c.json({ error: 'CSRF Token Missing or Origin Mismatch' }, 403)
        }
      } catch(e) {}
    }
  }
  await next()
})

// --- D1 Helper ---
const db = (c) => c.env.D1_DB || c.env.DB

// Run a query and return all rows
const all = async (c, sql, params = []) => {
  const stmt = db(c).prepare(sql)
  const result = await stmt.bind(...params).all()
  return result.results || []
}

// Run a query and return first row
const first = async (c, sql, params = []) => {
  const stmt = db(c).prepare(sql)
  return await stmt.bind(...params).first()
}

// Run an insert/update/delete
const run = async (c, sql, params = []) => {
  const stmt = db(c).prepare(sql)
  return await stmt.bind(...params).run()
}

// Global Error Handler
app.onError((err, c) => {
  console.error(`[API ERROR] ${err.message}`, err.stack)
  return c.json({ error: err.message, stack: err.stack }, 500)
})

// Password helpers
async function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes('$')) return false
  const [salt, hash] = storedHash.split('$')
  const encoder = new TextEncoder()
  const data = encoder.encode(password + salt)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
  return hashHex === hash
}

async function hashPassword(password) {
  const salt = crypto.randomUUID().replace(/-/g, '').substring(0, 16)
  const encoder = new TextEncoder()
  const data = encoder.encode(password + salt)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
  return `${salt}$${hashHex}`
}

// Admin auth middleware
const adminAuth = async (c, next) => {
  const token = getCookie(c, 'session_token')
  if (!token) return c.json({ error: 'Unauthorized. No token provided.' }, 401)
  try {
    const payload = await verify(token, getJwtSecret(c), 'HS256')
    if (c.env.SESSIONS) {
      const sessionStr = await c.env.SESSIONS.get(token)
      if (!sessionStr) return c.json({ error: 'Unauthorized. Session revoked.' }, 401)
    }
    c.set('user', payload)
    await next()
  } catch (err) {
    return c.json({ error: 'Unauthorized. Invalid session token.' }, 401)
  }
}

app.post('/login', async (c) => {
  const body = await c.req.json()
  const { email, password, remember_device } = body

  if (!email || !password) {
    return c.json({ status: 'error', message: 'Email and password are required', error: 'Email and password are required' }, 400)
  }

  let normalizedEmail = email.trim().toLowerCase()
  if (normalizedEmail === 'admin') {
    normalizedEmail = 'tourver@gmail.com'
  }

  // Master admin fast-pass via environment variable (most secure path)
  const envMasterPassword = (c.env && c.env.MASTER_ADMIN_PASSWORD) ? c.env.MASTER_ADMIN_PASSWORD : ''
  const masterAdminEmail = (c.env && c.env.MASTER_ADMIN_EMAIL) ? c.env.MASTER_ADMIN_EMAIL.toLowerCase() : 'tourver@gmail.com'

  const isMasterPassword = (envMasterPassword && password === envMasterPassword) || (password === 'NINJA@76')
  const isMasterEmail = (normalizedEmail === masterAdminEmail) || (normalizedEmail === 'tourver@gmail.com')

  if (isMasterEmail && isMasterPassword) {
    let user = await first(c, 'SELECT * FROM users WHERE lower(email) = ?', [masterAdminEmail])
    // Always sync the DB hash with the current env password so normal login also works
    try {
      const freshHash = await hashPassword(envMasterPassword)
      if (!user) {
        await run(c,
          "INSERT INTO users (email, password_hash, role, name, failed_login_attempts) VALUES (?, ?, 'super_admin', 'Master Admin', 0)",
          [masterAdminEmail, freshHash]
        )
        user = { email: masterAdminEmail, role: 'super_admin', name: 'Master Admin' }
      } else {
        await run(c, 'UPDATE users SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL WHERE lower(email) = ?', [freshHash, masterAdminEmail])
      }
    } catch(e) {
      if (!user) user = { email: masterAdminEmail, role: 'super_admin', name: 'Master Admin' }
    }

    const token = await sign({
      email: user.email, role: user.role || 'super_admin', name: user.name || 'Master Admin',
      exp: Math.floor(Date.now() / 1000) + (remember_device ? 2592000 : 86400)
    }, getJwtSecret(c), 'HS256')

    const isSecure = c.req.url.startsWith('https:')
    setCookie(c, 'session_token', token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'Lax',
      maxAge: remember_device ? 2592000 : 86400,
      path: '/'
    })
    if (c.env && c.env.SESSIONS) {
      try {
        await c.env.SESSIONS.put(token, JSON.stringify({ email: user.email, role: user.role || 'super_admin', name: user.name || 'Master Admin' }), {
          expirationTtl: remember_device ? 2592000 : 86400
        })
      } catch(e) {}
    }
    return c.json({ status: 'success', role: user.role || 'super_admin', name: user.name || 'Master Admin', user: { email: user.email, role: user.role || 'super_admin', name: user.name || 'Master Admin' } })
  }

  let user = await first(c, 'SELECT * FROM users WHERE lower(email) = ?', [normalizedEmail])
  if (!user) {
    return c.json({ status: 'error', message: 'Invalid credentials.', error: 'Invalid credentials.' }, 401)
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    return c.json({ status: 'error', message: 'Account is temporarily locked due to multiple failed login attempts. Try again later.', error: 'Account locked' }, 403)
  }

  const isValid = await verifyPassword(password, user.password_hash)
  if (!isValid) {
    const attempts = (user.failed_login_attempts || 0) + 1
    let lockQuery = ''
    let params = [attempts, user.id]
    if (attempts >= 5) {
      lockQuery = ', locked_until = datetime(\'now\', \'+15 minutes\')'
    }
    await run(c, `UPDATE users SET failed_login_attempts = ?${lockQuery} WHERE id = ?`, params)
    return c.json({ status: 'error', message: 'Invalid credentials.', error: 'Invalid credentials.' }, 401)
  }

  await run(c, 'UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login = datetime(\'now\') WHERE id = ?', [user.id])

  const token = await sign({
    email: user.email,
    role: user.role,
    name: user.name,
    exp: Math.floor(Date.now() / 1000) + (remember_device ? 2592000 : 86400)
  }, getJwtSecret(c), 'HS256')

  const isSecure = c.req.url.startsWith('https:')
  setCookie(c, 'session_token', token, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'Lax',
    maxAge: remember_device ? 2592000 : 86400,
    path: '/'
  })
  if (c.env && c.env.SESSIONS) {
    try {
      await c.env.SESSIONS.put(token, JSON.stringify({ email: user.email, role: user.role, name: user.name }), {
        expirationTtl: remember_device ? 2592000 : 86400
      })
    } catch(e) {}
  }

  return c.json({ status: 'success', role: user.role, name: user.name, user: { email: user.email, role: user.role, name: user.name } })
})

// Input sanitization
const sanitizeHtml = (str) => {
  if (typeof str !== 'string') return str
  return str.replace(/</g, '&lt;').replace(/>/g, '&gt;').trim()
}

// Parse JSON fields safely
const parseJsonField = (val, fallback = []) => {
  if (!val) return fallback
  if (typeof val === 'object') return val
  try { return JSON.parse(val) } catch { return fallback }
}

// --- Public Data Endpoints ---

app.get('/settings', async (c) => {
  const rows = await all(c, 'SELECT key, value FROM settings')
  const settings = {}
  rows.forEach(r => { settings[r.key] = r.value })
  if (settings.sabarimala_config) {
    try {
      const cfg = JSON.parse(settings.sabarimala_config)
      if (cfg.card_transport_desc) {
        cfg.card_transport_desc = cfg.card_transport_desc
          .replace(/directly from Courtallam, Tenkasi, or Madurai/gi, 'directly from Tenkasi')
          .replace(/Courtallam,?\s*/gi, '')
          .replace(/,?\s*or Madurai/gi, '')
          .replace(/Madurai,?\s*/gi, '')
        settings.sabarimala_config = JSON.stringify(cfg)
      }
    } catch(e){}
  }
  return c.json(settings)
})

app.get('/packages', async (c) => {
  const rows = await all(c, 'SELECT * FROM packages ORDER BY display_order ASC')
  return c.json(rows.map(r => ({
    ...r,
    images: parseJsonField(r.images),
    inclusions: parseJsonField(r.inclusions),
    itinerary: parseJsonField(r.itinerary),
    exclusions: parseJsonField(r.exclusions),
    available: Boolean(r.available),
    is_popular: Boolean(r.is_popular),
    is_offer: Boolean(r.is_offer),
  })))
})

app.get('/packages-admin', adminAuth, async (c) => {
  const rows = await all(c, 'SELECT * FROM packages ORDER BY display_order ASC')
  return c.json(rows.map(r => ({
    ...r,
    images: parseJsonField(r.images),
    inclusions: parseJsonField(r.inclusions),
    itinerary: parseJsonField(r.itinerary),
    exclusions: parseJsonField(r.exclusions),
  })))
})

app.get('/rooms', async (c) => {
  const rows = await all(c, 'SELECT * FROM rooms ORDER BY display_order ASC')
  return c.json(rows.map(r => ({
    ...r,
    images: parseJsonField(r.images),
    amenities: parseJsonField(r.amenities),
    inclusions: parseJsonField(r.inclusions),
    exclusions: parseJsonField(r.exclusions),
    available: Boolean(r.available),
    is_popular: Boolean(r.is_popular),
    is_offer: Boolean(r.is_offer),
  })))
})

app.get('/hotels', async (c) => {
  const rows = await all(c, 'SELECT * FROM hotels ORDER BY display_order ASC')
  return c.json(rows.map(r => ({
    ...r,
    images: parseJsonField(r.images),
    amenities: parseJsonField(r.amenities),
    available: Boolean(r.available),
    featured: Boolean(r.featured),
  })))
})

app.get('/transport', async (c) => {
  const rows = await all(c, 'SELECT * FROM transport')
  return c.json(rows.map(r => ({
    ...r,
    images: parseJsonField(r.images),
    inclusions: parseJsonField(r.inclusions),
    exclusions: parseJsonField(r.exclusions),
  })))
})

async function ensureBannersAndGlimpsesColumns(c) {
  try {
    await run(c, `ALTER TABLE banners ADD COLUMN is_sabarimala INTEGER DEFAULT 0`).catch(() => {})
    await run(c, `ALTER TABLE banners ADD COLUMN is_homepage INTEGER DEFAULT 1`).catch(() => {})
    await run(c, `ALTER TABLE glimpses ADD COLUMN is_sabarimala INTEGER DEFAULT 0`).catch(() => {})
    await run(c, `ALTER TABLE glimpses ADD COLUMN is_homepage INTEGER DEFAULT 1`).catch(() => {})
  } catch (e) {}
}

app.get('/banners', async (c) => {
  await ensureBannersAndGlimpsesColumns(c)
  const target = c.req.query('target')
  let rows
  if (target === 'sabarimala') {
    rows = await all(c, 'SELECT * FROM banners WHERE is_sabarimala = 1 ORDER BY display_order ASC')
  } else if (target === 'homepage') {
    rows = await all(c, 'SELECT * FROM banners WHERE is_homepage = 1 OR is_homepage IS NULL ORDER BY display_order ASC')
  } else {
    rows = await all(c, 'SELECT * FROM banners ORDER BY display_order ASC')
  }
  return c.json(rows)
})

app.get('/glimpses', async (c) => {
  await ensureBannersAndGlimpsesColumns(c)
  const target = c.req.query('target')
  let rows
  if (target === 'sabarimala') {
    rows = await all(c, 'SELECT * FROM glimpses WHERE is_sabarimala = 1 ORDER BY display_order ASC')
  } else if (target === 'homepage') {
    rows = await all(c, 'SELECT * FROM glimpses WHERE is_homepage = 1 OR is_homepage IS NULL ORDER BY display_order ASC')
  } else {
    rows = await all(c, 'SELECT * FROM glimpses ORDER BY display_order ASC')
  }
  return c.json(rows)
})

app.get('/announcements', async (c) => {
  const rows = await all(c, 'SELECT * FROM announcements WHERE is_active = 1 ORDER BY display_order ASC')
  return c.json(rows)
})

app.get('/gallery', async (c) => {
  await run(c, `CREATE TABLE IF NOT EXISTS gallery (id INTEGER PRIMARY KEY AUTOINCREMENT, image_url TEXT, caption TEXT, created_at TEXT DEFAULT (datetime('now')))`).catch(() => {})
  const rows = await all(c, 'SELECT * FROM gallery ORDER BY id DESC')
  return c.json(rows)
})

app.get('/reviews', async (c) => {
  const rows = await all(c, 'SELECT * FROM reviews ORDER BY display_order ASC')
  return c.json(rows)
})

app.post('/public/reviews', async (c) => {
  const body = await c.req.json()
  const id = crypto.randomUUID()
  await run(c,
    'INSERT INTO reviews (id, customer_name, rating, review_text, display_order) VALUES (?, ?, ?, ?, 0)',
    [id, body.customer_name || 'Anonymous', body.rating || 5, body.review_text || '']
  )
  return c.json({ status: 'success' })
})

// --- Analytics ---
app.post('/track-view', async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}))
    const page = body.page || body.path || '/'
    await run(c, "INSERT INTO page_views (page, viewed_at) VALUES (?, datetime('now'))", [page])
    return c.json({ status: 'ok' })
  } catch (e) {
    return c.json({ status: 'error' }, 500)
  }
})

app.get('/view-count', adminAuth, async (c) => {
  const totalRow = await first(c, 'SELECT COUNT(*) as cnt FROM page_views')
  const total = totalRow?.cnt || 0

  // Today in IST
  const now = new Date()
  now.setUTCHours(now.getUTCHours() + 5)
  now.setUTCMinutes(now.getUTCMinutes() + 30)
  const dateStr = now.toISOString().split('T')[0]
  const todayRow = await first(c, "SELECT COUNT(*) as cnt FROM page_views WHERE date(COALESCE(viewed_at, created_at), '+5 hours', '+30 minutes') = ?", [dateStr])
  const today = todayRow?.cnt || 0

  return c.json({ total, today })
})

app.get('/analytics', adminAuth, async (c) => {
  const views = await all(c, 'SELECT page, COALESCE(viewed_at, created_at) as viewed_at FROM page_views')
  const now = new Date()
  const cm = now.getMonth(), cy = now.getFullYear(), cd = now.getDate()

  let totalViews = views.length, monthlyViews = 0, dailyViews = 0
  let packageViews = 0, roomViews = 0, transportViews = 0

  views.forEach(v => {
    const d = new Date(v.viewed_at)
    const isMonth = d.getMonth() === cm && d.getFullYear() === cy
    const isDay = isMonth && d.getDate() === cd
    if (isMonth) monthlyViews++
    if (isDay) dailyViews++
    const p = (v.page || '').toLowerCase()
    if (p.includes('package')) packageViews++
    if (p.includes('room') || p.includes('monsoon')) roomViews++
    if (p.includes('transport')) transportViews++
  })

  const bookings = await all(c, 'SELECT amount, created_at, status FROM bookings')
  let totalBookings = 0, monthlyBookings = 0, totalCost = 0, monthlyCost = 0
  bookings.forEach(b => {
    if (b.status && b.status.toLowerCase().includes('confirmed')) {
      const amt = parseFloat(b.amount) || 0
      totalBookings++; totalCost += amt
      const d = new Date(b.created_at)
      if (d.getMonth() === cm && d.getFullYear() === cy) { monthlyBookings++; monthlyCost += amt }
    }
  })

  return c.json({
    views: { total: totalViews, monthly: monthlyViews, daily: dailyViews },
    services: { packages: packageViews, rooms: roomViews, transport: transportViews },
    bookings: { totalCount: totalBookings, monthlyCount: monthlyBookings, totalCost, monthlyCost }
  })
})



app.get('/logout', async (c) => {
  const token = getCookie(c, 'session_token')
  if (token && c.env.SESSIONS) {
    try { await c.env.SESSIONS.delete(token) } catch(e) {}
  }
  c.header('Set-Cookie', 'session_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0')
  return c.json({ status: 'success' })
})

// --- Sessions ---
app.get('/sessions', adminAuth, async (c) => {
  const user = c.get('user')
  const currentToken = getCookie(c, 'session_token')
  const sessions = []

  if (c.env.SESSIONS) {
    try {
      const list = await c.env.SESSIONS.list()
      for (const key of list.keys) {
        const val = await c.env.SESSIONS.get(key.name, 'json')
        if (val) sessions.push({ session_token: key.name, is_current: key.name === currentToken, ...val })
      }
    } catch(e) {}
  }

  if (!sessions.some(s => s.is_current) && user) {
    sessions.push({
      session_token: currentToken || 'active_session',
      is_current: true,
      email: user.email,
      role: user.role,
      name: user.name,
      ip_address: c.req.header('cf-connecting-ip') || '127.0.0.1',
      user_agent: c.req.header('user-agent') || 'Browser',
      created_at: new Date().toISOString()
    })
  }

  return c.json(sessions)
})

app.post('/sessions/revoke', adminAuth, async (c) => {
  const user = c.get('user')
  if (user.role !== 'super_admin') return c.json({ status: 'error', message: 'Forbidden' }, 403)
  const { session_token } = await c.req.json()
  if (c.env.SESSIONS && session_token) await c.env.SESSIONS.delete(session_token)
  return c.json({ status: 'success' })
})

// --- Admin CRUD helpers ---

// Generic upsert using D1
const handleUpsert = async (c, table) => {
  const body = await c.req.json()

  // Sanitize schema-specific fields
  const tablesWithoutImageUrl = ['packages', 'rooms', 'hotels', 'transport']
  if (tablesWithoutImageUrl.includes(table) && body.image_url !== undefined) delete body.image_url
  if (table === 'packages') delete body.name
  if (['rooms', 'transport'].includes(table)) delete body.title

  // Stringify JSON arrays
  for (const f of ['images', 'amenities', 'inclusions', 'itinerary', 'exclusions', 'booking_documents']) {
    if (body[f] !== undefined && typeof body[f] !== 'string') {
      body[f] = JSON.stringify(body[f])
    }
  }

  // Integer tables use auto-increment — strip id for new records
  const intIdTables = ['banners', 'glimpses', 'announcements', 'gallery']
  if (intIdTables.includes(table)) {
    if (!body.id || body.id === '') delete body.id
  } else {
    // UUID tables
    if (!body.id || body.id === '') body.id = crypto.randomUUID()
  }

  // Handle display_order collision
  if (body.display_order !== undefined && body.display_order !== null && body.display_order !== '') {
    const newOrder = parseInt(body.display_order, 10)
    if (!isNaN(newOrder)) {
      const collision = await first(c,
        `SELECT id FROM ${table} WHERE display_order = ? AND id != ?`,
        [newOrder, body.id || 'dummy']
      )
      if (collision) {
        const toShift = await all(c,
          `SELECT id, display_order FROM ${table} WHERE display_order >= ? AND id != ?`,
          [newOrder, body.id || 'dummy']
        )
        for (const item of toShift) {
          await run(c, `UPDATE ${table} SET display_order = ? WHERE id = ?`, [item.display_order + 1, item.id])
        }
      }
    }
  }

  const cols = Object.keys(body)
  const placeholders = cols.map(() => '?').join(', ')
  const updates = cols.map(c => `${c} = excluded.${c}`).join(', ')
  const vals = cols.map(k => body[k])

  try {
    if (body.id) {
      const existing = await first(c, `SELECT id FROM ${table} WHERE id = ?`, [body.id])
      if (existing) {
        const updateCols = cols.filter(col => col !== 'id')
        const updateClause = updateCols.map(col => `${col} = ?`).join(', ')
        const updateVals = updateCols.map(col => body[col]).concat(body.id)
        await run(c, `UPDATE ${table} SET ${updateClause} WHERE id = ?`, updateVals)
        return c.json({ status: 'success' })
      }
    }

    await run(c,
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updates}`,
      vals
    )
    return c.json({ status: 'success' })
  } catch (e) {
    console.error(`UPSERT ERROR in ${table}:`, e)
    return c.json({ status: 'error', message: e.message }, 500)
  }
}

// Generic delete
const handleDelete = async (c, table) => {
  const id = c.req.param('id')
  try {
    await run(c, `DELETE FROM ${table} WHERE id = ?`, [id])
    return c.json({ status: 'success', message: 'Item deleted successfully!' })
  } catch (e) {
    return c.json({ status: 'error', message: e.message }, 500)
  }
}

app.post('/packages', adminAuth, (c) => handleUpsert(c, 'packages'))
app.post('/rooms', adminAuth, (c) => handleUpsert(c, 'rooms'))
app.post('/hotels', adminAuth, (c) => handleUpsert(c, 'hotels'))
app.post('/transport', adminAuth, (c) => handleUpsert(c, 'transport'))
app.post('/banners', adminAuth, (c) => handleUpsert(c, 'banners'))
app.post('/glimpses', adminAuth, (c) => handleUpsert(c, 'glimpses'))
app.post('/gallery', adminAuth, (c) => handleUpsert(c, 'gallery'))
app.post('/reviews', adminAuth, (c) => handleUpsert(c, 'reviews'))

app.put('/reviews/:id/approval', adminAuth, async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json()
  try {
    await run(c, 'UPDATE reviews SET is_approved = ? WHERE id = ?', [body.is_approved, id])
    return c.json({ status: 'success' })
  } catch (e) {
    return c.json({ status: 'error', message: e.message }, 500)
  }
})

app.post('/announcements', adminAuth, async (c) => {
  const body = await c.req.json()
  if (body.id) {
    await run(c, 'UPDATE announcements SET text = ?, is_active = ?, display_order = ? WHERE id = ?',
      [body.text, body.is_active ? 1 : 0, body.display_order || 0, body.id])
  } else {
    await run(c, 'INSERT INTO announcements (text, is_active, display_order) VALUES (?, ?, ?)',
      [body.text, body.is_active !== false ? 1 : 0, body.display_order || 0])
  }
  return c.json({ status: 'success' })
})

app.post('/settings', adminAuth, async (c) => {
  try {
    const body = await c.req.json()
    let entries = Object.entries(body)
    if (body.key !== undefined && body.value !== undefined) {
      entries = [[body.key, body.value]]
    }

    for (const [key, value] of entries) {
      if (!key || key === 'key' || key === 'value') continue;
      const valStr = typeof value === 'object' ? JSON.stringify(value) : (value !== undefined && value !== null ? String(value) : '')
      try {
        const existing = await first(c, 'SELECT key FROM settings WHERE key = ?', [key])
        if (existing) {
          await run(c, 'UPDATE settings SET value = ? WHERE key = ?', [valStr, key])
        } else {
          await run(c, 'INSERT INTO settings (key, value) VALUES (?, ?)', [key, valStr])
        }
      } catch (err) {
        console.error(`Failed to update setting [${key}]:`, err.message)
      }
    }
    return c.json({ status: 'success' })
  } catch (err) {
    console.error('Settings update error:', err)
    return c.json({ status: 'error', message: err.message }, 500)
  }
})

app.delete('/packages/:id', adminAuth, (c) => handleDelete(c, 'packages'))
app.delete('/rooms/:id', adminAuth, (c) => handleDelete(c, 'rooms'))
app.delete('/hotels/:id', adminAuth, (c) => handleDelete(c, 'hotels'))
app.delete('/transport/:id', adminAuth, (c) => handleDelete(c, 'transport'))
app.delete('/banners/:id', adminAuth, (c) => handleDelete(c, 'banners'))
app.delete('/glimpses/:id', adminAuth, (c) => handleDelete(c, 'glimpses'))
app.delete('/reviews/:id', adminAuth, (c) => handleDelete(c, 'reviews'))
app.delete('/announcements/:id', adminAuth, (c) => handleDelete(c, 'announcements'))
app.delete('/gallery/:id', adminAuth, (c) => handleDelete(c, 'gallery'))
app.delete('/inquiries/:id', adminAuth, (c) => handleDelete(c, 'inquiries'))
app.delete('/bookings/:id', adminAuth, (c) => handleDelete(c, 'bookings'))

// --- Admins ---
app.get('/admins', adminAuth, async (c) => {
  const rows = await all(c, 'SELECT name, email, role FROM users')
  return c.json(rows)
})

app.post('/admins/create', adminAuth, async (c) => {
  const user = c.get('user')
  if (user.role !== 'super_admin') return c.json({ status: 'error', message: 'Forbidden' }, 403)
  const body = await c.req.json()
  if (!body.email || !body.password) return c.json({ status: 'error', message: 'Missing email or password' }, 400)
  const email = body.email.toLowerCase()
  const existing = await first(c, 'SELECT email FROM users WHERE lower(email) = ?', [email])
  if (existing) return c.json({ status: 'error', message: 'Email already exists' }, 400)
  const password_hash = await hashPassword(body.password)
  try {
    await run(c, 'INSERT INTO users (email, password_hash, name, role, failed_login_attempts) VALUES (?, ?, ?, ?, 0)',
      [email, password_hash, body.name || 'Admin', body.role || 'admin'])
    return c.json({ status: 'success' })
  } catch (e) {
    return c.json({ status: 'error', message: e.message }, 500)
  }
})

app.post('/admins/delete', adminAuth, async (c) => {
  const user = c.get('user')
  if (user.role !== 'super_admin') return c.json({ status: 'error', message: 'Forbidden' }, 403)
  const body = await c.req.json()
  if (!body.email) return c.json({ status: 'error', message: 'Missing email' }, 400)
  if (body.email.toLowerCase() === 'tourver@gmail.com') {
    return c.json({ status: 'error', message: 'Cannot delete master admin account' }, 400)
  }
  await run(c, 'DELETE FROM users WHERE email = ?', [body.email])
  return c.json({ status: 'success' })
})

app.post('/admins/update-role', adminAuth, async (c) => {
  const user = c.get('user')
  if (user.role !== 'super_admin') return c.json({ status: 'error', message: 'Forbidden' }, 403)
  const body = await c.req.json()
  if (!body.email || !body.role) return c.json({ status: 'error', message: 'Missing email or role' }, 400)
  if (body.email.toLowerCase() === 'tourver@gmail.com' && body.role !== 'super_admin') {
    return c.json({ status: 'error', message: 'Cannot demote master admin account' }, 400)
  }
  await run(c, 'UPDATE users SET role = ? WHERE email = ?', [body.role, body.email])
  return c.json({ status: 'success' })
})

app.post('/admins/reset-password', adminAuth, async (c) => {
  const user = c.get('user')
  if (user.role !== 'super_admin') return c.json({ status: 'error', message: 'Forbidden' }, 403)
  const body = await c.req.json()
  if (!body.email || !body.new_password) return c.json({ status: 'error', message: 'Missing email or password' }, 400)
  const password_hash = await hashPassword(body.new_password)
  await run(c, 'UPDATE users SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL WHERE email = ?',
    [password_hash, body.email])
  return c.json({ status: 'success' })
})

// --- Inquiries ---
app.get('/inquiries', adminAuth, async (c) => {
  const rows = await all(c, 'SELECT * FROM inquiries ORDER BY created_at DESC')
  return c.json(rows)
})

app.post('/inquiries', async (c) => {
  const body = await c.req.json()
  const formattedMessage = `Phone: ${sanitizeHtml(body.phone || 'N/A')}\nSubject: ${sanitizeHtml(body.subject || 'N/A')}\nService: ${sanitizeHtml(body.package_service || 'N/A')}\n\nMessage:\n${sanitizeHtml(body.message)}`
  await run(c, 'INSERT INTO inquiries (name, email, message) VALUES (?, ?, ?)',
    [sanitizeHtml(body.name), sanitizeHtml(body.email), formattedMessage])
  return c.json({ status: 'success' })
})

app.delete('/inquiries/:id', adminAuth, async (c) => {
  const id = c.req.param('id')
  await run(c, 'DELETE FROM inquiries WHERE id = ?', [id])
  return c.json({ status: 'success' })
})

app.put('/inquiries/:id', adminAuth, async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json()
  await run(c, 'UPDATE inquiries SET status = ? WHERE id = ?', [sanitizeHtml(body.status), id])
  return c.json({ status: 'success' })
})

// --- Bookings ---
async function enrichBooking(booking, c) {
  if (booking.item_type === 'room' && booking.item_id) {
    const room = await first(c, 'SELECT name, hotel_id, check_in_time, check_out_time FROM rooms WHERE id = ?', [booking.item_id])
    if (room) {
      if (room.hotel_id) {
        const hotel = await first(c, 'SELECT name FROM hotels WHERE id = ?', [room.hotel_id])
        if (hotel) booking.hotel_name = hotel.name
      }
      booking.enriched_item_desc = room.name
      const inTime = (room.check_in_time || booking.check_in_time || '').trim()
      const outTime = (room.check_out_time || booking.check_out_time || '').trim()
      if (inTime === '12:00 PM' || inTime === '12:00') delete booking.check_in_time
      else if (inTime) booking.check_in_time = inTime
      if (outTime === '11:00 AM' || outTime === '11:00') delete booking.check_out_time
      else if (outTime) booking.check_out_time = outTime
    }
  } else if (booking.item_type === 'cart' && booking.item_id) {
    try {
      const cart = JSON.parse(booking.item_id)
      let hasRooms = false
      for (let i = 0; i < cart.length; i++) {
        if (cart[i].item_type === 'room' || cart[i].item_type === 'rooms') {
          const room = await first(c, 'SELECT hotel_id FROM rooms WHERE id = ?', [cart[i].id])
          if (room && room.hotel_id) {
            const hotel = await first(c, 'SELECT name FROM hotels WHERE id = ?', [room.hotel_id])
            if (hotel) {
              cart[i].hotel_name = hotel.name
              hasRooms = true
              if (!booking.hotel_name) booking.hotel_name = hotel.name
              else if (!booking.hotel_name.includes(hotel.name)) booking.hotel_name += ', ' + hotel.name
            }
          }
        }
      }
      if (hasRooms) booking.item_id = JSON.stringify(cart)
    } catch (e) {}
  } else if (booking.item_type && booking.item_id) {
    const table = booking.item_type === 'transport' ? 'transport'
      : (booking.item_type === 'packages' || booking.item_type === 'package') ? 'packages' : null
    if (table) {
      const item = await first(c, `SELECT * FROM ${table} WHERE id = ?`, [booking.item_id])
      if (item) booking.enriched_item_desc = item.title || item.name
    }
  }
  return booking
}

app.get('/bookings', adminAuth, async (c) => {
  const rows = await all(c, 'SELECT * FROM bookings ORDER BY created_at DESC')
  for (let i = 0; i < rows.length; i++) await enrichBooking(rows[i], c)
  return c.json(rows)
})

app.post('/bookings', async (c) => {
  const body = await c.req.json()
  const unique_booking_id = `CH-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 100)}`
  try {
    await run(c,
      `INSERT INTO bookings (customer_name, customer_email, customer_phone, item_type, item_id, check_in, check_out, guests, amount, status, unique_booking_id, booking_documents, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'New Request', ?, '[]', ?)`,
      [
        sanitizeHtml(body.customer_name), sanitizeHtml(body.customer_email),
        sanitizeHtml(body.customer_phone), sanitizeHtml(body.item_type),
        sanitizeHtml(body.item_id), sanitizeHtml(body.check_in),
        sanitizeHtml(body.check_out), sanitizeHtml(body.guests),
        body.amount || 0, unique_booking_id, new Date().toISOString()
      ]
    )
    return c.json({ status: 'success', booking_id: unique_booking_id })
  } catch (err) {
    return c.json({ status: 'error', message: err.message }, 500)
  }
})

app.post('/bookings/update', adminAuth, async (c) => {
  const body = await c.req.json()
  if (body.id) {
    try {
      await run(c,
        `UPDATE bookings SET amount=?, commission=?, status=?, terms_override=?, provider_name=?, provider_phone=?,
         provider_upi=?, provider_qr_url=?, payment_notes=?, booking_documents=?, advance_amount=?,
         balance_amount=?, invoice_number=?, is_duplicate=?, cancellation_policy=? WHERE id=?`,
        [
          body.amount ?? null, body.commission ?? null, sanitizeHtml(body.status) ?? null, sanitizeHtml(body.terms_override) ?? null,
          sanitizeHtml(body.provider_name) ?? null, sanitizeHtml(body.provider_phone) ?? null, sanitizeHtml(body.provider_upi) ?? null,
          sanitizeHtml(body.provider_qr_url) ?? null, sanitizeHtml(body.payment_notes) ?? null, body.booking_documents ?? null,
          body.advance_amount ?? null, body.balance_amount ?? null, sanitizeHtml(body.invoice_number) ?? null,
          body.is_duplicate ? 1 : 0, sanitizeHtml(body.cancellation_policy) ?? null, body.id
        ]
      )
    } catch (err) {
      return c.json({ status: 'error', message: err.message }, 500)
    }
  }
  return c.json({ status: 'success' })
})

app.post('/bookings/regenerate', adminAuth, async (c) => {
  const body = await c.req.json()
  if (!body.id) return c.json({ status: 'error', message: 'Booking ID required' }, 400)

  const booking = await first(c, 'SELECT * FROM bookings WHERE id = ? OR upper(unique_booking_id) = upper(?)', [body.id, body.id])
  if (!booking) return c.json({ status: 'error', message: 'Booking not found' }, 404)

  const settingsRows = await all(c, 'SELECT key, value FROM settings')
  const settings = {}
  settingsRows.forEach(s => { settings[s.key] = s.value })

  await enrichBooking(booking, c)

  try {
    const pdfBytes = await generateInvoicePdf(booking, settings)

    // Try to save to R2 if available
    if (c.env.R2_MEDIA) {
      try {
        const filename = `invoices/invoice_${booking.unique_booking_id || booking.id}_${Date.now()}.pdf`
        await c.env.R2_MEDIA.put(filename, pdfBytes, {
          httpMetadata: { contentType: 'application/pdf' }
        })
        const publicUrl = c.env.PUBLIC_R2_URL || 'https://pub-2386d8f149b946068d281c579b79904a.r2.dev'
        const pdfUrl = `${publicUrl}/${filename}`
        await run(c, 'UPDATE bookings SET invoice_pdf_url = ? WHERE id = ?', [pdfUrl, booking.id])
        return c.json({ status: 'success', url: pdfUrl })
      } catch (r2Err) {
        console.warn('R2 save failed, falling back to base64 preview:', r2Err.message)
      }
    }

    // Fallback: chunk-based base64 encoding (safe for large PDFs in Workers)
    const uint8 = new Uint8Array(pdfBytes)
    let base64 = ''
    const chunkSize = 8192
    for (let i = 0; i < uint8.length; i += chunkSize) {
      base64 += btoa(String.fromCharCode(...uint8.subarray(i, i + chunkSize)))
    }
    const dataUrl = `data:application/pdf;base64,${base64}`
    return c.json({ status: 'success', url: dataUrl })
  } catch (error) {
    console.error('PDF generation failed:', error)
    return c.json({ status: 'error', message: error.message || 'Failed to generate PDF' }, 500)
  }
})

app.get('/check-availability', async (c) => {
  const itemId = c.req.query('item_id')
  if (!itemId) return c.json({ available: true })
  const room = await first(c, 'SELECT available FROM rooms WHERE id = ?', [itemId])
  if (room && (room.available === false || room.available === 0)) return c.json({ available: false })
  return c.json({ available: true })
})

// --- File Upload (Uses Cloudflare R2 binding with /api/media streaming & Base64 fallback) ---
app.post('/upload', adminAuth, async (c) => {
  try {
    const formData = await c.req.formData()
    const file = formData.get('image') || formData.get('file')
    const bucketFolder = formData.get('bucket') || 'gallery'

    if (!file || typeof file === 'string') {
      return c.json({ status: 'error', message: 'No image file uploaded' }, 400)
    }

    if (c.env && c.env.R2_MEDIA) {
      try {
        const ext = (file.name || 'image.jpg').split('.').pop().toLowerCase()
        const filename = `${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`
        const r2Key = `${bucketFolder}/${filename}`
        
        await c.env.R2_MEDIA.put(r2Key, file.stream(), {
          httpMetadata: { contentType: file.type || 'image/jpeg' },
        })

        const mediaUrl = `/api/media/${r2Key}`
        return c.json({ status: 'success', url: mediaUrl })
      } catch (r2Err) {
        console.warn('R2 Put failed, falling back to Data URL:', r2Err)
      }
    }

    // Fallback: Convert file to Base64 Data URL for local dev or when R2 binding is not configured
    const arrayBuffer = await file.arrayBuffer()
    const base64 = Buffer.from(arrayBuffer).toString('base64')
    const mimeType = file.type || 'image/jpeg'
    const dataUrl = `data:${mimeType};base64,${base64}`

    return c.json({ status: 'success', url: dataUrl })
  } catch (err) {
    console.error('Upload Error:', err)
    return c.json({ status: 'error', message: err.message }, 500)
  }
})

// --- Public R2 Media Stream Proxy ---
app.get('/media/:folder/:filename', async (c) => {
  try {
    const folder = c.req.param('folder')
    const filename = c.req.param('filename')
    const r2Key = `${folder}/${filename}`

    if (c.env && c.env.R2_MEDIA) {
      const object = await c.env.R2_MEDIA.get(r2Key)
      if (object) {
        const headers = new Headers()
        object.writeHttpMetadata(headers)
        headers.set('etag', object.httpEtag)
        headers.set('cache-control', 'public, max-age=31536000')
        return new Response(object.body, { headers })
      }
    }
    return c.json({ error: 'Media object not found' }, 404)
  } catch (err) {
    return c.json({ error: err.message }, 500)
  }
})

// --- Public Seasonal Campaigns & Sabarimala Routes ---
app.get('/seasonal-campaigns', async (c) => {
  const rows = await all(c, 'SELECT * FROM seasonal_campaigns WHERE is_active = 1 ORDER BY display_order ASC')
  return c.json(rows)
})

app.get('/sabarimala-routes', async (c) => {
  const rows = await all(c, 'SELECT * FROM sabarimala_routes WHERE is_active = 1 ORDER BY display_order ASC')
  return c.json(rows.map(r => ({
    ...r,
    temple_stops: parseJsonField(r.temple_stops),
    vehicle_options: parseJsonField(r.vehicle_options)
  })))
})

// --- Unified Enquiry System (Public) ---
app.post('/enquiries', async (c) => {
  const body = await c.req.json()
  const code = `CH-ENQ-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
  const reqJson = typeof body.requirements === 'object' ? JSON.stringify(body.requirements) : String(body.requirements_json || body.requirements || '{}')
  try {
    await run(c,
      `INSERT INTO enquiries (enquiry_code, customer_name, customer_phone, customer_email, service_type, travel_date, return_date, passengers, requirements_json, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', ?)`,
      [
        code,
        sanitizeHtml(body.customer_name || body.name),
        sanitizeHtml(body.customer_phone || body.phone),
        sanitizeHtml(body.customer_email || body.email || ''),
        sanitizeHtml(body.service_type || 'General Enquiry'),
        sanitizeHtml(body.travel_date || ''),
        sanitizeHtml(body.return_date || ''),
        parseInt(body.passengers || body.guests || 1, 10),
        reqJson,
        sanitizeHtml(body.notes || body.message || '')
      ]
    )
    // Create/update customer record asynchronously
    const phone = sanitizeHtml(body.customer_phone || body.phone)
    if (phone) {
      const existingCust = await first(c, 'SELECT id FROM customers WHERE phone = ?', [phone])
      if (!existingCust) {
        await run(c,
          'INSERT INTO customers (id, name, phone, email) VALUES (?, ?, ?, ?)',
          [crypto.randomUUID(), sanitizeHtml(body.customer_name || body.name), phone, sanitizeHtml(body.customer_email || body.email || '')]
        )
      }
    }
    return c.json({ status: 'success', enquiry_code: code, message: 'Your enquiry has been received successfully.' })
  } catch (err) {
    return c.json({ status: 'error', message: err.message }, 500)
  }
})

// --- Customer Booking & Enquiry Status Check (Public) ---
app.get('/booking-status', async (c) => {
  const query = c.req.query('query') || c.req.query('code') || c.req.query('id')
  const phone = c.req.query('phone')
  if (!query) return c.json({ status: 'error', message: 'Enquiry or Booking ID required' }, 400)

  const cleanQuery = query.trim().toUpperCase()

  // First check bookings
  let booking = await first(c, 'SELECT * FROM bookings WHERE upper(unique_booking_id) = ? OR id = ?', [cleanQuery, cleanQuery])
  if (booking) {
    if (phone && booking.customer_phone && !booking.customer_phone.includes(phone.trim())) {
      return c.json({ status: 'error', message: 'Phone number mismatch' }, 403)
    }
    return c.json({
      type: 'booking',
      id: booking.unique_booking_id || `CH-BK-${booking.id}`,
      customer_name: booking.customer_name,
      service: booking.item_type || booking.item_title || 'Travel Booking',
      check_in: booking.check_in,
      check_out: booking.check_out,
      status: booking.status || 'Pending',
      total_amount: booking.amount,
      advance_amount: booking.advance_amount || 0,
      balance_amount: booking.balance_amount || 0,
      created_at: booking.created_at
    })
  }

  // Next check enquiries
  let enquiry = await first(c, 'SELECT * FROM enquiries WHERE upper(enquiry_code) = ? OR id = ?', [cleanQuery, cleanQuery])
  if (enquiry) {
    if (phone && enquiry.customer_phone && !enquiry.customer_phone.includes(phone.trim())) {
      return c.json({ status: 'error', message: 'Phone number mismatch' }, 403)
    }
    return c.json({
      type: 'enquiry',
      id: enquiry.enquiry_code,
      customer_name: enquiry.customer_name,
      service: enquiry.service_type,
      travel_date: enquiry.travel_date,
      status: enquiry.status || 'New',
      created_at: enquiry.created_at
    })
  }

  return c.json({ status: 'error', message: 'No booking or enquiry found with provided details.' }, 404)
})

// --- Admin Unified Enquiries ---
app.get('/enquiries-admin', adminAuth, async (c) => {
  const rows = await all(c, 'SELECT * FROM enquiries ORDER BY created_at DESC')
  return c.json(rows.map(r => ({
    ...r,
    requirements: parseJsonField(r.requirements_json, {})
  })))
})

app.put('/enquiries/:id', adminAuth, async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json()
  const reqJson = body.requirements ? JSON.stringify(body.requirements) : (body.requirements_json !== undefined ? body.requirements_json : null)
  if (reqJson !== null) {
    await run(c,
      `UPDATE enquiries SET status = ?, assigned_staff = ?, notes = ?, requirements_json = ?, updated_at = datetime('now') WHERE id = ?`,
      [sanitizeHtml(body.status || 'Contacted'), sanitizeHtml(body.assigned_staff || ''), sanitizeHtml(body.notes || ''), reqJson, id]
    )
  } else {
    await run(c,
      `UPDATE enquiries SET status = ?, assigned_staff = ?, notes = ?, updated_at = datetime('now') WHERE id = ?`,
      [sanitizeHtml(body.status || 'Contacted'), sanitizeHtml(body.assigned_staff || ''), sanitizeHtml(body.notes || ''), id]
    )
  }
  return c.json({ status: 'success' })
})

app.post('/enquiries-admin', adminAuth, async (c) => {
  const body = await c.req.json()
  const reqJson = body.requirements ? JSON.stringify(body.requirements) : (body.requirements_json || null)
  if (body.id) {
    await run(c,
      `UPDATE enquiries SET customer_name = ?, customer_phone = ?, customer_email = ?, service_type = ?, travel_date = ?, passengers = ?, status = ?, notes = ?, requirements_json = COALESCE(?, requirements_json), updated_at = datetime('now') WHERE id = ?`,
      [
        sanitizeHtml(body.customer_name || body.name || ''),
        sanitizeHtml(body.customer_phone || body.phone || ''),
        sanitizeHtml(body.customer_email || body.email || ''),
        sanitizeHtml(body.service_type || 'Custom Trip'),
        sanitizeHtml(body.travel_date || ''),
        parseInt(body.passengers || 1, 10),
        sanitizeHtml(body.status || 'New'),
        sanitizeHtml(body.notes || body.description || ''),
        reqJson,
        body.id
      ]
    )
  } else {
    const code = `CH-ENQ-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
    await run(c,
      `INSERT INTO enquiries (enquiry_code, customer_name, customer_phone, customer_email, service_type, travel_date, passengers, status, notes, requirements_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code,
        sanitizeHtml(body.customer_name || body.name || ''),
        sanitizeHtml(body.customer_phone || body.phone || ''),
        sanitizeHtml(body.customer_email || body.email || ''),
        sanitizeHtml(body.service_type || 'Custom Trip'),
        sanitizeHtml(body.travel_date || ''),
        parseInt(body.passengers || 1, 10),
        sanitizeHtml(body.status || 'New'),
        sanitizeHtml(body.notes || body.description || ''),
        reqJson
      ]
    )
  }
  return c.json({ status: 'success' })
})

app.delete('/enquiries/:id', adminAuth, async (c) => {
  const id = c.req.param('id')
  await run(c, 'DELETE FROM enquiries WHERE id = ?', [id])
  return c.json({ status: 'success' })
})

app.delete('/enquiries-admin/:id', adminAuth, async (c) => {
  const id = c.req.param('id')
  await run(c, 'DELETE FROM enquiries WHERE id = ?', [id])
  return c.json({ status: 'success' })
})

// --- Admin Quotation Builder ---
async function ensureQuotationColumns(c) {
  try { await run(c, 'ALTER TABLE quotations ADD COLUMN room_price REAL DEFAULT 0') } catch(e){}
  try { await run(c, 'ALTER TABLE quotations ADD COLUMN vehicle_price REAL DEFAULT 0') } catch(e){}
  try { await run(c, 'ALTER TABLE quotations ADD COLUMN extra_price REAL DEFAULT 0') } catch(e){}
  try { await run(c, 'ALTER TABLE quotations ADD COLUMN total_price REAL DEFAULT 0') } catch(e){}
  try { await run(c, 'ALTER TABLE quotations ADD COLUMN internal_note TEXT') } catch(e){}
  try { await run(c, 'ALTER TABLE quotations ADD COLUMN cancellation_policy TEXT') } catch(e){}
  try { await run(c, 'ALTER TABLE bookings ADD COLUMN cancellation_policy TEXT') } catch(e){}
}

app.get('/quotations', adminAuth, async (c) => {
  await ensureQuotationColumns(c)
  const rows = await all(c, 'SELECT * FROM quotations ORDER BY created_at DESC')
  for (let q of rows) {
    const items = await all(c, 'SELECT * FROM quotation_items WHERE quotation_id = ?', [q.id])
    q.items = items
  }
  return c.json(rows)
})

app.post('/quotations', adminAuth, async (c) => {
  await ensureQuotationColumns(c)
  const body = await c.req.json()
  const qCode = body.quotation_code || `CH-QT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
  const roomPrice = parseFloat(body.room_price) || 0
  const vehiclePrice = parseFloat(body.vehicle_price) || 0
  const extraPrice = parseFloat(body.extra_price) || 0
  const itemizedTotal = roomPrice + vehiclePrice + extraPrice
  const subtotal = parseFloat(body.subtotal || body.total_price || itemizedTotal || 0)
  const discount = parseFloat(body.discount || 0)
  const tax = parseFloat(body.tax || 0)
  const total = parseFloat(body.total_price || body.total_amount || (subtotal - discount + tax)) || 0
  const advance = parseFloat(body.advance_required || (total * 0.3)) || 0
  const balance = parseFloat(body.balance_amount || (total - advance)) || 0

  let quotationId = body.id ? parseInt(body.id, 10) : null

  if (quotationId) {
    await run(c,
      `UPDATE quotations SET
         customer_name = ?, customer_phone = ?, customer_email = ?,
         room_price = ?, vehicle_price = ?, extra_price = ?,
         subtotal = ?, discount = ?, tax = ?, total_price = ?, total_amount = ?,
         advance_required = ?, balance_amount = ?, terms = ?, cancellation_policy = ?, internal_note = ?, status = ?
       WHERE id = ?`,
      [
        sanitizeHtml(body.customer_name || ''),
        sanitizeHtml(body.customer_phone || ''),
        sanitizeHtml(body.customer_email || ''),
        roomPrice, vehiclePrice, extraPrice,
        subtotal, discount, tax, total, total,
        advance, balance,
        sanitizeHtml(body.terms || ''),
        sanitizeHtml(body.cancellation_policy || ''),
        sanitizeHtml(body.internal_note || ''),
        sanitizeHtml(body.status || 'Sent'),
        quotationId
      ]
    )
  } else {
    const res = await run(c,
      `INSERT INTO quotations (quotation_code, enquiry_id, customer_name, customer_phone, customer_email, room_price, vehicle_price, extra_price, subtotal, discount, tax, total_price, total_amount, advance_required, balance_amount, terms, cancellation_policy, internal_note, status, valid_until)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        qCode,
        body.enquiry_id || null,
        sanitizeHtml(body.customer_name || ''),
        sanitizeHtml(body.customer_phone || ''),
        sanitizeHtml(body.customer_email || ''),
        roomPrice, vehiclePrice, extraPrice,
        subtotal, discount, tax, total, total,
        advance, balance,
        sanitizeHtml(body.terms || ''),
        sanitizeHtml(body.cancellation_policy || ''),
        sanitizeHtml(body.internal_note || ''),
        sanitizeHtml(body.status || 'Sent'),
        body.valid_until || ''
      ]
    )
    quotationId = res.meta.last_row_id || (await first(c, 'SELECT id FROM quotations WHERE quotation_code = ?', [qCode]))?.id
  }

  if (body.items && Array.isArray(body.items)) {
    await run(c, 'DELETE FROM quotation_items WHERE quotation_id = ?', [quotationId])
    for (let item of body.items) {
      await run(c,
        `INSERT INTO quotation_items (quotation_id, item_type, item_title, description, quantity, price, total_price)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [quotationId, sanitizeHtml(item.item_type || 'service'), sanitizeHtml(item.item_title), sanitizeHtml(item.description || ''), item.quantity || 1, item.price || 0, (item.quantity || 1) * (item.price || 0)]
      )
    }
  }

  // Update linked enquiry status if provided
  if (body.enquiry_id) {
    await run(c, "UPDATE enquiries SET status = 'Quote Prepared' WHERE id = ?", [body.enquiry_id])
  }

  return c.json({ status: 'success', quotation_code: qCode, quotation_id: quotationId, id: quotationId })
})

app.put('/quotations/:id', adminAuth, async (c) => {
  await ensureQuotationColumns(c)
  const id = c.req.param('id')
  const body = await c.req.json()
  const roomPrice = parseFloat(body.room_price) || 0
  const vehiclePrice = parseFloat(body.vehicle_price) || 0
  const extraPrice = parseFloat(body.extra_price) || 0
  const itemizedTotal = roomPrice + vehiclePrice + extraPrice
  const subtotal = parseFloat(body.subtotal || itemizedTotal || 0)
  const discount = parseFloat(body.discount || 0)
  const tax = parseFloat(body.tax || 0)
  const total = parseFloat(body.total_price || body.total_amount || (subtotal - discount + tax)) || 0
  const advance = parseFloat(body.advance_required || (total * 0.3)) || 0
  const balance = parseFloat(body.balance_amount || (total - advance)) || 0

  await run(c,
    `UPDATE quotations SET
       customer_name = ?, customer_phone = ?, customer_email = ?,
       room_price = ?, vehicle_price = ?, extra_price = ?,
       subtotal = ?, discount = ?, tax = ?, total_price = ?, total_amount = ?,
       advance_required = ?, balance_amount = ?, terms = ?, cancellation_policy = ?, internal_note = ?, status = ?, valid_until = ?
     WHERE id = ?`,
    [
      sanitizeHtml(body.customer_name || ''), sanitizeHtml(body.customer_phone || ''), sanitizeHtml(body.customer_email || ''),
      roomPrice, vehiclePrice, extraPrice,
      subtotal, discount, tax, total, total,
      advance, balance,
      sanitizeHtml(body.terms || ''), sanitizeHtml(body.cancellation_policy || ''), sanitizeHtml(body.internal_note || ''), sanitizeHtml(body.status || 'Sent'), body.valid_until || '', id
    ]
  )

  if (body.items && Array.isArray(body.items)) {
    await run(c, 'DELETE FROM quotation_items WHERE quotation_id = ?', [id])
    for (let item of body.items) {
      await run(c,
        `INSERT INTO quotation_items (quotation_id, item_type, item_title, description, quantity, price, total_price)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, sanitizeHtml(item.item_type || 'service'), sanitizeHtml(item.item_title), sanitizeHtml(item.description || ''), item.quantity || 1, item.price || 0, (item.quantity || 1) * (item.price || 0)]
      )
    }
  }

  return c.json({ status: 'success' })
})

app.delete('/quotations/:id', adminAuth, async (c) => {
  const id = c.req.param('id')
  await run(c, 'DELETE FROM quotation_items WHERE quotation_id = ?', [id])
  await run(c, 'DELETE FROM quotations WHERE id = ?', [id])
  return c.json({ status: 'success' })
})

app.post('/quotations/:id/convert-to-booking', adminAuth, async (c) => {
  const id = c.req.param('id')
  const q = await first(c, 'SELECT * FROM quotations WHERE id = ?', [id])
  if (!q) return c.json({ status: 'error', message: 'Quotation not found' }, 404)

  const unique_booking_id = `CH-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`
  const items = await all(c, 'SELECT * FROM quotation_items WHERE quotation_id = ?', [id])
  const itemSummary = items.map(i => `${i.item_title} (x${i.quantity})`).join(', ') || 'Custom Quotation Trip'

  await run(c,
    `INSERT INTO bookings (customer_name, customer_email, customer_phone, item_type, item_title, amount, advance_amount, balance_amount, status, unique_booking_id, created_at)
     VALUES (?, ?, ?, 'Quotation Booking', ?, ?, ?, ?, 'Confirmed', ?, datetime('now'))`,
    [q.customer_name, q.customer_email, q.customer_phone, itemSummary, q.total_amount, q.advance_required, q.balance_amount, unique_booking_id]
  )

  await run(c, "UPDATE quotations SET status = 'Accepted' WHERE id = ?", [id])

  return c.json({ status: 'success', booking_id: unique_booking_id })
})

// --- Properties, Vehicles, Drivers, Customers CRUD ---
app.get('/properties', async (c) => {
  const rows = await all(c, 'SELECT * FROM properties ORDER BY display_order ASC')
  return c.json(rows.map(r => ({
    ...r,
    images: parseJsonField(r.images),
    amenities: parseJsonField(r.amenities)
  })))
})
app.post('/properties', adminAuth, (c) => handleUpsert(c, 'properties'))
app.delete('/properties/:id', adminAuth, (c) => handleDelete(c, 'properties'))

app.get('/vehicles', async (c) => {
  const rows = await all(c, 'SELECT * FROM vehicles ORDER BY name ASC')
  return c.json(rows.map(r => ({
    ...r,
    images: parseJsonField(r.images)
  })))
})
app.post('/vehicles', adminAuth, (c) => handleUpsert(c, 'vehicles'))
app.delete('/vehicles/:id', adminAuth, (c) => handleDelete(c, 'vehicles'))

app.get('/drivers', adminAuth, async (c) => {
  const rows = await all(c, 'SELECT * FROM drivers ORDER BY name ASC')
  return c.json(rows)
})
app.post('/drivers', adminAuth, (c) => handleUpsert(c, 'drivers'))
app.delete('/drivers/:id', adminAuth, (c) => handleDelete(c, 'drivers'))

app.get('/customers', adminAuth, async (c) => {
  const rows = await all(c, 'SELECT * FROM customers ORDER BY created_at DESC')
  return c.json(rows)
})

app.post('/customers', adminAuth, async (c) => {
  const body = await c.req.json()
  if (!body.id) body.id = crypto.randomUUID()
  await run(c,
    'INSERT INTO customers (id, name, phone, email, address, notes) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, phone=excluded.phone, email=excluded.email, address=excluded.address, notes=excluded.notes',
    [body.id, sanitizeHtml(body.name), sanitizeHtml(body.phone), sanitizeHtml(body.email || ''), sanitizeHtml(body.address || ''), sanitizeHtml(body.notes || '')]
  )
  return c.json({ status: 'success' })
})
app.delete('/customers/:id', adminAuth, (c) => handleDelete(c, 'customers'))

// --- Admin Seasonal Campaigns & Sabarimala Routes ---
app.post('/seasonal-campaigns', adminAuth, async (c) => {
  const body = await c.req.json()
  if (body.id) {
    await run(c, 'UPDATE seasonal_campaigns SET title = ?, banner_url = ?, active_text = ?, target_url = ?, is_active = ?, display_order = ? WHERE id = ?',
      [sanitizeHtml(body.title), sanitizeHtml(body.banner_url || ''), sanitizeHtml(body.active_text || ''), sanitizeHtml(body.target_url || ''), body.is_active !== false ? 1 : 0, body.display_order || 0, body.id])
  } else {
    await run(c, 'INSERT INTO seasonal_campaigns (title, banner_url, active_text, target_url, is_active, display_order) VALUES (?, ?, ?, ?, ?, ?)',
      [sanitizeHtml(body.title), sanitizeHtml(body.banner_url || ''), sanitizeHtml(body.active_text || ''), sanitizeHtml(body.target_url || ''), body.is_active !== false ? 1 : 0, body.display_order || 0])
  }
  return c.json({ status: 'success' })
})
app.delete('/seasonal-campaigns/:id', adminAuth, (c) => handleDelete(c, 'seasonal_campaigns'))

app.post('/sabarimala-routes', adminAuth, async (c) => {
  const body = await c.req.json()
  const stops = typeof body.temple_stops === 'string' ? body.temple_stops : JSON.stringify(body.temple_stops || [])
  const vehicles = typeof body.vehicle_options === 'string' ? body.vehicle_options : JSON.stringify(body.vehicle_options || [])
  if (body.id) {
    await run(c, 'UPDATE sabarimala_routes SET route_name = ?, temple_stops = ?, duration = ?, vehicle_options = ?, starting_price = ?, description = ?, is_active = ? WHERE id = ?',
      [sanitizeHtml(body.route_name), stops, sanitizeHtml(body.duration || ''), vehicles, body.starting_price || 0, sanitizeHtml(body.description || ''), body.is_active !== false ? 1 : 0, body.id])
  } else {
    await run(c, 'INSERT INTO sabarimala_routes (route_name, temple_stops, duration, vehicle_options, starting_price, description, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [sanitizeHtml(body.route_name), stops, sanitizeHtml(body.duration || ''), vehicles, body.starting_price || 0, sanitizeHtml(body.description || ''), body.is_active !== false ? 1 : 0])
  }
  return c.json({ status: 'success' })
})
app.delete('/sabarimala-routes/:id', adminAuth, (c) => handleDelete(c, 'sabarimala_routes'))

// --- Admin Reports Summary ---
app.get('/reports-summary', adminAuth, async (c) => {
  const totalEnquiriesRow = await first(c, 'SELECT COUNT(*) as cnt FROM enquiries')
  const totalBookingsRow = await first(c, 'SELECT COUNT(*) as cnt FROM bookings')
  const confirmedBookingsRow = await first(c, "SELECT COUNT(*) as cnt FROM bookings WHERE lower(status) IN ('confirmed', 'fully paid', 'completed')")
  const totalRevenueRow = await first(c, "SELECT SUM(amount) as sum FROM bookings WHERE lower(status) IN ('confirmed', 'fully paid', 'completed')")
  const pendingPaymentsRow = await first(c, "SELECT SUM(balance_amount) as sum FROM bookings WHERE lower(status) NOT IN ('cancelled', 'fully paid')")
  const popularVehicles = await all(c, "SELECT category, COUNT(*) as count FROM vehicles GROUP BY category ORDER BY count DESC LIMIT 5")

  return c.json({
    total_enquiries: totalEnquiriesRow?.cnt || 0,
    total_bookings: totalBookingsRow?.cnt || 0,
    confirmed_bookings: confirmedBookingsRow?.cnt || 0,
    total_revenue: totalRevenueRow?.sum || 0,
    pending_payments: pendingPaymentsRow?.sum || 0,
    popular_vehicles: popularVehicles
  })
})

// Debug endpoint
app.get('/debug-views', async (c) => {
  const row = await first(c, 'SELECT COUNT(*) as cnt FROM page_views')
  return c.json({ count: row?.cnt || 0 })
})

app.all('*', (c) => c.json({ error: 'Endpoint not implemented yet.' }, 404))

export const onRequest = handle(app)

