# Clear Harbor

Clear Harbor is a browser-based simulator for a twin-hull vessel that skims surface oil. It uses a schematic map of Dalian Bay Fishing Port.

**[Open the live simulator](https://clear-harbor-simulator.hansonwgaming.chatgpt.site/)**

## Run locally

The website is plain HTML, CSS, and JavaScript. It has no build step or package installation. Serve the `dist` folder with a static HTTP server.

```sh
python -m http.server 8000 --directory dist
```

Then open [http://localhost:8000](http://localhost:8000) in your browser.

## Try an area sweep

1. In **Route Planning**, choose **Area Sweep** and select a work zone. Leave **Random obstacles** enabled to see how navigation responds during a run.
2. Select **Review & Launch**, review the pre-launch checks, and confirm the launch.
3. In **Overview**, select **Focus on Run** to enlarge the active zone and inspect the vessel track, planned route, and obstacles. **LiDAR overlay** toggles the scan display.
4. Use **Return & Service** to return to the dock and complete the maintenance checklist. Open **Mission Report** to review the event log or export it as CSV.

Choose **Point to Point** to set your own start and destination. **Manual Control** lets you take the helm of the same simulated vessel.

## Source files

| Path | Purpose |
| --- | --- |
| `dist/index.html` | Console layout and controls |
| `dist/app.js` | Page navigation, mission controls, and telemetry |
| `dist/chart.js` | Harbor geometry, map rendering, and the focused view |
| `dist/simulation.js` | Mission state, sweep progression, simulated traffic, and docking |
| `dist/navigation.js` | Virtual LiDAR, occupancy grid, A* routing, and CPA/TCPA yielding |
| `dist/ui.css` and `dist/simulator.css` | Light theme and responsive layout |
| `dist/assets/` | Vessel image |
| `tests/simulation.test.cjs` | Navigation and mission regression tests |

## Run the tests

With Node.js 18 or newer installed, run the following from the repository root.

```sh
node --test tests/simulation.test.cjs
```

The simulator uses schematic distances and browser-generated sensor data. It is intended for demonstrating mission workflows and navigation behavior.
