AWAIS QUOTEX BOT - LICENSED BUILD

APP MEIN KYA BEHTAR KIYA GAYA:
1) Screenshot candle extraction ko zyada tolerant banaya: ab 30 colored columns lazmi nahi; 8+ detected columns se 48-point estimated series banti hai.
2) Signal scoring mein recent candle momentum bhi add hai aur directional threshold thora balanced kiya hai. Mixed chart par WAIT ab bhi aa sakta hai.
3) Lifetime license activation screen add hai.
4) Owner ke liye admin.html key generator aur revoke tool add hai.
5) Cloudflare Worker backend + KV namespace template included hai.

IMPORTANT - LICENSE SERVER ABHI DEPLOY NAHI HUA:
Sirf GitHub Pages se secure license validation nahi hoti. Is ZIP mein backend code diya gaya hai, lekin owner ko apne Cloudflare account mein deploy karna hoga. Jab tak Worker URL license-config.js mein set nahi hota, app license gate par locked rahegi. Is liye pehle backend setup zaroor karein.

CLOUDFLARE SETUP (FREE PLAN AVAILABILITY/QUOTAS CHANGE HO SAKTE HAIN):
1. Cloudflare account banayein/login karein.
2. Workers & Pages mein naya Worker banayein; license-worker.js ka code paste/deploy karein.
3. KV mein LICENSES naam ka namespace banayein.
4. Worker Settings > Bindings mein KV Namespace binding add karein: Variable name LICENSES, namespace = banaya hua namespace.
5. wrangler.toml mein namespace ID replace karein agar Wrangler CLI use kar rahe hain.
6. Worker Settings > Variables and Secrets mein ADMIN_SECRET naam ka secret banayein aur lamba random secret set karein.
7. Worker URL copy karein, license-config.js mein PASTE_CLOUDFLARE_WORKER_URL_HERE replace karein.
8. GitHub repo mein tamam updated files upload/replace karein. license-worker.js aur wrangler.toml ko GitHub Pages root mein rakhna zaroori nahi, lekin rakh sakte hain. Worker ko alag deploy karna hai.
9. Admin page https://YOUR-GITHUB-PAGES-URL/admin.html open karein, Worker URL aur ADMIN_SECRET daalein, lifetime keys generate karein.
10. Customer ko sirf generated license key dein. ADMIN_SECRET kabhi customer ko na dein.

LICENSE POLICY:
- Lifetime; unlimited devices.
- Key ko /admin/revoke se deactivate kiya ja sakta hai.
- App open karte waqt internet se server verification hoti hai; server unavailable ho to fail-closed behavior ki wajah se app unlock nahi hogi.
- Unlimited devices ka matlab device cap nahi; key sharing ko yeh setup block nahi karta.
- Admin secret aur Worker control sirf owner ke paas rehna chahiye.

GITHUB PAGES UPDATE:
Extract ZIP karein aur app ke root mein index.html, app.js, license-config.js, manifest.json, sw.js, icon.svg aur admin.html upload karein. Existing files replace karein. GitHub Pages update hone ke baad browser mein refresh karein. Agar old version cached ho to Chrome site data clear karke reload karein.

SIGNAL DISCLAIMER:
Yeh screenshot pixel-based educational heuristic hai, Quotex ka live/official feed nahi. OTC candles broker-specific hoti hain. Screenshot crop, colors, zoom aur chart theme result ko affect karte hain. CALL/PUT signal prediction/guaranteed profit nahi. WAIT jab signals mixed hon to jaan-boojh kar show hota hai. Pehle demo par test karein.
