# NEON TRAFFIC DODGER

A polished, full-featured 2D top-down arcade highway game built with **HTML5 Canvas**, **CSS3**, **Vanilla JavaScript (ES6 modules)**, **Web Audio API**, and **localStorage** — with zero external libraries, images, or build tools.

## Features

- **4-Lane Neon Highway**: Glowing borders, animated dashed dividers, ambient side lighting, and crisp HiDPI Canvas rendering.
- **Responsive Neon Cyan Player Car**: Smooth lane-switching with slight chassis banking, headlights, cyan plasma exhaust trail, and nitro afterburner flames.
- **Dense Fair Traffic & Near-Miss Combos**: Randomized magenta (`#ff007f`), orange (`#ff9900`), and violet (`#c84bff`) enemy cars spawn in intense multi-car waves while always keeping at least one lane passable. Close dodges trigger near-miss combos for bonus score and coins!
- **Coins & Neon Garage Shop**: Collect spinning golden coin streams on the highway (doubled during Nitro boost!), then spend coins in the **GARAGE** to unlock **4 unique neon cars** (*Cyan Pulse*, *Crimson Phantom*, *Solar Viper*, *Apex Nova*) and upgrade **Top Speed**, **Nitro Tank**, **Coin Magnet**, and **Energy Shield** charges.
- **Dynamic Progression & Speedometer**: Live `KM/H` readout, escalating traffic speed/density every 100 points, and persistent high score, coin wallet, unlocked cars, and upgrades in `localStorage`.
- **Nitro Boost & Fuel System**: Hold `Space` (or the on-screen `NITRO` button) to boost speed and double your score multiplier while draining the fuel meter. Collect glowing green energy orbs (`#39ff14`) to restore fuel and earn `+50` bonus points.
- **Procedural Web Audio SFX**: Synthesized lane-switch swoosh, fuel chime, nitro ignition & hum, tier-up blip, and layered crash explosion with mute/unmute toggle (`M` key or button).
- **Persistent High Scores**: Best score and mute preference are saved automatically in `localStorage`.
- **Desktop & Mobile Ready**: Full keyboard support, responsive viewport sizing, and touch controls on mobile/narrow viewports.

## Controls

| Action | Keyboard | Touch / Mobile |
| :--- | :--- | :--- |
| Switch Left / Right | `←` / `→` or `A` / `D` | Left / Right buttons |
| Nitro Boost (2× Score) | Hold `Space` | Hold `NITRO` button |
| Restart (on Game Over) | `R` | `RESTART` button |
| Mute / Unmute Audio | `M` | Speaker icon |

## Project Structure

```text
.
├── .nojekyll
├── index.html
├── README.md
├── css/
│   └── style.css
└── js/
    ├── audio.js
    ├── collision.js
    ├── main.js
    ├── player.js
    ├── shop.js
    └── traffic.js
```

## Running Locally

Because the game uses ES6 modules (`type="module"`), serve the project over HTTP rather than opening `index.html` directly via `file://`.

### Option 1: VS Code Live Server
1. Open this folder in VS Code.
2. Right-click `index.html` and choose **Open with Live Server**.

### Option 2: Python HTTP Server
```bash
python -m http.server 8080
```
Then visit `http://localhost:8080`.

### Option 3: Node.js (`serve`)
```bash
npx serve .
```
Then open the printed local URL in your browser.

## Deploying to GitHub Pages

1. Create a new GitHub repository and push all files in this folder to the `main` branch (keeping `index.html` and `.nojekyll` at the repository root).
2. In your repository on GitHub, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **Deploy from a branch**.
4. Choose branch **`main`** and folder **`/ (root)`**, then click **Save**.
5. After a minute or two, your game will be live at `https://<your-username>.github.io/<your-repo-name>/`.

## Tech Stack

- HTML5 Canvas 2D
- CSS3
- Vanilla JavaScript (ES6 Modules)
- Web Audio API
- `localStorage`
