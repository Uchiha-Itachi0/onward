const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 900, height: 560 } });
  await p.setContent(`<body style="margin:0;background:#cfc7b8;display:grid;place-items:center;height:100vh;font-family:Georgia,serif">
  <div style="width:760px;padding:28px 36px;background:#f6f1e1;border:3px double #5b4a2a;transform:rotate(-2deg);box-shadow:0 12px 30px rgba(0,0,0,.35)">
   <div style="text-align:center;font-weight:bold;font-size:22px;letter-spacing:.06em">AUTO RICKSHAW PERMIT</div>
   <div style="text-align:center;font-size:14px;margin-bottom:6px">Contract carriage · Pune region · <b style="color:#b00">DEMO SAMPLE</b></div>
   <table style="width:100%;font-size:19px;border-collapse:collapse;margin-top:12px">
    <tr><td style="padding:6px 0;width:42%">Permit No.</td><td><b>PNA/AR/2023/18842</b></td></tr>
    <tr><td style="padding:6px 0">Holder</td><td><b>Ganesh Kale</b></td></tr>
    <tr><td style="padding:6px 0">Vehicle Registration No.</td><td><b style="font-family:monospace;font-size:24px">${process.argv[2] || 'MH 12 RT 4821'}</b></td></tr>
    <tr><td style="padding:6px 0">Type of vehicle</td><td>Three-wheeler, CNG</td></tr>
    <tr><td style="padding:6px 0">Valid from</td><td>01-04-2024</td></tr>
    <tr><td style="padding:6px 0">Valid up to</td><td><b>31-03-2027</b></td></tr>
   </table></div></body>`);
  await p.screenshot({ path: process.argv[3] || 'permit.jpg', type: 'jpeg', quality: 80 }); await b.close();
})();
