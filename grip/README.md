# GRIP viewer source

From this directory, run `npm ci` and `npm run build` to regenerate [the standalone viewer](../public/interactive/grip.html). The gallery loads the checked-in bundle on demand. You can also open that file offline. Set the OUT environment variable to build to another path.

### Using the model

[Customize the hands](https://mtsk-studio.github.io/3D-Models/#/grip) or [download the default pair](https://github.com/mtsk-studio/3D-Models/raw/refs/heads/main/public/glb/grip.glb). Each arm has a 23-joint skin. Units are metres. Use **Export GLB** to save your selection locally. The full library includes 20 named clips with the configured rig. **Current clip** includes one animation, with an optional prop for object interactions. The pose options export a static rig. First-person framing, preview speed and display aids are viewer controls.

For an example of loading and playing these clips in Three.js, see [GripPlayer.js](GripPlayer.js). See [credits](CREDITS.md) for the original mesh and skin sources.

### Motion notes

GRIP 2.2 keeps the original joint and clip names. The thumb uses a continuous orientation from its base to its tip. The wave sweeps the raised forearm laterally. The box lift closes the fingers before the weight comes up, with separate placement for glove thickness and hand size.

### Source map

- **app.js** and **index.html** contain the viewer, timeline, editor and export dialog.
- **surface.js** assembles the isolated hand meshes, subdivisions, UVs and maps. Hand JSON coordinates use millimetres. The array in each faces entry contains four position indices followed by four UV indices.
- **rig.js** and **gear.js** construct the joint trees, materials and wearables. **atelier.js** supplies geometry and batching functions.
- **motions.js** samples the 20 loops. **handset.js** holds the phone grip and the shared timing for thumb contact and list motion. **gesture.js** provides coordinated finger timing, thumb opposition and locomotion. **interaction.js** handles key travel, typing and the ladder. **pads.json** holds local fingertip measurements for each shape and glove. **perspective.js** provides viewer-only arm continuations. **contacts.json** contains the calibrated grip angles per hand shape and glove for the can, cylinder, wheel and rung. Each array holds three thumb direction vectors flattened into nine values and four sets of cumulative finger flexion angles.
- **props.js** provides the demonstration objects. **output.js** bakes local transforms and writes standard binary glTF.
- **render.js** sets up lighting and orbit controls. **GripPlayer.js** is a small independent Three.js runtime helper for exported GLBs.

Only the isolated forearm and hand data needed by GRIP is included. See CREDITS.md and the notices for upstream asset and library sources.
