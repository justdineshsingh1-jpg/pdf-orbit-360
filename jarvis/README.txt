J.A.R.V.I.S. AGENT v3  (29 Nov 2026)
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

v3 CHANGES (tested with a live Gemini key, 29 Nov 2026)
- Fast models: gemini-3.1-flash-lite first (≈1-2 s for chat), overloaded models skipped automatically,
  slow replies raced against a backup model after 5 s. Retired gemini-2.5-flash removed.
- Web search falls back to Bing when Google search quota is used up.
- Natural JARVIS voice (Gemini neural TTS, voice "Charon"; change in Settings), phone voice as backup.
- Gemini ears: tap 🎙, speak, it stops when you pause and understands English/Hindi/Assamese.
- Test key now measures every model and keeps the fastest working ones.

v4 – JARVIS ANDROID APP (JARVIS.apk, package com.jarvis.agent)
- Sends by itself: WhatsApp (presses Send for you), SMS, phone calls, email – after a 5-second cancel countdown.
- Finds people in your phone contacts by name ("WhatsApp Rahul I'm on the way").
- Conversation mode: tap 🎙 once and keep talking; it listens again after every reply. Say "stop" or stay quiet to end.
SETUP: install JARVIS.apk (allow "install unknown apps"), open it, allow mic/contacts/SMS/phone/location,
⚙️ Settings > "Enable WhatsApp auto-send" > JARVIS Auto-Send > ON. For email: ⚙️ > Email sending > setup steps.

v5 (29 Nov 2026)
- JARVIS.apk no longer contains the accessibility service, so Play Protect lets it install.
- WhatsApp auto-press moved to the optional add-on JARVIS-AutoSend.apk (Play Protect in India blocks any
  downloaded app that uses Accessibility; install it via USB/adb, or pause Play Protect while installing).
- Modes: J.A.R.V.I.S. (male), F.R.I.D.A.Y. (female), DOST (desi buddy), DIDI (female, caring), EXECUTIVE. 30 voices.
- Languages: Auto, English, Hindi, Bhojpuri, Assamese, Bengali, Nepali, Maithili, Urdu, Odia, Punjabi, Gujarati,
  Marathi, Tamil, Telugu, Kannada, Malayalam, Hinglish. Say "talk in Bhojpuri" / "switch to Friday".
- 📎 Attach photos, camera, PDF, Word, Excel, CSV/text, audio – ask questions about them across the chat.
- Neural voice free tier is ~10 replies/day per voice model; then the phone voice takes over automatically.
