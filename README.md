# Clear Harbor

Clear Harbor is an oil spill response console for a twin-hull skimmer. It runs in the browser and uses a schematic map of Dalian Bay Fishing Port.

Open [this link](https://clear-harbor.hansonwgaming.chatgpt.site/#overview) to use the website.

## Run locally

The website is plain HTML, CSS, and JavaScript. It has no build step or package installation. Serve the `dist` folder with a static HTTP server.

```sh
python -m http.server 8000 --directory dist
```

Then open [http://localhost:8000](http://localhost:8000) in your browser.

## Try an area sweep

1. In **Route Planning**, choose **Area Sweep** and select a work zone. Obstacles can appear automatically during a run.
2. Select **Review & Launch**, review the pre-launch checks, and confirm the launch.
3. In **Overview**, select **Focus on Run** to enlarge the active zone and inspect the vessel track, planned route, and obstacles. **LiDAR overlay** toggles the scan display.
4. Use **Return & Service** to return to the dock and complete the maintenance checklist. Open **Mission Report** to review the event log or export it as CSV.

Choose **Point to Point** to set your own start and destination. **Manual Control** lets you take the helm of the same vessel.

## Source files

| Path | Purpose |
| --- | --- |
| `dist/index.html` | Console layout and controls |
| `dist/app.js` | Page navigation, mission controls, and telemetry |
| `dist/chart.js` | Harbor geometry, map rendering, and the focused view |
| `dist/mission.js` | Mission state, sweep progression, crossing traffic, and docking |
| `dist/navigation.js` | Virtual LiDAR, occupancy grid, A* routing, and CPA/TCPA yielding |
| `dist/ui.css` and `dist/console.css` | Light theme and responsive layout |
| `dist/assets/` | Vessel image |
| `tests/mission.test.cjs` | Navigation and mission regression tests |

## Run the tests

With Node.js 18 or newer installed, run the following from the repository root.

```sh
node --test tests/mission.test.cjs
```

The console uses schematic distances and browser-generated sensor data to demonstrate mission workflows and navigation behavior.
