# SafeWay — Real-Time Safe Route Navigation Platform

SafeWay is a cross-platform safety-first route navigation web application built with **React**, **TypeScript**, **Google Maps Platform**, **Firebase**, and **Google Cloud Run**.

## Features
- **Safety-Scored Routing:** Evaluates and compares routes with safety metrics using Google Maps Routes & Places APIs.
- **Live GPS Tracking:** Real-time location tracking along your active route (plus a Walk Simulation mode for testing).
- **Safe Havens Discovery:** Highlights nearby verified safe spots (hospitals, police stations, 24/7 hubs) on a dark-mode map.
- **One-Tap SOS Alerts:** Instant emergency alert modal and quick-access safety actions.
- **Cross-Platform & PWA-Ready:** Responsive design optimized for Android, iOS, and Windows browsers.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, `@vis.gl/react-google-maps`
- **Maps & Location:** Google Maps JavaScript API, Places API, Routes API
- **Backend & Hosting:** Node.js, Express, Google Cloud Run
- **Auth & Database:** Firebase Authentication (Google Sign-In), Cloud Firestore

## Getting Started
```bash
npm install
npm run build
npm start
```
