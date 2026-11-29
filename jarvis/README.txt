J.A.R.V.I.S. AGENT v2.1  (29 Nov 2026)
====================================
A real tool-using agent: it plans, runs several tools in a row, and answers with sources.

WHAT IT CAN DO
- Live web search (Google grounding) with source links; reads any web page you name
- Sees photos (camera button) – read a bill, a meter, a document, a site photo
- Weather + 3-day forecast (your GPS or any city), your location/address
- Long-term memory (learns facts about you), contacts book
- Reminders (one-off / daily / weekly), timers, to-do tasks, daily morning briefing
- WhatsApp / SMS / call / email: drafts an approval card, nothing is sent until you tap Send
- Opens apps, links, YouTube searches and Google Maps directions
- Exact calculator, device battery/network status
- Voice in (English, Hindi, Assamese…) and voice out (pick voice, speed, pitch), hands-free mode
- Model ladder with automatic failover; export/import your data

SETUP (2 min)
1. Get a free Gemini API key: https://aistudio.google.com/apikey
   (The key in your OLD Jarvis zip was exposed – delete it there and make a new one.)
2. Open JARVIS > ⚙️ Settings > paste key > Save. The key stays only on your phone.

HOW TO RUN – pick one
A) Your existing APK (no rebuild): copy this index.html over
   /storage/emulated/0/Documents/Jarvis/index.html and start server.py as before.
   The APK bridge (mic, WhatsApp, email, alarms, open apps) is used automatically.
B) Phone browser / installable app: host this folder on any https site
   (GitHub Pages, Vercel, Netlify), open it in Chrome > ⋮ > Add to Home screen.

LIMITS
- Reminders fire reliably in the APK (Android alarms). In browser mode they fire
  while JARVIS is open or recently used.
- It cannot press Send inside WhatsApp for you – Android requires your tap.

v2.1 CHANGES
- No more endless "Thinking": every model call times out (45 s) and shows the real error.
- Settings > "Test key & pick models": checks your key with Google and auto-selects models it can use.
- Voice: clearer mic errors, sends what it heard even if Chrome ends early, tap mic while thinking = stop.
- ON-DEVICE AI (offline, private): Settings > AI engine. Download Gemma 4 E2B (2.0 GB) once over Wi-Fi,
  or pick a .litertlm web model file. Runs on the phone GPU via Google LiteRT-LM (needs Chrome with WebGPU).
  Edge Gallery's own downloaded models are locked inside that app by Android, so JARVIS keeps its own copy.
