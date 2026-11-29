# Gravity Defied Web

**Gravity Defied** is a legendary mototrial racing mobile game. It was originally developed by Codebrew Software in 2004 for J2ME platform.

This is a web browser port of Gravity Defied, written in TypeScript using Vite as the build tool. The project includes all the features of the original game and runs directly in modern web browsers.

🎮 **Play online:**  
https://evgenyartemov.github.io/gravity-defied-improved-web/

![Preview](preview.gif)

## Controls

On a phone or tablet the game shows on-screen buttons: the arrows ride the bike and move through the menus, `OK` selects, and `Menu` / `Back` pauses or goes back.

With a keyboard:

| Key | Action |
|----|----|
| ↑ / ↓ | Accelerate / Brake |
| ← / → | Lean rider backward / forward |
| Enter | Select menu item |
| Escape | Pause game |

## Progress

Unlocked tracks and leagues, options and best times are stored in your browser (`localStorage`). The game saves them every time a track is finished and when the page is closed. Clearing the site data resets the game.

## About

This project is a browser-based port of the classic Gravity Defied game. It's built using:
- **TypeScript** - for type-safe code
- **JavaScript** - for runtime execution
- **Vite** - for fast development and building
- **HTML5 Canvas** - for rendering the game graphics

The project is based on the C++ & SDL2 port: [gravity_defied_cpp](https://github.com/rgimad/gravity_defied_cpp)

## Display

The canvas renders at the screen's device pixel ratio. The GASGAS-inspired bike and blue rider use textured, faceted artwork inspired by early PlayStation 2 motocross games. Separate body parts follow the simulated joints, the hands stay attached to the grips, and the wheels rotate independently. Flags remain vector artwork. High-resolution sprite atlases preserve detail on Retina displays. The original logo and splash artwork are retained. The Driver sprite and Bike sprite options switch between detailed textured artwork and the original simplified line graphics. On a large screen the bike and the track can look small: `Options > Zoom` controls the size of the game world. `Mobile (Auto)` (the default) gives a close-up phone-style view. `Whole track` fits the entire course with a stationary camera, so you can play while seeing the full layout. `0.25x`, `0.5x`, and `1x` to `4x` use fixed scales and follow the bike. Open Zoom in Options or directly in the pause menu to choose a view; your choice is saved. Menus and the race timer stay readable when zoomed out.

The woodland course uses textured, faceted terrain and scenery to match the retro bike. Easy tracks have sage pines and warm dirt, Medium tracks have autumn foliage and reddish earth, and Pro tracks have misty blue-green forests and grey rock. Distant forests scroll gently behind the course; Whole track keeps the composition stationary. Scenery placement stays the same when restarting or resizing. Perspective switches the trail depth ribbon, and Shadows controls the bike's ground shadow. The dark riding edge follows the existing collision surface; decorative rocks and trees add no obstacles.

World zoom stays the same on displays with fractional pixel ratios (for example 125% or 150% OS scaling). Extremely large screens may use a slightly reduced internal resolution to keep the game fast.

## Disclaimer

**This Project is not associated with Codebrew Software in any fashion. All rights to the original Gravity Defied, it's name, logotype, brand and all that stuff belong to Codebrew Software.**

## Getting Started

### Prerequisites

- Node.js (v18 or higher recommended)
- npm or yarn

### Installation

```bash
npm install
```

### Development

Start the development server:

```bash
npm run dev
```

The game will be available at `http://localhost:3000`

### Build

Build the project for production:

```bash
npm run build
```

The built files will be in the `dist` directory.

### GitHub Pages deployment

In the repository's **Settings > Pages > Build and deployment**, set **Source** to **GitHub Actions**.
The workflow in `.github/workflows/deploy.yml` builds and deploys the game on every push to `main`.
You can also run it manually from the **Actions** tab using **Deploy to GitHub Pages > Run workflow**.

The deployed URL is https://evgenyartemov.github.io/gravity-defied-improved-web/.
To build locally with the repository's Pages path, run `npm run build:gh-pages`.
Regular builds and the development server use `/`.
Deployment uses GitHub's built-in token; no additional secrets or `gh-pages` branch are needed.

### Preview

Preview the production build:

```bash
npm preview
```

## Project Structure

```
gravity-defied-web/
├── src/              # Source code
│   ├── app.ts       # Main application entry point
│   ├── main.ts      # Application initialization
│   └── ...          # Game logic, canvas rendering, physics, etc.
├── index.html       # HTML entry point
├── vite.config.ts   # Vite configuration
└── package.json     # Dependencies and scripts
```

## Technologies

- **TypeScript** - Type-safe JavaScript
- **Vite** - Next generation frontend tooling
- **HTML5 Canvas** - 2D graphics rendering
- **ESLint** - Code linting

## Topics

`gravity-defied` `game` `mototrial` `racing` `browser-game` `typescript` `vite` `canvas` `web-game` `retro-game` `j2me-port`

## Cheats and modding

The built-in cheat name, save editing and modding notes are in [HACKING.md](HACKING.md).

## License

This project is licensed under the GNU General Public License v2.0 (GPL-2.0). See [LICENSE.md](LICENSE.md) for the full license text.

## Contributing

Contributions are welcome! Feel free to open issues or submit pull requests.

## Contributors

<a href="https://github.com/yurkagon/gravity-defied-web/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=yurkagon/gravity-defied-web" alt="Contributors to Gravity Defied Web" />
</a>
