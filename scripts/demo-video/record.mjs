/**
 * Records the Onward demo video scenes with Playwright against a running dev server
 * (npm run dev with DEMO_CLOCK set). Each scene is a separate 1280x720 webm; compose.sh
 * trims them to the narration and joins them.
 *
 *   node scripts/demo-video/record.mjs <outDir> <riderId> <bookingId>
 */
import { createRequire } from 'node:module'
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { hook, google } from './cards.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')

const WEB = process.env.WEB ?? 'http://localhost:5173'
const API = process.env.API ?? 'http://localhost:8790/api'
const [out, riderId, bookingId] = process.argv.slice(2)
const SIZE = { width: 1280, height: 720 }
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const offsets = {}
const json = async (path, init) => (await (await fetch(API + path, { headers: { 'content-type': 'application/json' }, ...init })).json()).data

/** Lower-third label, so judges always know which feature is on screen. */
async function label(page, kicker, text) {
  await page.evaluate(([k, t]) => {
    document.getElementById('demo-label')?.remove()
    const d = document.createElement('div')
    d.id = 'demo-label'
    d.innerHTML = `<small>${k}</small>${t}`
    Object.assign(d.style, { position: 'fixed', left: '28px', bottom: '28px', zIndex: 99999, padding: '12px 18px', borderRadius: '14px', background: 'rgba(11,16,48,.92)', color: '#fff', font: '700 20px system-ui, sans-serif', boxShadow: '0 10px 30px rgba(0,0,0,.35)', maxWidth: '420px', lineHeight: '1.2' })
    d.querySelector('small').setAttribute('style', 'display:block;font:700 12px ui-monospace,monospace;letter-spacing:.08em;color:#f91c91;margin-bottom:4px;text-transform:uppercase')
    document.body.appendChild(d)
  }, [kicker, text])
}

const ONLY = process.env.SCENES?.split(',')
async function scene(name, fn, { init } = {}) {
  if (ONLY && !ONLY.includes(name)) return
  const ctx = await browser.newContext({ viewport: SIZE, recordVideo: { dir: out, size: SIZE } })
  if (init) await ctx.addInitScript(init)
  const page = await ctx.newPage()
  const born = Date.now()
  let started = null
  const go = () => (started = (Date.now() - born) / 1000)
  // at(t): wait until t seconds after go()
  const at = async (t) => {
    const wait = started === null ? 0 : started * 1000 + t * 1000 - (Date.now() - born)
    if (wait > 0) await page.waitForTimeout(wait)
  }
  await fn(page, go, at)
  const video = page.video()
  await ctx.close()
  renameSync(await video.path(), `${out}/${name}.webm`)
  offsets[name] = started
  console.log(name, 'start', started)
}

const riderInit = `localStorage.setItem('onward.rider', JSON.stringify({ id: '${riderId}', name: 'Priya' })); localStorage.setItem('onward.booking', '${bookingId}')`
const booking = await json(`/bookings/${bookingId}`)
const trainAt = new Date(new Date(booking.trainAt).getTime() + 330 * 60000).toISOString().slice(11, 16)

// 1. Hook
await scene('s1', async (page, go, at) => {
  await page.setContent(hook.replace('const t0 = performance.now()', 'const t0 = performance.now()'))
  go()
  await at(25.6)
})

// 2. Rider: greeting, then the live seat pass
await scene('s2', async (page, go, at) => {
  await page.goto(`${WEB}/#/rider`)
  await page.evaluate(() => localStorage.removeItem('onward.booking'))
  await page.reload()
  await page.waitForTimeout(2500)
  go()
  await label(page, 'Rider app', 'Talk in English, हिंदी or मराठी')
  await at(4.6)
  await page.evaluate(([r, b]) => { localStorage.setItem('onward.rider', JSON.stringify({ id: r, name: 'Priya' })); localStorage.setItem('onward.booking', b) }, [riderId, bookingId])
  await page.reload()
  await page.waitForTimeout(1500)
  await label(page, 'Seat pass', 'Bay · pickup code · shared fare')
  await at(17)
  await page.mouse.move(640, 500)
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 90); await page.waitForTimeout(250) }
  await label(page, 'Saved vs a solo auto', 'Plus share-trip and SOS')
  await at(23)
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 90); await page.waitForTimeout(250) }
  await label(page, 'Built in', 'Help boarding · women-only autos')
  await at(31.8)
})

// 3. Driver: queue + permit photo; then the badge riders see
const PLATE = process.env.PLATE ?? `MH 12 RT ${1000 + Math.floor(Math.random() * 8999)}`
const PERMIT = process.env.PERMIT // a photo of a permit for PLATE (makePermit.cjs makes a labelled demo sample)
const driver = ONLY && !ONLY.includes('s3') ? null : await json('/drivers', { method: 'POST', body: JSON.stringify({ name: 'Ganesh Kale', plate: PLATE, stationId: 'maan', lang: 'mr' }) })
await scene('s3', async (page, go, at) => {
  await page.goto(`${WEB}/#/driver?station=maan`)
  await page.evaluate((d) => localStorage.setItem('onward.driver', JSON.stringify(d)), { id: driver.driver.id, token: driver.token })
  await page.reload()
  await page.waitForTimeout(2500)
  go()
  await label(page, 'Driver app', 'No install: scan the QR at the stand')
  await at(5.2)
  await label(page, 'Driver app', 'Ride offers read aloud by Gemini Live')
  await at(11.0)
  await page.mouse.move(640, 300)
  for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, 100); await page.waitForTimeout(200) }
  await page.locator('.d-permit__btn').hover().catch(() => {})
  await label(page, 'New · Gemini vision', 'Driver photographs their permit')
  await at(11.6)
  if (PERMIT) await page.locator('.d-permit input[type=file]').setInputFiles(PERMIT)
  await at(14.2)
  await label(page, 'Gemini read it', 'Plate matches · valid until Mar 2027')
  await at(18.2)
  await page.evaluate(([r, b]) => { localStorage.setItem('onward.rider', JSON.stringify({ id: r, name: 'Priya' })); localStorage.setItem('onward.booking', b) }, [riderId, bookingId])
  await page.goto(`${WEB}/#/rider`)
  await page.waitForTimeout(900)
  await label(page, 'Rider sees', '✓ Permit checked on their auto')
  await at(21.9)
})

// 4. Stand screen + talk to the board
await scene('s4', async (page, go, at) => {
  await page.goto(`${WEB}/#/board?station=maan`)
  await page.waitForTimeout(3000)
  go()
  await label(page, 'Stand screen at the exit', 'Bays · next train · Gemini voice announcements')
  await at(10.4)
  await page.click('.wk-launch')
  await label(page, 'New · no smartphone needed', 'Talk to the board')
  await at(12.9)
  await page.click('.wk__type input')
  await page.keyboard.type('Phase 3 jaana hai', { delay: 70 })
  await page.click('.wk__type button')
  await at(22.8)
})

// 5. Spoken complaint → structured report
await scene('s5', async (page, go, at) => {
  await page.goto(`${WEB}/#/rider`)
  await page.waitForTimeout(2500)
  await page.mouse.move(640, 500)
  for (let i = 0; i < 14; i++) await page.mouse.wheel(0, 120)
  await page.waitForTimeout(600)
  go()
  await label(page, 'New · spoken complaints', 'Say what went wrong, any language')
  await at(1.0)
  await page.click('.pass__report-link')
  await page.waitForTimeout(300)
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 120)
  await page.click('.pass__report textarea')
  await page.keyboard.type('He asked 80 rupees instead of the fare shown', { delay: 28 })
  await at(5.0)
  await page.click('.pass__report-send')
  await page.locator('.pass__report-done').waitFor({ timeout: 12000 }).catch(() => {})
  await label(page, 'Filed by Gemini', 'Category · amount asked · plate · severity')
  await at(14.0)
  await page.goto(`${WEB}/#/ops?station=maan`)
  await page.waitForTimeout(1200)
  await page.locator('.cr-grid').scrollIntoViewIfNeeded()
  await page.mouse.wheel(0, 200)
  await label(page, 'Control room', 'Evidence for the RTO, not a lost complaint')
  await at(19.9)
}, { init: riderInit })

// 6. Late-train hold
await scene('s6', async (page, go, at) => {
  await page.goto(`${WEB}/#/ops?station=maan`)
  await page.waitForTimeout(2500)
  await page.locator('.cr-grid').scrollIntoViewIfNeeded()
  await page.mouse.wheel(0, 200)
  await page.waitForTimeout(500)
  go()
  await label(page, 'New · late-train hold', 'Control room marks a train late')
  await at(2.6)
  const row = page.locator('.cr-trains li', { hasText: trainAt })
  await (await row.count() ? row : page.locator('.cr-trains li').first()).locator('button', { hasText: '+5' }).click()
  await at(6.6)
  await page.evaluate(([r, b]) => { localStorage.setItem('onward.rider', JSON.stringify({ id: r, name: 'Priya' })); localStorage.setItem('onward.booking', b) }, [riderId, bookingId])
  await page.goto(`${WEB}/#/rider`)
  await page.waitForTimeout(800)
  await page.mouse.move(640, 400)
  await page.mouse.wheel(0, -2000)
  await page.waitForTimeout(300)
  await page.mouse.wheel(0, 330)
  await label(page, 'Rider is told', 'Your auto is holding at the bay')
  await at(13.8)
})

// 7. Ops dashboard: demand, feeder proposal, daily brief
await scene('s7', async (page, go, at) => {
  await page.goto(`${WEB}/#/ops?station=maan`)
  // The demand map needs its tiles from tiles.openfreemap.org before the shot starts.
  await page.waitForTimeout(8000)
  go()
  await label(page, 'Maha Metro dashboard', 'Where riders really go after the station')
  await at(5.6)
  await page.mouse.move(700, 400)
  await page.mouse.wheel(0, 120)
  await label(page, 'Gemini', 'Drafts a feeder-bus proposal from demand')
  await at(9.3)
  await page.locator('.cr-brief').scrollIntoViewIfNeeded()
  await page.mouse.wheel(0, 260)
  await page.click('.cr-brief .ops-btn')
  await label(page, 'New · daily brief', 'One click: today, written for Maha Metro')
  await at(17.3)
})

// 8. Google stack + close
await scene('s8', async (page, go, at) => {
  await page.setContent(google)
  go()
  await at(26.9)
})

writeFileSync(`${out}/offsets${ONLY ? '-' + ONLY.join('-') : ''}.json`, JSON.stringify(offsets, null, 2))
await browser.close()
