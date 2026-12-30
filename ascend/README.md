# ASCEND | Interactive traction elevator

[Ride ASCEND and configure a GLB](https://mtsk-studio.github.io/3D-Models/#/ascend) in a WebGL 2 browser. Click once to enable sound.

## Choose your building

Open **Floors** or press **F**. Enter 0–50 upper floors and 0–10 basement floors, choose a finish and press **Apply**. The lobby G is always included. Pick at least one other stop. Applying the layout returns the car to G and clears prior requests. **Default** fills in 4 above and 1 below. Press **Apply** to use those numbers.

| Upper | Basement | Stops | Range |
| ---: | ---: | ---: | --- |
| 1 | 0 | 2 | G through 1 |
| 4 | 1 | 6 | B, G and 1 through 4 |
| 50 | 10 | 61 | B10 through B1, G and 1 through 50 |

Open **↓ GLB** to confirm the active stops, vertical travel and finish. Download a complete installation, a shaft without furnished lobbies or the cabin alone. The filename includes the custom floor counts and finish. The gallery card downloads the six-stop model. The custom exports are built locally in your browser.

For eight or more stops, open **Choose floor** to queue destinations. You can enter B10, B3, G, 17 or any available label and press Enter. A single basement is B. For more than eight stops, **Panel → Zoom panel** enlarges the physical grid. **1×** cycles travel playback through 2×, 4× and 8× and back to normal. The speed setting affects the viewer's travel clock, leaving door timing and GLB animations unchanged.

## Try a ride

1. The lift starts at **G** with its doors open. Press **4** on the black panel to the right of the door. Use the **Panel** camera for a closer view. The illuminated ring confirms your request.
2. The doors close automatically after a short dwell. **C** requests early closure. **O** reopens the doors at a landing. During travel, the controller rejects door commands.
3. Switch to **Shaft** to follow the car, or **Drive** to watch the sheave and brakes. Drag to orbit and scroll to zoom. Use **Full shaft** for an overview. For tall installations the overview simplifies distant landings. GLB exports retain the full geometry. Changing cameras does not interrupt the trip.
4. Return to **Cabin** to ride. Press **V** for the rear window. Drag to look and use **W A S D** to walk through open doors. On touchscreens, steer by dragging and use the forward and back arrows.
5. At the top, select **B** in the cabin. While the car is still high, switch to **Landing**, choose **1 · Gallery** and click the down arrow on the wall. The car serves this call before continuing to the basement if there is sufficient braking distance. A late request stays queued.

The floor strip always sends cabin destinations. The landing selector moves only the observer. Switching to Cabin or Panel places the observer back inside. Select a view to reset its camera. **H** opens instructions, **U** hides or restores the interface, and **Esc** closes a panel or returns to the cabin. **B**, **G** and the numbered keys select available floors.

## System tests

Open the sliders icon at the upper right.

- **Doorway** — Start closing the doors and turn on **Block light curtain**. The doors reverse and hold. Clear the switch to resume. Standing in the threshold during a walk also blocks closure.
- **Payload** — With the doors fully open, raise the payload above 1,000 kg. The display warns of an overload, the doors stay open, and queued requests are retained. Reduce the load to continue. Changing payload is disabled during travel.
- **Direction** — Enter several stops. The controller groups destinations in the travel direction, defers opposing hall calls and passes a stop when there is insufficient remaining braking distance.
- **Cabin equipment** — The illuminated fan button runs the roof ventilator. The yellow bell tests the local alarm. Emergency lighting changes the illumination. These controls have no external connection.
- **Configuration** — Choose 2–61 stops and a Meridian, Industrial, Clinical or Weathered finish. A change rebuilds the model and restarts it at G. **Reset elevator** keeps the selected configuration.

## Files and reuse

| File | Contents |
| --- | --- |
| [Interactive viewer](https://mtsk-studio.github.io/3D-Models/#/ascend) | Simulator, first-person movement and all export options |
| [ascend.glb](https://mtsk-studio.github.io/3D-Models/glb/ascend.glb) | Default installation with six furnished lobbies and one looping trip from G to 2 and back |
| Ascend-Shaft.glb | Same mechanism, cabin and landing doors without the lobby rooms |
| Ascend-Cabin.glb | Car at local ground height with independent opening and closing clips |
| controller.mjs | Standalone dispatch logic, interlocks, sensory inputs, motion profile and telemetry |
| rig.mjs | Binds controller state to the named moving groups in a loaded Three.js model |

Use the **↓ GLB** menu to generate another configuration. The complete system and shaft start at G and include a trip to the second floor and back, or a shorter trip if fewer levels are available. For basement-only layouts the trip runs to the first basement and back. The standalone cabin starts at its local origin. Screens in GLB files carry a static ASCEND mark. Standalone glTF animation players can play the included sample clips. Input, live indicators, audio, procedural city scenery and dispatch logic are implemented in the HTML and source kit.

### Connect an imported elevator to a game

The source in this directory powers the interactive viewer and includes controller tests. The following example assumes a loaded Three.js GLTFLoader result named `gltf`. Keep the imported hierarchy intact. Do not play the baked clip while the live controller is writing the same transforms.

```js
import { elevator } from './controller.mjs'
import { bind } from './rig.mjs'

const root = gltf.scene.getObjectByName('ASCEND')
const {storeys: count, groundIndex, levels} = root.userData
const lift = elevator(count, (event, state) => console.log(event, levels[state.floor]), groundIndex)
const sync = bind(root, count)
sync(lift.s)
lift.call(levels.indexOf('2'))     // If this building has floor 2
lift.call(levels.indexOf('1'), 1)  // Up call if there is another stop above 1

function update(deltaSeconds, personInThreshold) {
  lift.s.occupant = personInThreshold
  sync(lift.tick(deltaSeconds))
}
```

Indices start at zero on the lowest storey and increase upward. The ground index equals the number of basements. Read the levels array from the ASCEND node to map user-facing labels to indices. Use `call(index, -1)` for a down call. Use `press('open')`, `press('close')`, `press('fan')`, `press('alarm')` and `setLoad(kg)` for equipment controls. A rejected command returns false. Use `s.beam` for an independent obstruction input. To render live displays or play audio in another project, adapt the included display, sound and input modules.

Units are metres, seconds and kilograms. The shaft origin is at the sill of the lowest stop. Ground height above the origin is 3.6 m times the basement count. Y is vertical, and the entrance faces negative Z. The cabin contains **RiderSocket**, **EyeSocket** and **CurtainSensor**. Attach a character to the moving car while riding, then detach at a level landing, preserving world position. Add the collision shapes and trigger volumes appropriate for your engine. The HTML uses geometric walk bounds and a threshold sensor.

### Motion model

The default six stops span 18 m at 3.6 m spacing. The car runs a jerk-limited profile with a maximum speed of 1.65 m/s, peak acceleration of 1.1 m/s² and half-second acceleration ramps. Stops have separate leveling, unlocking, opening, dwell, closing, locking and starting phases.

The 1:1 suspension runs over a 0.85 m radius traction sheave. Six fixed-path crowns join two variable-length rope banks. The car and counterweight travel equal distances in opposite directions. Sheave angle follows car displacement divided by radius. The electrical cable bend travels half the car displacement. Brake pads and door latches are driven by controller state. The model assumes taut, inextensible ropes and no slip.

The simulated empty car is 1,360 kg and the counterweight is 1,810 kg. Payload changes the estimated traction force and shaft power. Negative power indicates mechanical energy returned to the drive. The estimate includes a fixed running resistance and excludes motor losses, rotating inertia and rope mass. It does not represent metered electricity use.

This is a game and visualization asset. It uses a prescribed motion profile and simplified mechanics. It does not model component failure, rope stretch, emergency stopping distances or certified safety systems. Do not use the controller for physical machinery or safety training.
