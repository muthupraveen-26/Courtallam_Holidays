// Apply daily prices from prices.js if available
if (typeof dailyPrices !== 'undefined' && typeof appData !== 'undefined') {
  ['packages', 'rooms', 'transport'].forEach(category => {
    if (appData[category]) {
      appData[category].forEach(item => {
        if (dailyPrices[item.id] !== undefined) {
          item.price = dailyPrices[item.id];
        }
      });
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  syncContactInfo();
  initNavbar();
  initScrollAnimations();
  initAccordion();
  initTabs();
  
  // Inject WhatsApp Float Button
  injectWhatsApp();

  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }
  
  initSecretAdminTriggers();
});

async function syncContactInfo() {
  try {
    const res = await fetch('/api/settings');
    if (!res.ok) return;
    const settings = await res.json();
    
    const phone = settings.contact_phone || '+91 73392 84010';
    const email = settings.contact_email || 'bookings@courtallamseasons.com';
    const whatsapp = settings.whatsapp_number || '917339284010';
    
    // Update appData.phone for dynamic links
    if (typeof appData !== 'undefined') {
      appData.phone = whatsapp;
    }
    
    // Update elements with class contact-phone-text
    document.querySelectorAll('.contact-phone-text').forEach(el => {
      const icon = el.querySelector('i, [data-lucide]');
      if (icon) {
        el.innerHTML = '';
        el.appendChild(icon);
        el.appendChild(document.createTextNode(' ' + phone));
      } else {
        el.textContent = phone;
      }
    });
    
    // Update elements with class contact-email-text
    document.querySelectorAll('.contact-email-text').forEach(el => {
      const icon = el.querySelector('i, [data-lucide]');
      if (icon) {
        el.innerHTML = '';
        el.appendChild(icon);
        el.appendChild(document.createTextNode(' ' + email));
      } else {
        el.textContent = email;
      }
    });

    // Update tel: mailto: and wa.me links
    document.querySelectorAll('a[href^="tel:"]').forEach(el => {
      el.href = `tel:${phone.replace(/\s+/g, '')}`;
    });
    document.querySelectorAll('a[href^="mailto:"]').forEach(el => {
      el.href = `mailto:${email}`;
    });
    document.querySelectorAll('a[href*="wa.me"]').forEach(el => {
      try {
        const url = new URL(el.href);
        const text = url.searchParams.get('text') || '';
        el.href = `https://wa.me/${whatsapp}${text ? '?text=' + encodeURIComponent(text) : ''}`;
      } catch (e) {
        el.href = `https://wa.me/${whatsapp}`;
      }
    });
    
    // Update the WhatsApp floating button
    const oldWaFloat = document.querySelector('.wa-float');
    if (oldWaFloat) {
      oldWaFloat.href = `https://wa.me/${whatsapp}`;
    }
  } catch (e) {
    console.error('Error syncing contact settings:', e);
  }
}

function initSecretAdminTriggers() {
  // 1. Keyboard Shortcut: Ctrl + Shift + A
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      window.location.href = '/tourver-admin-access';
    }
  });

  // 2. Logo 5 Clicks (within 5 seconds)
  const logo = document.querySelector('.nav-brand');
  if (logo) {
    let clickCount = 0;
    let clickTimer = null;
    logo.addEventListener('click', (e) => {
      e.preventDefault();
      clickCount++;
      
      if (clickCount === 1) {
        clickTimer = setTimeout(() => {
          if (clickCount < 3) {
            window.location.href = logo.getAttribute('href') || 'index.html';
          }
          clickCount = 0;
        }, 1500);
      } else if (clickCount === 3) {
        clickCount = 0;
        clearTimeout(clickTimer);
        window.location.href = '/tourver-admin-access';
      }
    });
  }
}

function initNavbar() {
  const mobileToggle = document.querySelector('.mobile-toggle');
  const navLinks = document.querySelector('.nav-links');

  if (mobileToggle && navLinks) {
    mobileToggle.addEventListener('click', () => {
      navLinks.classList.toggle('active');
    });
  }

  // Navbar Hide on Scroll
  let lastScroll = 0;
  const navbar = document.querySelector('.navbar');
  
  window.addEventListener('scroll', () => {
    const currentScroll = window.pageYOffset;
    
    if (currentScroll <= 0) {
      navbar.classList.remove('nav-hidden');
      return;
    }
    
    if (currentScroll > lastScroll && currentScroll > 80 && !navbar.classList.contains('nav-hidden')) {
      // scroll down
      navbar.classList.add('nav-hidden');
      if (navLinks) navLinks.classList.remove('active'); // Close mobile menu
    } else if (currentScroll < lastScroll && navbar.classList.contains('nav-hidden')) {
      // scroll up
      navbar.classList.remove('nav-hidden');
    }
    lastScroll = currentScroll;
  });
}

// Pricing Utility
function getCurrentPrice(item) {
    let price = item.price || item.weekday_price || item.weekend_price || 0;
    let original = item.original_price || item.weekday_original_price || item.weekend_original_price || null;
    return { price, original };
  }

function initScrollAnimations() {
  const observerOptions = {
    root: null,
    rootMargin: '0px',
    threshold: 0.1
  };

  const observer = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, observerOptions);

  document.querySelectorAll('.fade-in').forEach(element => {
    observer.observe(element);
  });
}

function initAccordion() {
  const accordions = document.querySelectorAll('.accordion-item');
  accordions.forEach(acc => {
    const header = acc.querySelector('.accordion-header');
    if (header) {
      header.addEventListener('click', () => {
        const isActive = acc.classList.contains('active');
        // Close all
        accordions.forEach(a => a.classList.remove('active'));
        // Open clicked if it wasn't active
        if (!isActive) {
          acc.classList.add('active');
        }
      });
    }
  });
}

function initTabs() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanes = document.querySelectorAll('.tab-pane');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.target;
      
      // Update buttons
      tabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      // Update panes
      tabPanes.forEach(pane => {
        if (pane.id === target || target === 'all') {
          pane.style.display = 'block';
          setTimeout(() => pane.classList.add('active'), 10);
        } else {
          pane.classList.remove('active');
          setTimeout(() => pane.style.display = 'none', 300);
        }
      });
    });
  });
}

function injectWhatsApp() {
  if (!appData.phone) return;
  const a = document.createElement('a');
  a.href = `https://wa.me/${appData.phone}`;
  a.target = '_blank';
  a.className = 'wa-float';
  a.innerHTML = '<i data-lucide="message-circle"></i>';
  document.body.appendChild(a);
  
  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }
}

function generateWhatsAppLink(message) {
  const encodedMessage = encodeURIComponent(message);
  return `https://wa.me/${appData.phone}?text=${encodedMessage}`;
}

// Global helper for card slider navigation
function changeCardImage(event, delta) {
  event.preventDefault();
  event.stopPropagation();
  const btn = event.currentTarget;
  const wrapper = btn.closest('.card-img-wrapper');
  const slides = wrapper.querySelectorAll('.card-slide');
  if (slides.length <= 1) return;
  
  let current = Array.from(slides).findIndex(s => s.classList.contains('active'));
  slides[current].classList.remove('active');
  current = (current + delta + slides.length) % slides.length;
  slides[current].classList.add('active');
}

// Utility to render cards
function createPackageCard(pkg) {
  const pricing = getCurrentPrice(pkg);
  let priceHTML = `₹${pricing.price}`;
  if (pkg.is_offer && pricing.original && pricing.original > pricing.price) {
    priceHTML = `
      <div style="display: flex; flex-direction: column; gap: 0.25rem;">
        <span style="text-decoration: line-through; color: var(--text-light); font-size: 0.9rem;">₹${pricing.original}</span>
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <span style="color: var(--primary); font-weight: 700; font-size: 1.5rem;">₹${pricing.price}</span>
        </div>
      </div>
    `;
  }

  const badgeHTML = pkg.tag ? `<span class="card-badge">${pkg.tag}</span>` : '';
  
  let images = [];
  try {
    images = pkg.images ? (typeof pkg.images === 'string' ? JSON.parse(pkg.images) : pkg.images) : [];
  } catch(e) {}
  if (!Array.isArray(images)) images = [];
  if (images.length === 0 && pkg.image) images = [pkg.image];

    let capText = '';
    if (pkg.has_min_capacity && pkg.has_max_capacity) {
      capText = `${pkg.min_persons} - ${pkg.max_persons} Persons`;
    } else if (pkg.has_min_capacity) {
      capText = `Min ${pkg.min_persons} Persons`;
    } else if (pkg.has_max_capacity) {
      capText = `Max ${pkg.max_persons} Persons`;
    }
    
    let minPersonsHTML = capText !== '' 
      ? `<div class="card-meta mb-2" style="background: #fff3cd; color: #856404; border: 1px solid #ffeeba; padding: 0.2rem 0.5rem; border-radius: 4px; font-weight: 600; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 0.2rem; margin-top: 0.5rem; width: fit-content; align-self: flex-start;"><i data-lucide="users" style="width: 14px; height: 14px;"></i> ${capText}</div>` 
      : '';

    let modeHTML = '';
    if (pkg.mode_of_transport) {
      modeHTML = `<div class="card-meta mb-2" style="background: var(--bg-soft); color: var(--primary-dark); border: 1px solid var(--border); padding: 0.2rem 0.5rem; border-radius: 4px; font-weight: 600; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 0.3rem; margin-top: 0.2rem; width: fit-content; align-self: flex-start;"><i data-lucide="car" style="width: 15px; height: 15px; color: var(--primary);"></i> Mode of Transport: ${pkg.mode_of_transport}</div>`;
    }

    let primaryImage = (images && images.length > 0 && images[0]) ? images[0] : 'images/package_weekend_1776485566455.png';
    let imgHTML = `<img src="${primaryImage}" alt="${pkg.title}" class="card-img">`;

    const isAvailable = pkg.available !== false;
    const btnHTML = isAvailable 
      ? `<div style="display:flex; gap:0.5rem; margin-top:auto; width:100%;">
          <a href="package-detail.html?id=${pkg.id}" class="btn btn-primary" style="flex:1; text-align:center;">View Details</a>
          <a href="custom-trip.html?pkg=${pkg.id}" class="btn" style="flex:1; text-align:center; border:1px solid var(--primary); color:var(--primary); background:transparent; font-weight:600; padding:8px 12px; border-radius:6px; text-decoration:none;">Customize</a>
         </div>`
      : `<span class="btn btn-primary mt-auto" style="background: #e2e8f0; color: #64748b; border: none; cursor: not-allowed; pointer-events: none;">Slots are full</span>`;

    return `
      <div class="card fade-in" style="text-decoration: none; color: inherit; display: flex; flex-direction: column; ${!isAvailable ? 'opacity: 0.8;' : ''}">
        <div class="card-img-wrapper">
          ${badgeHTML}
          ${imgHTML}
        </div>
        <div class="card-body">
          <h3 class="card-title">${pkg.title}</h3>
          <div class="card-meta">
            <i data-lucide="clock"></i> ${pkg.duration}
          </div>
          ${minPersonsHTML}
          ${modeHTML}
          <p>${pkg.description}</p>
          <div class="card-price">
            ${priceHTML} <span>/ person</span>
          </div>
          ${btnHTML}
        </div>
      </div>
    `;
  }

function createRoomCard(room) {
  // Available badge removed

  const badgeHTML = room.matchScore && room.matchScore >= 80 
    ? `<div class="card-badge" style="background: var(--primary); padding: 0.3rem 0.75rem; display: flex; align-items: center; gap: 0.25rem; font-size: 0.8rem;"><i data-lucide="sparkles" style="width: 14px;"></i> Top Match</div>` 
    : '';

  const pricing = getCurrentPrice(room);
  let priceHTML = `&#8377;${pricing.price}`;
  if (pricing.original && pricing.original > pricing.price) {
    priceHTML = `<div style="display:flex;flex-direction:column;gap:0.25rem;"><span style="text-decoration:line-through;color:var(--text-light);font-size:0.9rem;">&#8377;${pricing.original}</span><span style="color:var(--primary);font-weight:700;font-size:1.5rem;">&#8377;${pricing.price}</span></div>`;
  }

  let images = [];
  try { images = room.images ? (typeof room.images === 'string' ? JSON.parse(room.images) : room.images) : []; } catch(e) {}
  if (!Array.isArray(images)) images = [];
  if (images.length === 0 && room.image) images = [room.image];

  const cardId = 'rc-' + room.id;
  const targetUrl = `room-detail.html?id=${room.id}${window.location.search ? '&' + window.location.search.substring(1) : ''}`;
  const disabledAttr = !room.available ? 'style="opacity:0.5;pointer-events:none;"' : '';
  const btnClass = !room.available ? 'disabled' : '';

  let imgHTML;
  if (images.length > 1) {
    const imagesJson = JSON.stringify(images).replace(/"/g, '&quot;');
    const slidesHTML = images.map((src, i) =>
      `<div class="rcs-slide" style="position:absolute;top:0;left:0;width:100%;height:100%;opacity:${i===0?1:0};transition:opacity 0.5s ease;z-index:${i===0?2:1};">` +
        `<img src="${src}" alt="${room.name}" style="width:100%;height:100%;object-fit:cover;display:block;cursor:zoom-in;" onclick="event.preventDefault(); event.stopPropagation(); openImagePreview(${imagesJson}, ${i})" loading="lazy">` +
      `</div>`
    ).join('');

    const dotsHTML = images.map((_, i) =>
      `<button type="button" class="rcs-dot" data-idx="${i}" ` +
        `onclick="event.preventDefault();event.stopPropagation();roomCardGoTo('${cardId}',${i})" ` +
        `style="width:${i===0?20:8}px;height:8px;border-radius:4px;border:none;background:${i===0?'#fff':'rgba(255,255,255,0.5)'};cursor:pointer;padding:0;transition:all 0.3s;flex-shrink:0;">` +
      `</button>`
    ).join('');

    imgHTML =
      `<div class="card-img-wrapper" id="${cardId}" style="position:relative;overflow:hidden;height:220px;touch-action:pan-y;" ` +
        `onmouseenter="roomCardPause('${cardId}')" onmouseleave="roomCardPlay('${cardId}')">` +
        badgeHTML +
        slidesHTML +
        // LEFT BUTTON — full-height gradient strip
        `<button type="button" onclick="event.preventDefault();event.stopPropagation();roomCardSlide('${cardId}',-1)" ` +
          `style="position:absolute;left:0;top:0;width:44px;height:100%;z-index:10;border:none;cursor:pointer;` +
          `background:linear-gradient(to right,rgba(0,0,0,0.5) 0%,transparent 100%);` +
          `display:flex;align-items:center;justify-content:center;transition:background 0.2s;" ` +
          `onmouseenter="this.style.background='linear-gradient(to right,rgba(0,0,0,0.72) 0%,transparent 100%)'" ` +
          `onmouseleave="this.style.background='linear-gradient(to right,rgba(0,0,0,0.5) 0%,transparent 100%)'">` +
          `<span style="width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,0.22);border:2.5px solid #fff;` +
          `display:flex;align-items:center;justify-content:center;color:#fff;font-size:22px;font-weight:700;line-height:1;box-shadow:0 2px 8px rgba(0,0,0,0.3);">&#8249;</span>` +
        `</button>` +
        // RIGHT BUTTON — full-height gradient strip
        `<button type="button" onclick="event.preventDefault();event.stopPropagation();roomCardSlide('${cardId}',1)" ` +
          `style="position:absolute;right:0;top:0;width:44px;height:100%;z-index:10;border:none;cursor:pointer;` +
          `background:linear-gradient(to left,rgba(0,0,0,0.5) 0%,transparent 100%);` +
          `display:flex;align-items:center;justify-content:center;transition:background 0.2s;" ` +
          `onmouseenter="this.style.background='linear-gradient(to left,rgba(0,0,0,0.72) 0%,transparent 100%)'" ` +
          `onmouseleave="this.style.background='linear-gradient(to left,rgba(0,0,0,0.5) 0%,transparent 100%)'">` +
          `<span style="width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,0.22);border:2.5px solid #fff;` +
          `display:flex;align-items:center;justify-content:center;color:#fff;font-size:22px;font-weight:700;line-height:1;box-shadow:0 2px 8px rgba(0,0,0,0.3);">&#8250;</span>` +
        `</button>` +
        // DOTS ROW
        `<div class="rcs-dots" style="position:absolute;bottom:10px;left:0;width:100%;display:flex;justify-content:center;gap:5px;z-index:10;">${dotsHTML}</div>` +
        // COUNT BADGE
        `<div class="rcs-badge" style="position:absolute;top:8px;right:8px;z-index:10;background:rgba(0,0,0,0.52);color:#fff;font-size:0.72rem;font-weight:700;padding:2px 9px;border-radius:10px;letter-spacing:0.5px;">1/${images.length}</div>` +
      `</div>`;

    // Start autoplay after DOM paints
    setTimeout(() => roomCardPlay(cardId), 80);

  } else {
    const imagesJson = JSON.stringify(images).replace(/"/g, '&quot;');
    const src = (images.length > 0 && images[0]) ? images[0] : 'images/gallery_1.png';
    imgHTML = `<div class="card-img-wrapper">${badgeHTML}<img src="${src}" alt="${room.name}" class="card-img" style="cursor:zoom-in;" onclick="event.preventDefault(); event.stopPropagation(); openImagePreview(${imagesJson}, 0)" loading="lazy"></div>`;
  }

  return `
    <a href="${room.available ? targetUrl : '#'}" class="card fade-in" style="text-decoration:none;color:inherit;display:flex;flex-direction:column;${!room.available ? 'pointer-events:none;opacity:0.85;' : ''}">
      ${imgHTML}
      <div class="card-body">
        <h3 class="card-title">${room.name}</h3>
        <div class="mb-2" style="display:flex;align-items:center;justify-content:flex-end;">
          ${room.capacity ? `<span style="color:var(--text-light);font-size:0.875rem;font-weight:500;"><i data-lucide="users" style="width:16px;height:16px;vertical-align:middle;"></i> ${room.capacity}</span>` : ''}
        </div>
        <p>${room.description}</p>
        <div class="card-meta mb-3" style="flex-wrap:wrap;">
          ${room.amenities.map(a => `<span style="background:var(--bg);padding:0.25rem 0.5rem;border-radius:var(--radius-sm);border:1px solid var(--border);">${a}</span>`).join('')}
        </div>
        <div class="card-price" style="margin-top:auto;margin-bottom:1rem;">
          ${priceHTML} <span>/ night</span>
        </div>
        <button type="button" class="btn btn-primary w-100 ${btnClass}" ${disabledAttr} onclick="event.preventDefault(); openRoomCartModal('${room.id}')">Add to Cart</button>
      </div>
    </a>`;
}

window.openImagePreview = function(srcOrArray, idx) {
  let images = Array.isArray(srcOrArray) ? srcOrArray : [srcOrArray];
  let index = idx || 0;
  
  let modal = document.getElementById('global-image-preview-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'global-image-preview-modal';
    modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.95);z-index:10000;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity 0.3s;';
    modal.innerHTML = `
      <button onclick="closeImagePreview()" style="position:absolute;top:20px;right:20px;background:none;border:none;color:#fff;font-size:2.5rem;cursor:pointer;z-index:10001;line-height:1;">&times;</button>
      <button id="gip-prev" onclick="event.stopPropagation(); gipSlide(-1)" style="position:absolute;left:20px;top:50%;transform:translateY(-50%);background:rgba(255,255,255,0.1);border:none;border-radius:50%;width:50px;height:50px;color:#fff;font-size:1.5rem;cursor:pointer;z-index:10001;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(4px);transition:background 0.2s;">&#10094;</button>
      <img id="global-image-preview-img" src="" style="max-width:90%;max-height:90%;object-fit:contain;border-radius:4px;box-shadow:0 10px 40px rgba(0,0,0,0.5);">
      <button id="gip-next" onclick="event.stopPropagation(); gipSlide(1)" style="position:absolute;right:20px;top:50%;transform:translateY(-50%);background:rgba(255,255,255,0.1);border:none;border-radius:50%;width:50px;height:50px;color:#fff;font-size:1.5rem;cursor:pointer;z-index:10001;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(4px);transition:background 0.2s;">&#10095;</button>
      <div id="gip-counter" style="position:absolute;bottom:20px;left:50%;transform:translateX(-50%);color:#fff;font-size:1.1rem;font-weight:600;background:rgba(0,0,0,0.5);padding:4px 12px;border-radius:20px;letter-spacing:1px;"></div>
    `;
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.id === 'global-image-preview-img') closeImagePreview();
    });
    let tsx = 0;
    modal.addEventListener('touchstart', e => { tsx = e.changedTouches[0].clientX; }, {passive: true});
    modal.addEventListener('touchend', e => {
      let tex = e.changedTouches[0].clientX;
      if (tex < tsx - 40) window.gipSlide(1);
      if (tex > tsx + 40) window.gipSlide(-1);
    });
    document.body.appendChild(modal);
  }
  
  window._gipImages = images;
  window._gipIndex = index;
  
  window.gipSlide = function(delta) {
    if (!window._gipImages || window._gipImages.length <= 1) return;
    window._gipIndex = (window._gipIndex + delta + window._gipImages.length) % window._gipImages.length;
    document.getElementById('global-image-preview-img').src = window._gipImages[window._gipIndex];
    document.getElementById('gip-counter').textContent = (window._gipIndex + 1) + ' / ' + window._gipImages.length;
  };
  
  document.getElementById('global-image-preview-img').src = window._gipImages[window._gipIndex];
  
  if (window._gipImages.length > 1) {
    document.getElementById('gip-prev').style.display = 'flex';
    document.getElementById('gip-next').style.display = 'flex';
    document.getElementById('gip-counter').style.display = 'block';
    document.getElementById('gip-counter').textContent = (window._gipIndex + 1) + ' / ' + window._gipImages.length;
  } else {
    document.getElementById('gip-prev').style.display = 'none';
    document.getElementById('gip-next').style.display = 'none';
    document.getElementById('gip-counter').style.display = 'none';
  }
  
  modal.style.opacity = '1';
  modal.style.pointerEvents = 'auto';
};

window.closeImagePreview = function() {
  const modal = document.getElementById('global-image-preview-modal');
  if (modal) {
    modal.style.opacity = '0';
    modal.style.pointerEvents = 'none';
  }
};

// ── Room card slider state ────────────────────────────────────────────────────
const _rcTimers = {};
const _rcIndex  = {};

function roomCardGoTo(cardId, idx) {
  const wrapper = document.getElementById(cardId);
  if (!wrapper) return;
  const slides = wrapper.querySelectorAll('.rcs-slide');
  const dots   = wrapper.querySelectorAll('.rcs-dot');
  const badge  = wrapper.querySelector('.rcs-badge');
  const n = slides.length;
  if (!n) return;

  const prev = _rcIndex[cardId] || 0;
  slides[prev].style.opacity = '0';
  slides[prev].style.zIndex  = '1';
  if (dots[prev]) { dots[prev].style.width = '8px'; dots[prev].style.background = 'rgba(255,255,255,0.5)'; }

  const cur = ((idx % n) + n) % n;
  _rcIndex[cardId] = cur;
  slides[cur].style.opacity = '1';
  slides[cur].style.zIndex  = '2';
  if (dots[cur]) { dots[cur].style.width = '20px'; dots[cur].style.background = '#fff'; }
  if (badge) badge.textContent = `${cur + 1}/${n}`;
}

function roomCardSlide(cardId, delta) {
  roomCardGoTo(cardId, (_rcIndex[cardId] || 0) + delta);
}

function roomCardPlay(cardId) {
  roomCardPause(cardId);
  const wrapper = document.getElementById(cardId);
  if (!wrapper) return;
  if (wrapper.querySelectorAll('.rcs-slide').length <= 1) return;
  _rcTimers[cardId] = setInterval(() => roomCardSlide(cardId, 1), 3000);
}

function roomCardPause(cardId) {
  if (_rcTimers[cardId]) { clearInterval(_rcTimers[cardId]); delete _rcTimers[cardId]; }
}

function createTransportCard(transport) {
    if (transport.is_available === false) return '';
    
    const pricing = getCurrentPrice(transport);
    let priceHTML = `&#8377;${pricing.price}`;
    if (transport.is_offer && pricing.original && pricing.original > pricing.price) {
      priceHTML = `
        <div style="display: flex; flex-direction: column; gap: 0.25rem;">
          <span style="text-decoration: line-through; color: var(--text-light); font-size: 0.9rem;">&#8377;${pricing.original}</span>
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <span style="color: var(--primary); font-weight: 700; font-size: 1.5rem;">&#8377;${pricing.price}</span>
          </div>
        </div>
      `;
    }
  
    let badgeHTML = `<span class="card-badge">${transport.category.toUpperCase()}</span>`;
  
    return `
      <a href="transport-detail.html?id=${transport.id}" class="card fade-in" style="display: flex; flex-direction: column; text-decoration: none; color: inherit;">
        <div class="card-img-wrapper">
          ${badgeHTML}
          <img src="${transport.image || 'images/transport_auto.png'}" alt="${transport.name}" class="card-img">
        </div>
        <div class="card-body">
          <h3 class="card-title">${transport.name}</h3>
          <div class="card-meta mb-2">
            <i data-lucide="users"></i> Capacity: ${transport.capacity || 'Not specified'}
          </div>
          <p>${transport.description}</p>
          <div class="card-price" style="margin-top: auto; margin-bottom: 1rem;">
            ${priceHTML} <span>/ trip</span>
          </div>
          <span class="btn btn-primary w-100 mt-auto">Book Transport</span>
        </div>
      </a>
    `;
  }


// --- CART SYSTEM ---
  try { try { window.cartState = JSON.parse(localStorage.getItem('ch_cart') || '[]'); } catch(e) { window.cartState = []; } } catch(e) { window.cartState = []; }
  window.cartState = window.cartState.map(i => {
    if (i.type && !i.item_type) i.item_type = i.type;
    if (i.price !== undefined && i.amount === undefined) i.amount = i.price;
    return i;
  });
  
  window.saveCart = function() {
  localStorage.setItem('ch_cart', JSON.stringify(window.cartState));
  window.updateCartUI();
};

window.addToCart = function(item) {
  const existingIdx = window.cartState.findIndex(i => i.id === item.id && i.check_in === item.check_in && i.check_out === item.check_out);
  if (existingIdx > -1) {
    window.cartState[existingIdx].quantity += (item.quantity || 1);
  } else {
    window.cartState.push(item);
  }
  window.saveCart();
  
  const btn = document.getElementById('submit-btn');
  if (btn) {
    const origText = btn.innerHTML;
    btn.innerHTML = '<i data-lucide="check"></i> Added to Cart!';
    if (window.lucide) lucide.createIcons();
    setTimeout(() => { btn.innerHTML = origText; if (window.lucide) lucide.createIcons(); }, 2000);
  }
};

window.removeFromCart = function(index) {
  window.cartState.splice(index, 1);
  window.saveCart();
};

window.clearCart = function() {
  window.cartState = [];
  window.saveCart();
};

window.updateCartUI = function() {
  let cartWidget = document.getElementById('floating-cart-widget');
  
  if (window.cartState.length === 0) {
    if (cartWidget) cartWidget.style.display = 'none';
    return;
  }
  
  if (!cartWidget) {
    cartWidget = document.createElement('div');
    cartWidget.id = 'floating-cart-widget';
    cartWidget.style.cssText = 'position:fixed; bottom:20px; right:20px; background-color:var(--primary); color:#fff; padding:12px 20px; border-radius:50px; box-shadow:0 10px 25px rgba(0,0,0,0.2); z-index:9999; cursor:pointer; display:flex; align-items:center; gap:10px; font-weight:bold; transition:transform 0.2s;';
    
    cartWidget.innerHTML = '<i data-lucide="shopping-cart"></i><span id="cart-item-count">0</span> Items<div style="background:rgba(255,255,255,0.2); padding: 4px 10px; border-radius: 20px; margin-left: 5px; font-size: 0.9em;">Checkout &#8594;</div>';
    
    cartWidget.onclick = () => { window.location.href = 'checkout.html'; };
    cartWidget.onmouseover = () => cartWidget.style.transform = 'scale(1.05)';
    cartWidget.onmouseout = () => cartWidget.style.transform = 'scale(1)';
    
    document.body.appendChild(cartWidget);
    if (window.lucide) lucide.createIcons();
  }
  
  cartWidget.style.display = 'flex';
  const totalQty = window.cartState.reduce((sum, item) => sum + (item.quantity || 1), 0);
  document.getElementById('cart-item-count').textContent = totalQty;
};

document.addEventListener('DOMContentLoaded', () => { window.updateCartUI(); });


// --------------------------------------------------------------------------------------
// ADD TO CART MODAL FOR ROOMS
// --------------------------------------------------------------------------------------

let activeRoomForModal = null;

window.openRoomCartModal = function(roomId) {
  // Find room data, prioritizing API data over static appData
  if (typeof window._allRooms !== 'undefined') {
    activeRoomForModal = window._allRooms.find(r => String(r.id) === String(roomId));
  }
  if (!activeRoomForModal && typeof _allSmartRooms !== 'undefined') {
    activeRoomForModal = _allSmartRooms.find(r => String(r.id) === String(roomId));
  }
  if (!activeRoomForModal && typeof appData !== 'undefined' && appData.rooms) {
    activeRoomForModal = appData.rooms.find(r => String(r.id) === String(roomId));
  }
  
  if (!activeRoomForModal) {
    alert("Error: Room details not found.");
    return;
  }

  const modal = document.getElementById('roomCartModal');
  if (!modal) return;
  
  // Set basic room details in modal
  document.getElementById('rcm-room-name').textContent = activeRoomForModal.name;
  
  // Default values
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dayAfter = new Date(tomorrow);
  dayAfter.setDate(dayAfter.getDate() + 1);
  
  document.getElementById('rcm-checkin').value = tomorrow.toISOString().split('T')[0];
  document.getElementById('rcm-checkout').value = dayAfter.toISOString().split('T')[0];
  document.getElementById('rcm-guests').value = activeRoomForModal.capacity ? parseInt(activeRoomForModal.capacity) || 2 : 2;
  document.getElementById('rcm-qty').value = 1;
  
  // Update price
  calcRoomCartTotal();
  
  modal.classList.add('active');
};

window.closeRoomCartModal = function() {
  const modal = document.getElementById('roomCartModal');
  if (modal) modal.classList.remove('active');
  activeRoomForModal = null;
};

window.calcRoomCartTotal = function() {
  if (!activeRoomForModal) return;
  const checkinStr = document.getElementById('rcm-checkin').value;
  const checkoutStr = document.getElementById('rcm-checkout').value;
  const guests = parseInt(document.getElementById('rcm-guests').value) || 1;
  const qty = parseInt(document.getElementById('rcm-qty').value) || 1;
  
  // Real-time capacity validation
  const errorDiv = document.getElementById('rcm-capacity-error');
  const submitBtn = document.getElementById('rcm-submit-btn');
  
  if (errorDiv) {
      let baseCapacity = 2;
      if (activeRoomForModal.capacity) {
        const capacityStr = String(activeRoomForModal.capacity);
        const adultMatch = capacityStr.match(/(\d+)\s*Adult/i);
        if (adultMatch) {
          baseCapacity = parseInt(adultMatch[1]);
        } else {
          const nums = capacityStr.match(/\d+/);
          if (nums) baseCapacity = parseInt(nums[0]);
        }
      }
      
      const isCottage = activeRoomForModal.category === 'cottages' || (activeRoomForModal.name && activeRoomForModal.name.toLowerCase().includes('cottage'));
      const maxAllowed = baseCapacity * qty;
      
      if (!isCottage && guests > maxAllowed) {
          errorDiv.textContent = `This selection can accommodate a maximum of ${maxAllowed} members total. You have entered ${guests}. Please increase the number of rooms or select another room type.`;
          errorDiv.style.display = 'block';
          if (submitBtn) submitBtn.disabled = true;
      } else {
          errorDiv.style.display = 'none';
          if (submitBtn) submitBtn.disabled = false;
      }
  }

  if (!checkinStr || !checkoutStr) return;
  
  const d1 = new Date(checkinStr);
  const d2 = new Date(checkoutStr);
  
  // Basic validation
  if (isNaN(d1) || isNaN(d2) || d2 <= d1) {
    document.getElementById('rcm-total-price').textContent = "Invalid Dates";
    return;
  }
  
  let nights = 0;
  let totalForOneRoom = 0;
  let hasWeekend = false;
  
  let currentDate = new Date(d1);
  while (currentDate < d2) {
    nights++;
    const dayOfWeek = currentDate.getUTCDay(); // 0 = Sun, 5 = Fri, 6 = Sat
    const isWeekend = (dayOfWeek === 0 || dayOfWeek === 5 || dayOfWeek === 6);
    if (isWeekend) hasWeekend = true;
    
    let nightPrice = isWeekend ? 
      (activeRoomForModal.weekend_price || activeRoomForModal.weekday_price || activeRoomForModal.price || 0) : 
      (activeRoomForModal.weekday_price || activeRoomForModal.price || 0);
      
    totalForOneRoom += parseFloat(nightPrice) || 0;
    currentDate.setDate(currentDate.getDate() + 1);
  }
  
  if (nights < 1) nights = 1;
  
  const finalTotal = totalForOneRoom * qty;
  
  document.getElementById('rcm-total-price').innerHTML = `&#8377;${finalTotal.toLocaleString()}`;
  document.getElementById('rcm-total-price').dataset.raw = finalTotal;
  
  const msgEl = document.getElementById('rcm-weekend-message');
  if (msgEl) {
      msgEl.style.display = hasWeekend ? 'block' : 'none';
  }
};

window.confirmRoomCartAdd = function() {
  if (!activeRoomForModal) return;
  
  const errorDiv = document.getElementById('rcm-capacity-error');
  if (errorDiv) errorDiv.style.display = 'none';
  
  const checkinStr = document.getElementById('rcm-checkin').value;
  const checkoutStr = document.getElementById('rcm-checkout').value;
  const guests = parseInt(document.getElementById('rcm-guests').value) || 1;
  const qty = parseInt(document.getElementById('rcm-qty').value) || 1;
  
  if (!checkinStr || !checkoutStr) {
    alert("Please select check-in and check-out dates.");
    return;
  }
  
  const d1 = new Date(checkinStr);
  const d2 = new Date(checkoutStr);
  if (d2 <= d1) {
    alert("Check-out date must be after check-in date.");
    return;
  }
  
  let baseCapacity = 2;
  if (activeRoomForModal.capacity) {
    const adultMatch = activeRoomForModal.capacity.match(/(\d+)\s*Adult/i);
    if (adultMatch) {
      baseCapacity = parseInt(adultMatch[1]);
    } else {
      const nums = activeRoomForModal.capacity.match(/\d+/);
      if (nums) baseCapacity = parseInt(nums[0]);
    }
  }
  
  const isCottage = activeRoomForModal.category === 'cottages' || (activeRoomForModal.name && activeRoomForModal.name.toLowerCase().includes('cottage'));
  const maxAllowed = baseCapacity * qty;
  
  if (!isCottage && guests > maxAllowed) {
    if (errorDiv) {
      const msg = `This selection can accommodate a maximum of ${maxAllowed} members total. You have entered ${guests}. Please increase the number of rooms or select another room type.`;
      errorDiv.textContent = msg;
      errorDiv.style.display = 'block';
    } else {
      alert(`This selection can accommodate a maximum of ${maxAllowed} members total. You have entered ${guests}. Please increase the number of rooms or select another room type.`);
    }
    return;
  }
  
  const nights = Math.ceil((d2 - d1) / 86400000);
  const rawTotal = parseFloat(document.getElementById('rcm-total-price').dataset.raw);
  
  let hotelName = "Courtallam Holidays";
  if (typeof _hotelMap !== 'undefined' && _hotelMap[activeRoomForModal.hotel_id]) {
      hotelName = _hotelMap[activeRoomForModal.hotel_id].name;
  } else if (typeof appData !== 'undefined' && appData.hotels) {
      let ht = appData.hotels.find(h => h.id === activeRoomForModal.hotel_id);
      if (ht) hotelName = ht.name;
  }
  
  let images = [];
  try { images = activeRoomForModal.images ? (typeof activeRoomForModal.images === 'string' ? JSON.parse(activeRoomForModal.images) : activeRoomForModal.images) : []; } catch(e) {}
  let img = (images && images.length > 0) ? images[0] : (activeRoomForModal.image || '');
  
  window.addToCart({
    id: activeRoomForModal.id,
    item_type: 'room',
    name: activeRoomForModal.name,
    hotel: hotelName,
    image: img,
    check_in: checkinStr,
    check_out: checkoutStr,
    guests: guests,
    quantity: qty,
    amount: rawTotal,
    nights: nights
  });
  
  closeRoomCartModal();
  
  // Show a mini success toast
  const toast = document.createElement('div');
  toast.className = 'fade-in active';
  toast.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:var(--primary);color:#fff;padding:12px 24px;border-radius:30px;box-shadow:0 10px 25px rgba(26,127,90,0.4);z-index:9999;font-weight:600;display:flex;align-items:center;gap:8px;';
  toast.innerHTML = `<i data-lucide="check-circle" style="width:18px;height:18px;"></i> Added to cart!`;
  document.body.appendChild(toast);
  lucide.createIcons();
  
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translate(-50%, 20px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 2500);
};

// Add listeners to close modal on backdrop click
document.addEventListener('DOMContentLoaded', () => {
    document.addEventListener('click', (e) => {
        const modal = document.getElementById('roomCartModal');
        if (modal && modal.classList.contains('active') && e.target === modal) {
            closeRoomCartModal();
        }
    });
});

let rcTouchStartX = 0;
let rcTouchStartY = 0;
let rcTouchEndX = 0;
document.addEventListener('touchstart', function(e) {
    const wrapper = e.target.closest('.card-img-wrapper');
    if (wrapper) {
        rcTouchStartX = e.changedTouches[0].clientX;
        rcTouchStartY = e.changedTouches[0].clientY;
    }
}, {passive: true});
document.addEventListener('touchmove', function(e) {
    const wrapper = e.target.closest('.card-img-wrapper');
    if (wrapper) {
        let diffX = Math.abs(e.changedTouches[0].clientX - rcTouchStartX);
        let diffY = Math.abs(e.changedTouches[0].clientY - rcTouchStartY);
        if (diffX > diffY && diffX > 10) {
            if (e.cancelable) e.preventDefault();
        }
    }
}, {passive: false});
document.addEventListener('touchend', function(e) {
    const wrapper = e.target.closest('.card-img-wrapper');
    if (wrapper) {
        rcTouchEndX = e.changedTouches[0].clientX;
        const cardId = wrapper.id;
        if (rcTouchEndX < rcTouchStartX - 40) window.roomCardSlide(cardId, 1);
        if (rcTouchEndX > rcTouchStartX + 40) window.roomCardSlide(cardId, -1);
    }
});
