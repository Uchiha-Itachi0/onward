/** Title cards for the demo video, as HTML rendered by Playwright. */
const base = `
<style>
  @import url('data:,');
  * { box-sizing: border-box; margin: 0; }
  body { width: 1280px; height: 720px; overflow: hidden; font-family: 'Inter', system-ui, sans-serif;
    background: radial-gradient(1200px 700px at 80% 120%, #3a1048 0%, #0b1030 55%, #070a20 100%); color: #fff; }
  .wrap { position: absolute; inset: 0; padding: 90px 110px; display: flex; flex-direction: column; justify-content: center; gap: 26px; }
  .l { opacity: 0; transform: translateY(18px); transition: opacity .7s, transform .7s; font-weight: 800; letter-spacing: -.02em; }
  .l.on { opacity: 1; transform: none; }
  .eyebrow { font: 600 22px ui-monospace, monospace; color: #f91c91; letter-spacing: .08em; text-transform: uppercase; }
  .big { font-size: 58px; line-height: 1.08; }
  .mid { font-size: 40px; line-height: 1.15; color: #c9cdf0; font-weight: 700; }
  .pink { color: #f91c91; }
  .logo { display: flex; align-items: center; gap: 22px; font-size: 96px; font-weight: 900; letter-spacing: -.04em; }
  .mark { width: 96px; height: 96px; border-radius: 24px; background: linear-gradient(135deg,#2b3a8f,#151c4f); display: grid; place-items: center; }
  .chip { display: inline-flex; align-items: center; gap: 12px; padding: 12px 22px; border-radius: 999px; background: rgb(255 255 255 / .08); font-size: 26px; font-weight: 700; }
  .g { background: linear-gradient(90deg,#4285f4,#9b72cb,#d96570); -webkit-background-clip: text; color: transparent; }
  ul { list-style: none; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 16px 28px; }
  li { opacity: 0; transform: translateY(14px); transition: .6s; padding: 18px 22px; border-radius: 18px; background: rgb(255 255 255 / .06); border: 1px solid rgb(255 255 255 / .1); }
  li.on { opacity: 1; transform: none; }
  li b { display: block; font-size: 26px; } li span { font-size: 19px; color: #aab0d8; }
</style>`
const mark = `<span class="mark"><svg width="58" height="58" viewBox="0 0 24 24" fill="none" stroke="#2bb8f0" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17h7a4 4 0 0 0 4-4V5"/><path d="M11 9l4-4 4 4"/><circle cx="5" cy="17" r="2" stroke="#f91c91"/></svg></span>`

export const hook = `${base}<div class="wrap">
  <div class="l eyebrow" data-t="0">08:40 · Maan metro station, Pune</div>
  <div class="l big" data-t="3.3">The metro: <span class="pink">fast, cool, cheap.</span></div>
  <div class="l big" data-t="6.7">The last 2 km: a crowd, ₹100 autos,<br>or a long walk in the sun.</div>
  <div class="l mid" data-t="15.4">That last mile is why Pune still drives to work.</div>
</div>
<div class="wrap" id="b" style="opacity:0;transition:opacity .8s;background:inherit">
  <div class="logo">${mark}onward</div>
  <div class="mid">Shared autos that wait for your train.</div>
  <div><span class="chip">Built on <span class="g">Google Gemini</span></span></div>
</div>
<script>
  const t0 = performance.now()
  const tick = () => { const s = (performance.now() - t0) / 1000
    document.querySelectorAll('[data-t]').forEach(e => { if (s >= +e.dataset.t) e.classList.add('on') })
    if (s >= 19.8) { document.getElementById('b').style.opacity = 1 }
    requestAnimationFrame(tick) }
  tick()
</script>`

export const google = `${base}<div class="wrap" style="gap:30px">
  <div class="eyebrow">Google in Onward</div>
  <div class="big">Gemini is the core, <span class="g">not a chatbot on top.</span></div>
  <ul>
    <li data-t="2.7"><b>Gemini Live API</b><span>Voice booking for riders · ride offers read to drivers</span></li>
    <li data-t="6.0"><b>Grounding with Google Maps</b><span>Finds the exact drop-off place</span></li>
    <li data-t="8.3"><b>Gemini text-to-speech</b><span>Bay announcements on the stand screen</span></li>
    <li data-t="10.5"><b>Gemini vision</b><span>Reads the driver's permit photo</span></li>
    <li data-t="12.0"><b>Structured outputs</b><span>Rider reports · daily brief · feeder-bus plan</span></li>
    <li data-t="15.7"><b>Plain-rules backup</b><span>Every feature keeps working offline</span></li>
  </ul>
</div>
<div class="wrap" id="b" style="opacity:0;transition:opacity .8s;background:inherit;align-items:center;text-align:center">
  <div class="logo">${mark}onward</div>
  <div class="mid">The last mile, solved together.</div>
  <div class="chip">Built solo · for Pune Metro · English · मराठी · हिंदी</div>
</div>
<script>
  const t0 = performance.now(); const END = +(new URLSearchParams(location.hash.slice(1)).get('end') || 21)
  const tick = () => { const s = (performance.now() - t0) / 1000
    document.querySelectorAll('[data-t]').forEach(e => { if (s >= +e.dataset.t) e.classList.add('on') })
    if (s >= END) document.getElementById('b').style.opacity = 1
    requestAnimationFrame(tick) }
  tick()
</script>`
