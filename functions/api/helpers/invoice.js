import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib'

// Sanitize text to Latin-1 safe characters for Helvetica font
// Replaces Tamil, Hindi, Arabic, Chinese and all non-Latin chars with '?'
function safe(val, fallback = '') {
  if (val === null || val === undefined) return fallback
  const str = String(val)
  // Replace any character outside the Latin-1 range (0x00-0xFF) with '?'
  return str.replace(/[^\x00-\xFF]/g, '?').replace(/[\x00-\x1F]/g, ' ').trim() || fallback
}

// Safe date formatter
function safeDate(val) {
  try {
    const target = val || new Date()
    const d = new Date(target)
    if (isNaN(d.getTime())) return new Date().toISOString().split('T')[0]
    return d.toISOString().split('T')[0]
  } catch {
    return new Date().toISOString().split('T')[0]
  }
}

// Draw text with per-call error protection
function drawTextSafe(page, text, options) {
  try {
    if (!text || text.trim() === '') return
    page.drawText(safe(text, '-'), options)
  } catch (e) {
    console.warn('drawText failed for:', text, e.message)
    try {
      page.drawText('-', options)
    } catch {}
  }
}

export async function generateInvoicePdf(booking, settings, supabase) {
  const pdfDoc = await PDFDocument.create()
  const page = pdfDoc.addPage([595.28, 841.89]) // A4 size
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  const italicFont = await pdfDoc.embedFont(StandardFonts.HelveticaOblique)

  const { width, height } = page.getSize()

  const companyName = safe(settings.invoice_company_name, 'COURTALLAM HOLIDAYS')
  const watermarkText = settings.invoice_watermark === 'true' ? safe(settings.invoice_watermark_text, 'DUPLICATE COPY') : ''
  const footerText = safe(settings.invoice_footer, 'Thank you for choosing Courtallam Holidays. Have a pleasant trip!')

  let terms = safe(settings.invoice_terms, '')
  const override = booking.terms_override
  if (override && override !== 'autodetect' && settings[override]) {
    terms = safe(settings[override], '')
  } else if (booking.item_type) {
    let type = String(booking.item_type).toLowerCase()
    if (type === 'cart' && booking.item_id) {
      try {
        const cartItems = JSON.parse(booking.item_id)
        if (Array.isArray(cartItems)) {
          if (cartItems.some(i => i.item_type === 'room' || i.item_type === 'rooms')) type = 'room'
          else if (cartItems.some(i => i.item_type === 'package' || i.item_type === 'packages')) type = 'package'
          else if (cartItems.some(i => i.item_type === 'transport')) type = 'transport'
        }
      } catch (e) {}
    }
    if (type.includes('room') && settings.invoice_terms_rooms) terms = safe(settings.invoice_terms_rooms, '')
    else if (type.includes('package') && settings.invoice_terms_packages) terms = safe(settings.invoice_terms_packages, '')
    else if (type.includes('transport') && settings.invoice_terms_transport) terms = safe(settings.invoice_terms_transport, '')
  }

  const isDuplicate = booking.is_duplicate === 1 || booking.is_duplicate === true
  const invoiceNumber = safe(booking.invoice_number || `INV-CH-${new Date().getFullYear()}${(new Date().getMonth()+1).toString().padStart(2,'0')}${new Date().getDate().toString().padStart(2,'0')}-${booking.id || 1}`)

  const totalAmount = parseFloat(booking.amount || 0)
  const advanceAmount = parseFloat(booking.advance_amount || 0)
  const balanceAmount = parseFloat(booking.balance_amount !== undefined && booking.balance_amount !== null ? booking.balance_amount : Math.max(0, totalAmount - advanceAmount))

  const fromDate = safe(booking.check_in || safeDate(booking.created_at), 'N/A')
  const toDate = safe(booking.check_out, 'N/A')
  const guests = safe(booking.guests, '2')
  const itemDesc = safe(booking.enriched_item_desc || booking.item_title || (booking.item_type === 'room' ? 'Room' : (booking.item_type || 'Service')))

  const accentColor = rgb(0.13, 0.44, 0.36)
  const orangeColor = rgb(0.96, 0.65, 0.14)
  const grayColor = rgb(0.4, 0.4, 0.4)
  const darkGray = rgb(0.2, 0.2, 0.2)
  const textGray = rgb(0.3, 0.3, 0.3)
  const lightGrayColor = rgb(0.9, 0.9, 0.9)

  let currentY = height - 50
  let leftOffset = 50

  // Logo loading
  let logoUrl = settings.invoice_logo_url || 'https://courtallamholidays.com/images/logo.png'
  if (logoUrl) {
    if (logoUrl.startsWith('/')) {
      logoUrl = `https://courtallamholidays.com${logoUrl}`
    } else if (!logoUrl.startsWith('http://') && !logoUrl.startsWith('https://')) {
      logoUrl = `https://courtallamholidays.com/${logoUrl}`
    }
    try {
      const logoRes = await fetch(logoUrl)
      if (logoRes.ok) {
        const logoBytes = await logoRes.arrayBuffer()
        let logoImage
        const contentType = logoRes.headers.get('content-type') || ''
        const lowerUrl = logoUrl.toLowerCase()
        if (lowerUrl.includes('.png') || contentType.includes('png')) {
          logoImage = await pdfDoc.embedPng(logoBytes)
        } else {
          logoImage = await pdfDoc.embedJpg(logoBytes)
        }
        if (logoImage) {
          const logoDims = logoImage.scale(1)
          const targetHeight = 45
          const scaleFactor = targetHeight / logoDims.height
          const logoWidth = Math.min(130, logoDims.width * scaleFactor)
          page.drawImage(logoImage, {
            x: leftOffset,
            y: currentY - 20,
            width: logoWidth,
            height: targetHeight,
          })
          leftOffset += logoWidth + 15
        }
      }
    } catch (e) {
      console.warn('Logo fetch error:', e.message)
    }
  }

  drawTextSafe(page, companyName, { x: leftOffset, y: currentY, size: 24, font: boldFont, color: accentColor })
  drawTextSafe(page, 'INVOICE / RECEIPT', { x: width - 200, y: currentY, size: 16, font: boldFont, color: grayColor })

  currentY -= 15
  drawTextSafe(page, 'BY TOURVER', { x: leftOffset, y: currentY, size: 10, font: boldFont, color: orangeColor })
  drawTextSafe(page, `Date: ${safeDate(booking.created_at)}`, { x: width - 150, y: currentY, size: 10, font, color: grayColor })

  currentY -= 15
  drawTextSafe(page, `Invoice No: ${invoiceNumber}`, { x: width - 200, y: currentY, size: 11, font: boldFont, color: grayColor })

  currentY -= 30
  page.drawLine({ start: { x: 50, y: currentY }, end: { x: width - 50, y: currentY }, thickness: 1, color: lightGrayColor })

  currentY -= 30
  drawTextSafe(page, 'BOOKING REFERENCE', { x: 50, y: currentY, size: 11, font: boldFont, color: darkGray })
  drawTextSafe(page, 'CUSTOMER DETAILS', { x: 300, y: currentY, size: 11, font: boldFont, color: darkGray })

  currentY -= 20
  const lh = 18

  drawTextSafe(page, `Booking ID: ${safe(booking.unique_booking_id || booking.id, 'N/A')}`, { x: 50, y: currentY, size: 10, font, color: textGray })
  drawTextSafe(page, `Name: ${safe(booking.customer_name, 'N/A')}`, { x: 300, y: currentY, size: 10, font, color: textGray })
  currentY -= lh

  drawTextSafe(page, `Item: ${itemDesc}`, { x: 50, y: currentY, size: 10, font, color: textGray })
  drawTextSafe(page, `Phone: ${safe(booking.customer_phone, 'N/A')}`, { x: 300, y: currentY, size: 10, font, color: textGray })
  currentY -= lh

  if (booking.hotel_name) {
    drawTextSafe(page, `Hotel: ${safe(booking.hotel_name)}`, { x: 50, y: currentY, size: 10, font, color: textGray })
    currentY -= lh
  }

  drawTextSafe(page, `Dates: ${fromDate} to ${toDate}`, { x: 50, y: currentY, size: 10, font, color: textGray })
  drawTextSafe(page, `Email: ${safe(booking.customer_email, 'N/A')}`, { x: 300, y: currentY, size: 10, font, color: textGray })
  currentY -= lh

  if (booking.check_in_time || booking.check_out_time) {
    drawTextSafe(page, `Timing: In: ${safe(booking.check_in_time, 'N/A')}, Out: ${safe(booking.check_out_time, 'N/A')}`, { x: 50, y: currentY, size: 10, font, color: textGray })
    currentY -= lh
  }

  drawTextSafe(page, `Guests: ${guests}`, { x: 50, y: currentY, size: 10, font, color: textGray })

  // Cart Items Table
  if (booking.item_type === 'cart') {
    try {
      const cart = JSON.parse(booking.item_id || '[]')
      if (Array.isArray(cart) && cart.length > 0) {
        currentY -= 15
        page.drawRectangle({ x: 50, y: currentY - 10, width: width - 100, height: 20, color: rgb(0.96, 0.96, 0.96) })
        drawTextSafe(page, 'ITEM DESCRIPTION', { x: 60, y: currentY - 4, size: 9, font: boldFont, color: darkGray })
        drawTextSafe(page, 'QTY', { x: width - 200, y: currentY - 4, size: 9, font: boldFont, color: darkGray })
        drawTextSafe(page, 'PRICE', { x: width - 140, y: currentY - 4, size: 9, font: boldFont, color: darkGray })
        drawTextSafe(page, 'AMOUNT', { x: width - 80, y: currentY - 4, size: 9, font: boldFont, color: darkGray })
        currentY -= 25

        for (let item of cart) {
          drawTextSafe(page, safe(item.name, 'Item'), { x: 60, y: currentY, size: 9, font, color: textGray })
          const qty = parseInt(item.quantity || 1)
          const amt = parseFloat(item.amount || 0)
          const price = qty > 0 ? amt / qty : amt
          drawTextSafe(page, qty.toString(), { x: width - 195, y: currentY, size: 9, font, color: textGray })
          drawTextSafe(page, price.toLocaleString(), { x: width - 140, y: currentY, size: 9, font, color: textGray })
          drawTextSafe(page, amt.toLocaleString(), { x: width - 80, y: currentY, size: 9, font, color: textGray })
          currentY -= 14
          if (item.hotel_name) {
            drawTextSafe(page, `Hotel: ${safe(item.hotel_name)}`, { x: 60, y: currentY, size: 8, font: italicFont, color: textGray })
            currentY -= 14
          }
          if (item.check_in) {
            drawTextSafe(page, `Dates: ${safe(item.check_in)}${item.check_out && item.check_out !== item.check_in ? ' to ' + safe(item.check_out) : ''}`, { x: 60, y: currentY, size: 8, font, color: rgb(0.5, 0.5, 0.5) })
            currentY -= 14
          }
          currentY -= 5
        }
      }
    } catch(e) {
      console.warn('Cart parse error:', e.message)
    }
  }

  currentY -= 15
  page.drawLine({ start: { x: 50, y: currentY }, end: { x: width - 50, y: currentY }, thickness: 1, color: lightGrayColor })

  currentY -= 30
  drawTextSafe(page, 'SERVICE PROVIDER DETAILS', { x: 50, y: currentY, size: 11, font: boldFont, color: darkGray })
  currentY -= 20
  drawTextSafe(page, `Provider Name: ${safe(booking.provider_name, 'N/A')}`, { x: 50, y: currentY, size: 10, font, color: textGray })
  drawTextSafe(page, `Provider Phone: ${safe(booking.provider_phone, 'N/A')}`, { x: 300, y: currentY, size: 10, font, color: textGray })

  currentY -= 20
  page.drawLine({ start: { x: 50, y: currentY }, end: { x: width - 50, y: currentY }, thickness: 1, color: lightGrayColor })
  currentY -= 20

  // Totals Box
  currentY -= 60
  page.drawRectangle({ x: 50, y: currentY, width: width - 100, height: 60, color: rgb(0.96, 0.96, 0.96) })

  const boxY = currentY + 35
  const numY = currentY + 15

  drawTextSafe(page, 'TOTAL AMOUNT', { x: 80, y: boxY, size: 10, font: boldFont, color: grayColor })
  drawTextSafe(page, `Rs. ${totalAmount.toLocaleString()}`, { x: 80, y: numY, size: 14, font: boldFont, color: accentColor })

  drawTextSafe(page, 'ADVANCE PAID', { x: 230, y: boxY, size: 10, font: boldFont, color: grayColor })
  drawTextSafe(page, `Rs. ${advanceAmount.toLocaleString()}`, { x: 230, y: numY, size: 14, font: boldFont, color: accentColor })

  drawTextSafe(page, 'BALANCE PENDING', { x: 380, y: boxY, size: 10, font: boldFont, color: grayColor })
  drawTextSafe(page, `Rs. ${balanceAmount.toLocaleString()}`, { x: 380, y: numY, size: 14, font: boldFont, color: rgb(0.8, 0.2, 0.2) })

  // Watermark
  if (watermarkText && isDuplicate) {
    try {
      page.drawText(watermarkText, {
        x: 100, y: height / 2 - 100, size: 60, font: boldFont,
        color: rgb(0.95, 0.85, 0.85), opacity: 0.5, rotate: degrees(45)
      })
    } catch(e) {}
  }

  // Footer
  drawTextSafe(page, footerText, { x: 50, y: 30, size: 9, font: italicFont, color: rgb(0.6, 0.6, 0.6) })

  // Terms wrapping
  const wrapText = (text, maxChars = 80) => {
    if (!text) return []
    const lines = []
    const paragraphs = text.split(/\n/)
    for (const para of paragraphs) {
      const words = para.split(' ')
      let line = ''
      for (const w of words) {
        if ((line + w).length > maxChars) { lines.push(line.trim()); line = w + ' ' }
        else line += w + ' '
      }
      if (line.trim()) lines.push(line.trim())
    }
    return lines
  }

  const termsLines = wrapText(terms)
  const termsHeight = 30 + termsLines.length * 14
  const fitsOnPage1 = (currentY - termsHeight > 70)

  let drawPage = page
  let ty = currentY - 20

  if (!fitsOnPage1) {
    drawPage = pdfDoc.addPage([595.28, 841.89])
    drawTextSafe(drawPage, 'Terms & Conditions', { x: 50, y: height - 50, size: 12, font: boldFont, color: darkGray })
    ty = height - 80
  } else {
    drawTextSafe(page, 'Terms & Conditions', { x: 50, y: currentY - 10, size: 11, font: boldFont, color: darkGray })
    ty = currentY - 28
  }

  for (let t of termsLines) {
    drawTextSafe(drawPage, t, { x: 50, y: ty, size: 9, font, color: textGray })
    ty -= 14
  }

  // Cancellation Policy
  const cancellationPolicy = safe(booking.cancellation_policy || settings.invoice_cancellation_policy || settings.cancellation_policy, '')
  if (cancellationPolicy) {
    const cancelLines = wrapText(cancellationPolicy)
    if (cancelLines.length > 0) {
      ty -= 10
      if (ty < 80) {
        drawPage = pdfDoc.addPage([595.28, 841.89])
        ty = height - 50
      }
      drawTextSafe(drawPage, 'Cancellation Policy', { x: 50, y: ty, size: 11, font: boldFont, color: rgb(0.8, 0.2, 0.2) })
      ty -= 18
      for (let c of cancelLines) {
        if (ty < 50) {
          drawPage = pdfDoc.addPage([595.28, 841.89])
          ty = height - 50
        }
        drawTextSafe(drawPage, c, { x: 50, y: ty, size: 9, font, color: textGray })
        ty -= 14
      }
    }
  }

  const pdfBytes = await pdfDoc.save()
  return pdfBytes
}
