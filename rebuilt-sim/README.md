# Rebuilt Sim

**[Play Rebuilt Sim](https://svperlight-web.github.io/rebuilt-simulator/rebuilt-sim/)** · [Lightweight 2D mode](https://svperlight-web.github.io/rebuilt-simulator/rebuilt-sim/?lite)

A single-player browser practice prototype. Serve this folder with a static HTTP server such as `python3 -m http.server 3000` and visit http://localhost:3000/. WebGL 2 enables the 3D view. Devices without it automatically use a lightweight overhead view. Add ?lite to the URL to force 2D, or use the Settings button. For a self-contained build, run `python3 pack.py`. The result is written to ../shared/downloads/Rebuilt-Sim.html.

## First run

Swipe the carousel, click a card, or press the left and right arrows to select a team. The badges come from the supplied Fuel Lab team sheet. The main 3D preview rotates automatically and pauses during manual inspection. Settings lets you disable rotation, which starts off when reduced motion is requested. The lightweight mode keeps a static main image.

Inspect the intake, then start practice. Tap Shift to deploy the intake and start the rollers; tap it again to stow. Hold Space to shoot toward the blue hub. Options lets you switch alliance, select a camera and choose free practice or a 2:40 timed drill. Each hub awards one point to its own side. The timer uses simulation time and freezes when paused. Changing the clock or alliance resets the run. The clock is for practice and does not implement match phases. REC captures silent field video without the overlay on supported browsers. Click it again to save. Team 5000 uses two side intakes. The slider icon opens graphics, speed and aim controls.

| Action | Keyboard | Standard gamepad |
|---|---|---|
| Drive | WASD or arrows | Left stick |
| Rotate | Q / E | Right stick |
| Intake | Shift | Left trigger |
| Shoot | Space | Right trigger |
| Cycle cameras | C | Y |
| Reset | R | On-screen button |
| Pause | Escape | On-screen controls |

Touch devices have a drive pad and separate action buttons. Chase and Close chase use robot-relative controls. Close chase is a tighter rear view for watching the hopper, feeder and launcher. Broadcast, overhead and driver views use screen-relative controls. Desktop starts in Broadcast and phones start in Chase when 3D is available. Desktop gamepad detection may require a button press with the page focused.

## Simulation physics

Open **Settings → Simulation physics**. **Gameplay** uses Rapier field-ball collisions, CAD-based hopper space, physical pickup contact,
load-sensitive motor torque and launch from the modeled feeder and outlet.
**Detailed contacts** is the default and adds compliant foam, more hopper solver iterations and
flywheel-load variation. **Classic (lighter)** keeps the original lightweight
practice physics. Switching profiles restarts the current practice run.
The 3D card carousel, cameras, controls and field are the same in all profiles.

The new profiles are browser-native adaptations of Fuel Lab’s CadCove-inspired
physics. The field uses simplified collision shapes derived from its dimensions,
the drivetrain response is an approximation, and the internal feeder traversal
is guided; this is not a full CAD contact model or a hardware-validated simulator.
Hopper capacity in the new profiles follows the modeled space rather than a
fixed 12-ball cap. Fuel remains 150 mm in nominal diameter.

## Shot rate calibration

The garage lists each robot’s **burst target**, not a claim about match
performance. A rolling BPS readout during practice counts balls that actually
leave the shooter (not scoreboard updates). Feed congestion, spin-up, and
the end of a load can slow a real run. Simulated unobstructed release cadence
is checked by `node test-shot-rates.mjs` in Gameplay and Detailed.

Evidence levels differ. **9072 Asura** uses its [team-reported 10 BPS combined rate](https://www.chiefdelphi.com/t/team-9072-tigerbots-2026-cad-and-code-release/521421).
**5000 Icarus** uses 6 BPS within the [team’s early 4–8 BPS test range](https://www.chiefdelphi.com/t/frc-5000-hammerheads-2026-build-thread-open-alliance/507502/296).
**6800 Downpour** uses its [14 BPS indexer design target (p. 13)](https://www.chiefdelphi.com/uploads/short-url/aiIYU0Pv6kleLK5yW5mDDAaE2n9.pdf#page=13), not a measured match rate.
**1690 Kepler** uses a [community-reported reveal count](https://www.chiefdelphi.com/t/orbit-1690-2026-robot-reveal-kepler/515277/19), not an independently timed burst.
Other targets are provisional tuning estimates. Earlier prototypes and
different-season builds do not establish a Worlds robot’s shot rate.

## Scope

New garage, arena geometry, controls and fixed-step driving, pickup and shooting code. The project uses the supplied robot GLBs, the previously reviewed assembly loader, the supplied fabric mesh and net calculations. Team 4915 has an estimated hopper extension. Team 1425 and 4915 linkage endpoints are approximate. Clean is the default match style. Options → Match style → Event restores the grandstands, full score overlay and extra camera feeds. The browser remembers the selected style where storage is available. Broadcast shows the blue alliance on the left. The two extra end views use staggered updates on larger non-touch displays with Balanced or High graphics. The scoreboard shows your team, empty stations, fuel progress toward the 360 practice target and optional interval timing. The intervals are visual guides only. FE-2026.glb contains the optimized fixed assembly. See LICENSE-field-source.txt for provenance. No remote resources are needed by the packaged build.

The competition arena combines the FE-2026 CAD with custom carpet, nets, stands and lighting. The CAD supplies 360 neutral-zone balls, 24 per depot and 24 per outpost. The human player automatically aims at the alliance hub with variable accuracy after three seconds and then every 2.6–4.4 seconds. Options can disable automatic throws. Each throw draws one ball from the rack. Reset restores the supply. Solo practice adds eight preloads for the single active robot. The collision model approximates the CAD with simple shapes. The camera fades obstructing hardware. The fiducials are decorative and the nets are visual only. Robot movement uses a shared acceleration-limited holonomic model and a conservative collision footprint. It does not model individual module motors or wheel friction. Classic’s 12-ball limit, display stacks and assisted shot trajectory are practice conventions. The new modes use Rapier in the field and local hopper worlds at 120 Hz. A ball scores at the funnel throat. The same ball continues down an approximate internal ramp and through one of four CAD-aligned counter lanes. Lane guidance approximates the rollers and dividers. Balls inside the hub do not collide with each other. Contact coefficients are estimates. Spin, aerodynamic drag and detailed rim collisions are omitted. No official match rules, multiplayer, autonomous mode, climbing or hardware validation are included.

## Tests

Node 24 can run `node verify.mjs` for assembly tests and `node test-drive.mjs` for baseline pickup, scoring and driving checks. Run `node test-field-physics.mjs`, `node test-detailed-hopper.mjs` and `node test-physics-port.mjs` for the new engine and fleet checks. `node test-full-hopper.mjs` checks that packed hoppers feed and empty when open and closed. The viewer uses Three.js, Meshoptimizer and a DejaVu Sans subset. See included license files. The supplied robot assets retain their original ownership.

With Auto aim enabled, fixed-axis shooters rotate the chassis while the driver holds Shoot; turret robots aim each turret independently. Fuel leaves along the CAD outlet axis, including Limestone's rear-facing wide shooter. Disable Auto aim to fire in the robot's current shooter direction. In the 2D view, amber markers show the shooter directions and the white arrow still marks the drivetrain front.

Run `node test-hub-alignment.mjs` in this directory to exercise CAD outlet direction and scoring for all twelve robots in all three physics modes.

Wide shooters release irregular groups from different outlets, with mild per-ball changes in arc and direction. Single-outlet robots still fire one ball at a time. Grouped release meters individual pieces against the same estimated burst BPS targets.

Full-width drum, roller, and dumper shooters now load their throat lanes in parallel from the actual hopper pile, including while the intake is stowed. This maintains overlapping volleys under load instead of grouping only the preloaded fuel. Run `node test-full-hopper.mjs` to check steady throughput, grouped releases, and inventory on packed open and closed hoppers.

Gameplay and Detailed contacts now stage fuel inside the feeder, apply roller acceleration along each CAD-derived tunnel, and transfer the same ball to field physics only when its center crosses the moving shooter outlet. The 3D route follows animated hoods and turret pivots. The simplified Classic mode does not model internal transport.

The fleet's 27 feeder lanes use centerlines and compliant contact envelopes derived from the rendered CAD at its shooting pose. The hood moves into that pose before the throat admits fuel. The shape responds to tight spots through both roller load and the Rapier guide proxy, and returns to its unloaded shape outside the launcher. These are reduced collision proxies sampled at normal intake endpoints, not engineering validation for every contact at every moving pose.
