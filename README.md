# OOTD — AI Virtual Fitting Room & Stylist

<div align="center">
  <h3>See Any Outfit On You Before You Buy.</h3>
  <p>Photorealistic, maskless virtual try-on powered by <strong>FASHN VTON 1.5</strong> with an integrated <strong>AI Fashion Stylist ("Aura")</strong> and personal Wardrobe archives.</p>
</div>

---

## 🌐 Live Deployment

- **Production URL**: [https://frontend-murex-three-37.vercel.app](https://frontend-murex-three-37.vercel.app)
- **Frontend & Stylist Serverless API**: Vercel (`frontend/vercel.json` + `frontend/api/stylist/chat.js`)
- **Auth & Wardrobe Database**: [Supabase Cloud](https://supabase.com) (PostgreSQL + Row-Level Security + Supabase Auth, with local SQLite fallback)
- **Virtual Try-On Inference**: Local GPU model server (`fashn-vton-1.5/web/server.py`)

---

## 🌟 Overview

**OOTD** is a full-stack, local-first virtual fitting room application. Users sign in, upload a photo of themselves and any garment (or paste an online store product URL), and the on-device diffusion model synthesizes a photorealistic preview of them wearing the outfit.

Alongside virtual try-on, **Aura**, the built-in AI Stylist powered by Google Gemini (proxied securely on the server side—no client-side API keys required), evaluates the fit, assigns a 10-point score, renders structured styling tips, and answers follow-up questions in both a floating drawer and a dedicated Stylist workspace.

---

## ✨ Features

- **👗 Maskless Virtual Try-On (`Studio`)**:
  - Direct pixel-space neural diffusion (MMDiT architecture).
  - Preserves pose, body proportions, lighting, and hair contours without manual masking.
  - Supports **Tops**, **Bottoms**, and **One-pieces / Dresses**.
  - Supports both **model photos** and **flat-lay/catalog shots** across 10, 20, 30, and 50 diffusion steps.
  - Built-in sample photos and `sessionStorage` recovery for the latest generated look.

- **🪞 Side-by-Side Outfit Comparison**:
  - Tracks try-on history within the current Studio session (`history`) and lets users toggle **Compare looks** to compare multiple outfits side by side.

- **🔗 Link-to-Try-On (E-Commerce URL Fetch)**:
  - Paste a product page URL (or direct image URL) and `/api/fetch-garment` extracts high-resolution garment images for immediate try-on while preserving the original `product_url` when saving the look.

- **⏱️ Hardware-Calibrated Progress**:
  - Live progress feedback with user-friendly stage transitions (`Fitting your outfit…` → `Adding final touches…`) calibrated to GPU inference timings.

- **🎨 Server-Proxied AI Stylist ("Aura")**:
  - Available both as a floating drawer (`StylistChat.jsx`) and a full-screen workspace (`StylistPage.jsx`).
  - Automatic 10-point rating and structured bullet-point critique (`StylistFeedback.jsx`) after try-on generation.
  - Multimodal chat endpoints (`/api/stylist/chat` via Vercel serverless function `frontend/api/stylist/chat.js` or local `server.py`), authenticated via Bearer token and backed by server-side `GEMINI_API_KEY`.

- **🔐 Authentication & Gated Access**:
  - `/studio` and `/profile` require an active session; unauthenticated visitors are redirected to `/login` and returned to their intended page after signing in.
  - Supports **Email/Password** and **Google OAuth** via Supabase Auth, plus an optional local Python/SQLite authentication mode (`VITE_AUTH_MODE=local` / `OOTD_AUTH_MODE=local`).
  - Backend model/stylist routes (`/api/tryon`, `/api/fetch-garment`, `/api/stylist/chat`) also enforce Bearer token verification.

- **🗂️ Profile & Wardrobe Archives (`/profile`)**:
  - Displays saved look count and average AI style score.
  - Filter saved try-ons by category (`All Looks`, `Tops`, `Bottoms`, `One-pieces`) or organize them into custom client-side **Collections**.
  - Inspect looks in a detail modal with stylist feedback, original product link (`View original product`), HD PNG download, and look deletion.

- **🔒 Local GPU Inference & Hybrid Vercel Bridge**:
  - Photos and garments are processed privately on your local GPU by `server.py`.
  - When visiting the deployed Vercel origin (`https://frontend-murex-three-37.vercel.app`) without a custom `VITE_API_URL`, [`frontend/src/api.js`](frontend/src/api.js) automatically routes `/api/tryon` and `/api/fetch-garment` to your local GPU server on `http://127.0.0.1:7860` (with Private Network Access CORS headers enabled in `server.py`), while `/api/stylist/chat` runs on Vercel's serverless API.

---

## 🏗️ Architecture & Stack

```text
OOTD-Model/
├── .env.example                        # Environment variable template (never commit .env)
├── supabase_schema.sql                 # PostgreSQL schema, RLS policies & auth trigger
├── fashn-vton-1.5/                     # Deep Learning Model & Python Backend
│   ├── src/fashn_vton/                 # Virtual Try-On Pipeline
│   │   ├── pipeline.py                 # TryOnPipeline inference engine
│   │   ├── tryon_mmdit.py              # MMDiT diffusion model
│   │   ├── dwpose/                     # Whole-body keypoint detector
│   │   └── preprocessing/              # Human parsing & agnostic synthesis
│   ├── scripts/download_weights.py     # Model weights downloader
│   ├── web/
│   │   ├── server.py                   # Python HTTP server, model API & SPA host (port 7860)
│   │   ├── background_windows.py       # Optional Windows background supervisor for port 7860
│   │   └── db.py                       # Supabase client + local SQLite fallback & session auth
│   └── weights/                        # Local model checkpoints (gitignored)
└── frontend/                           # React + Vite Application
    ├── api/stylist/
    │   └── chat.js                     # Vercel serverless Gemini stylist endpoint
    ├── src/
    │   ├── App.jsx                     # SPA router (Home, Studio, Stylist, Auth, Profile)
    │   ├── AuthPage.jsx                # Email/Password & Google OAuth Sign In / Sign Up
    │   ├── ProfilePage.jsx             # Wardrobe archives, collections, stats & detail modal
    │   ├── StylistPage.jsx             # Dedicated AI Stylist view
    │   ├── StylistChat.jsx             # Floating AI Stylist drawer
    │   ├── StylistFeedback.jsx         # Structured rating & bullet-point renderer
    │   ├── api.js                      # Auth header injection & local GPU / remote API routing
    │   ├── supabaseClient.js           # Supabase browser client & local auth mode switch
    │   ├── supabaseDefaults.js         # Public Supabase URL & publishable anon key
    │   └── styles.css                  # Neo-brutalist design system
    ├── vercel.json                     # Vercel SPA rewrite (preserves /api/* serverless routes)
    └── dist/                           # Production build served by Python server (gitignored)
```

### Technology Stack
- **Frontend**: React 19, Vite 8, Lucide React, Canvas Confetti (`pnpm`).
- **Backend / Model Server**: Python 3.10+ stdlib `http.server` + Pillow (`server.py`).
- **Computer Vision & Diffusion**: PyTorch, Torchvision, ONNX Runtime GPU, DWPose, FASHN Human Parser.
- **Database & Auth**: Supabase (`@supabase/supabase-js`, `supabase` Python SDK, PostgreSQL + RLS) with local SQLite (`ootd.db`) + PBKDF2 fallback.
- **AI Stylist**: Google Gemini API (`gemini-flash-lite-latest`, `gemini-flash-latest`) called strictly from server-side endpoints.

---

## 🚀 Getting Started

### 1. Prerequisites
- **Python**: 3.10 or higher
- **Node.js**: 18.x or higher + **`pnpm`**
- **GPU (Recommended)**: NVIDIA GPU with CUDA support (e.g., RTX 3050 4 GB VRAM or higher)

### 2. Environment Setup

#### Configure Environment Variables:
Copy `.env.example` to `.env` in the repository root and fill in your values (do **not** commit `.env` or `frontend/.env*`):

| Variable | Where Used | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Root `.env` / Vercel Env | Required on the server (`server.py` & `frontend/api/stylist/chat.js`) for Aura Stylist chat & critiques |
| `VITE_SUPABASE_URL` | Root `.env` / Vercel / `frontend/.env.local` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Root `.env` / Vercel / `frontend/.env.local` | Supabase public/publishable anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Root `.env` (server only) | Optional Supabase service role key for `db.py` |
| `OOTD_AUTH_MODE` | Root `.env` | Set to `local` to force SQLite auth & wardrobe on `server.py` |
| `VITE_AUTH_MODE` | `frontend/.env.local` / Vercel | Set to `local` to use Python/SQLite auth instead of Supabase |
| `VITE_API_URL` | `frontend/.env.local` / Vercel | Optional HTTPS URL of a remotely hosted Python API (leave blank locally or when using local GPU fallback) |

#### Setup Python Model Backend:
```powershell
cd fashn-vton-1.5
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e .
```

#### Download Model Weights:
Ensure the weights are downloaded into `fashn-vton-1.5/weights`:
```powershell
python scripts/download_weights.py --weights-dir ./weights
```

#### Setup & Build Frontend:
```powershell
cd ..\frontend
pnpm install
pnpm build
```

#### Database Setup (Supabase):
If using Supabase Cloud, execute [`supabase_schema.sql`](supabase_schema.sql) in the **Supabase SQL Editor** to configure `public.profiles`, `public.saved_looks` (including `product_url`), Row-Level Security policies, and the signup profile trigger. Also add your deployment URLs to **Authentication → URL Configuration** (`Site URL` and `Redirect URLs`) for Google OAuth redirects.

---

## 💻 Running the Model Server & App

### Unified Local Server (Model + API + Built Frontend)
From the repository root (`d:\OOTD-Model`):

```powershell
.\fashn-vton-1.5\.venv\Scripts\python.exe .\fashn-vton-1.5\web\server.py
```

Open **`http://localhost:7860`** in your browser.  
*(Optional: pass a custom port as the first argument, e.g., `python .\fashn-vton-1.5\web\server.py 8000`.)*

On Windows, if you want a background supervisor that keeps port `7860` running automatically (logs to `%LOCALAPPDATA%\OOTD\gpu-server.log`), run:
```powershell
.\fashn-vton-1.5\.venv\Scripts\python.exe .\fashn-vton-1.5\web\background_windows.py
```

### Frontend Dev Server (Hot Reload)
While keeping the Python model server running on port `7860`:
```powershell
cd frontend
pnpm dev
```
Open **`http://localhost:5173`** (`vite.config.js` proxies `/api/*` requests to `http://127.0.0.1:7860`).

### Hosted Vercel Frontend + Local GPU / Remote Backend
- **With your local GPU on the same PC**: Run `server.py` on port `7860` and open the Vercel production URL. [`frontend/src/api.js`](frontend/src/api.js) automatically sends `/api/tryon` and `/api/fetch-garment` to `http://127.0.0.1:7860` (allow Local Network Access in your browser if prompted).
- **With a remote GPU server**: Expose port `7860` over HTTPS via a reverse proxy or tunnel, set `VITE_API_URL` in the Vercel build environment to that HTTPS origin, and redeploy.
- Ensure `GEMINI_API_KEY` is configured in Vercel Environment Variables so `/api/stylist/chat` works in production.

---

## ⚡ Inference Presets & Hardware Benchmarks

Tested on **NVIDIA GeForce RTX 3050 Laptop GPU (4 GB VRAM)**:

| Preset | Diffusion Steps | Avg. Duration | Best For |
| :--- | :---: | :---: | :--- |
| **Fast** | 10 steps | ~34s | Quick draft preview |
| **Standard** | 20 steps | ~61s | Recommended balance of speed & quality |
| **High Quality** | 30 steps | ~88s | Crisp textures, sharp logos, and creases |
| **Ultra HD** | 50 steps | ~142s | Maximum detail output |

---

## 🛡️ License

This project incorporates the [FASHN VTON v1.5](https://fashn.ai) pipeline under the Apache 2.0 License.
Frontend application, UI, and custom integrations copyright (c) 2026.
