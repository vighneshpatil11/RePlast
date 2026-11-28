# RePlast — Don't Throw It. Transform It.

RePlast is an AI-powered plastic waste management platform that identifies plastic waste from photos and suggests safe, practical reuse, recycling, and creative upcycling solutions.

---

## Features

- **AI Plastic Scanner**: Upload or capture a photo of a household plastic item to identify its likely polymer/resin code (`#1 PET`–`#7 Other`), confidence level, and recycling eligibility, along with tailored **Reuse**, **Create (Upcycle)**, and **Recycle** recommendations.
- **What Can I Make? (Multi-Item Studio)**: Upload 2–5 plastic items together to generate combined upcycling projects.
- **Unified AI Assistant (Text, Images & Two-Way Voice)**:
  - Chat seamlessly with conversation history (local guest storage or Firebase Firestore).
  - Attach images at any point in a conversation without resetting context.
  - **Two-Way Voice Conversations** powered by Sarvam AI Speech-to-Text and Text-to-Speech, supporting **English (`en-IN`)**, **Hindi (`hi-IN`)**, **Marathi (`mr-IN`)**, and **Auto-Detect**.
  - **Local Voice Stop Commands**: Say `"Stop listening"`, `"Stop"`, `"Turn off microphone"`, `"बंद करो"`, `"सुनना बंद करो"`, `"ऐकणे थांबवा"`, or `"बंद करा"` to stop listening immediately without sending a message to the AI.
- **Recycling Guide & Community Challenges**: Interactive `#1–#7` resin symbol reference, daily eco tips, Eco Points tracking, and plastic-diversion challenges.
- **Optional Cloud Sync**: Google Sign-In via Firebase Auth, with Firestore persistence for scans, saved projects, challenges, and conversation history.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Motion (`motion/react`)
- **Backend**: Node.js, Express 4, Multer (`memoryStorage` with magic-byte & size validation)
- **AI & Voice**:
  - **Sarvam AI**: Vision analysis, multi-turn chat (`glm5.3-flash`), Speech-to-Text (`saaras:v4`), and Text-to-Speech (`bulbul:v3`)
  - **Google Gemini** (`@google/genai`): Optional server-side DIY project illustration generation (`gemini-3.1-flash-lite-image`)
- **Auth & Database**: Firebase Auth, Cloud Firestore, Firebase Storage

---

## Project Structure

```text
├── server.ts                  # Express server, API routes, Multer upload & rate limiting
├── server/
│   ├── sarvam.ts              # Sarvam AI vision, chat, STT & TTS integrations + safety filters
│   └── illustrations.ts       # Gemini DIY illustration generator & disk cache
├── src/
│   ├── App.tsx                # App shell, routing, state & Firebase/localStorage sync
│   ├── components/            # UI screens (HomeDashboard, PlasticScanner, UnifiedAssistant, etc.)
│   ├── hooks/
│   │   ├── useMobileViewport.ts
│   │   └── useVoiceConversation.ts
│   ├── lib/
│   │   ├── firebase.ts        # Firebase Auth, Firestore & Storage helpers
│   │   ├── unifiedAssistantApi.ts
│   │   └── voiceLanguages.ts
│   ├── data/replastData.ts    # Curated projects, resin guide & challenges
│   └── types/replast.ts       # Shared TypeScript interfaces
├── firestore.rules            # Strict owner-only Firestore security rules
├── .env.example               # Required environment variables template
└── package.json
```

---

## Setup & Installation

### Prerequisites

- **Node.js** (v20+ recommended) and **npm**
- A **Sarvam AI** API key (`SARVAM_API_KEY`)
- *(Optional)* A **Google Gemini** API key (`GEMINI_API_KEY`) for AI-generated project illustrations

### 1. Clone the repository

```bash
git clone https://github.com/vighneshpatil11/RePlast.git
cd RePlast
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy `.env.example` to `.env` and fill in your server-side keys:

```bash
cp .env.example .env
```

```env
SARVAM_API_KEY=your_sarvam_api_key_here
GEMINI_API_KEY=your_optional_gemini_api_key_here
APP_URL=http://localhost:3000
PORT=3000
NODE_ENV=development
```

> **Security Note:** Never prefix `SARVAM_API_KEY` or `GEMINI_API_KEY` with `VITE_`. All AI and voice API requests are proxied through the Express backend so secrets are never exposed to the browser.

### 4. Run locally

```bash
# Start development server (Express + Vite middleware)
npm run dev
```

Open `http://localhost:3000` in your browser.

### Additional Scripts

```bash
npm run lint     # Run TypeScript type checks (tsc --noEmit)
npm run build    # Build production frontend bundle into dist/
npm start        # Run server in production mode (serve dist/)
```

---

## Screenshots

| Home Dashboard | AI Plastic Scanner | Unified Chat & Voice |
| :---: | :---: | :---: |
| *Add screenshot here* | *Add screenshot here* | *Add screenshot here* |

---

## Security

- `.env*` files are excluded from Git tracking via `.gitignore` (except `.env.example`).
- `SARVAM_API_KEY` and `GEMINI_API_KEY` are read exclusively on the Node.js server.
- [firestore.rules](firestore.rules) enforces authenticated, email-verified, owner-only access with strict field allowlists and size bounds.
