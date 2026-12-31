# Chiron Super Sport · Front and rear wheels

[Open the wheel inspector](https://mtsk-studio.github.io/3D-Models/#/chiron-wheel) · [Download front GLB](https://mtsk-studio.github.io/3D-Models/glb/chiron-wheel.glb) · [Download rear GLB](https://mtsk-studio.github.io/3D-Models/glb/chiron-wheel-rear.glb)

[Bugatti specifies](https://bugatti-newsroom.imgix.net/6673edce31d99cf64fc74087/211122_BU_Chiron%20Super%20Sport_ENG.pdf) different wheels at each axle. The front and rear share a five-spoke design. The rear has a wider barrel, a larger rim and a different brake assembly.

| Specification | Front left | Rear left |
| --- | --- | --- |
| Rim and offset | 10J × 20 ET55 | 13.5J × 21 ET71.5 |
| Tire | 285/30 ZR20 | 355/25 ZR21 |
| Nominal diameter | 679 mm | 710.9 mm |
| Brake disc | 420 mm | 400 mm |
| Service pistons | 8 | 6 |
| Separate mesh nodes | 1,160 | 1,234 |
| Triangles | 1,507,182 | 1,543,774 |
| File size | 55,571,708 bytes | 60,355,824 bytes |

The inspector loads **Front** and **Rear** together and keeps both ready. Switch axles without another model request. The download button follows your selection. Each GLB is complete on its own.

MTSK Studio built this independent, AI-assisted study in Blender. Drag to orbit, use the wheel or pinch to zoom, and right-drag to pan. In **Parts**, pick an assembly or search for a component. Double-click the model to isolate a visible piece. On touchscreens, tap a piece in Parts mode. Choose **Tire cutaway** to see the illustrative tire construction.

Use **Explode** on the full wheel to separate the bearing, rotor, brake hardware, rim, fasteners and tire layers along the axle. For a closer look, choose **Brake & hub** or **Tire**, then move the slider. The spacing is illustrative and some fasteners travel together. Return the slider to zero to reassemble the parts.

## Brake test

Choose a speed and brake pressure. **Apply brake** starts a timed stop. **Release brake** holds the current speed. The wheel floats in the viewer. No ground deformation is baked into the download.

Set a speed to hear synthesized tire contact and road noise. Braking adds pad friction that varies with speed and pressure. The speaker button mutes both sounds. The viewer has no engine audio.

Wheel RPM equals road speed in metres per second multiplied by 60 and divided by the nominal tire circumference. At 440 km/h the front wheel turns at about 3,438 RPM and the rear at 3,284 RPM. These are calculated speeds assuming no slip or tire growth. Bugatti’s [dynamometer report](https://newsroom.bugatti.com/press-releases/bugatti-chiron-super-sport-producing-1618-ps-on-the-dynamometer) describes more than 50 revolutions per second at 420 km/h.

Axle rotation follows elapsed time and distance, including during a stop. On supported GPUs, a simulated camera shutter blurs the rotating spokes and tread while keeping the caliper stationary. A display samples discrete frames, so the spokes can sometimes appear to slow or reverse.

The [manufacturer’s technical sheet](https://bugatti-newsroom.imgix.net/6673edce31d99cf64fc74087/211122_BU_Chiron%20Super%20Sport_ENG.pdf) gives full-pressure stop distances of 33, 124, 270 and 520 m from 100, 200, 300 and 400 km/h respectively. The viewer interpolates between those points and holds the endpoint deceleration above 400 km/h. Lower pressure scales the modeled deceleration proportionally. Elapsed times and partial-pressure results are simulated. There is no tire slip, heat or brake fade model. These values are for the visual demonstration only.

## Asset details

The viewer uses lossless compression and shares identical data between wheels on compatible browsers. Each library build checks that decompression restores every byte. Browsers without stream decompression load the full files.

Both GLBs embed lossless WebP textures. Use an importer with `EXT_texture_webp` support, such as Blender 5.2 or the library’s Three.js viewer. `KHR_materials_anisotropy` adds a directional sheen to the machined friction track where supported. The gallery caches the versioned wheel streams locally when browser storage permits.

The brake discs have a 2,048 px friction texture and 1,024 px normal and roughness maps. The machined faces use planar shading around the drill bevels. The viewer uses visibility maps baked from each assembly to keep the caliper’s shadow stationary and the spoke shadows moving with the wheel. The exact wear pattern and optical properties are artistic estimates.

Both wheels have separate animation clips. Each includes Roll, Steer, Brake, Index badge, Withdraw bolts, Remove badge, Remove wheel and Separate tire. Steer is centered at 0.5 seconds for inspection. Other clips start at their neutral setting. The rear GLB also includes a separate Parking brake clip. Each clip spans one second. The on-screen brake test uses the service brakes.

The rear study features a revised lower caliper shield, retaining hardware, machined spoke edges and molded sidewalls. Spoke profiles, hidden mechanical parts, connector locations and tire construction are visual estimates. Reinforcement cords are grouped into runs. The geometry is intended for visualization.

## Sources

[Bugatti](https://newsroom.bugatti.com/en/press-releases/shaped-by-speed-the-cutting-edge-technology-behind-worlds-fastest-and-most-luxurious-grand-tourisme) and [RM Sotheby’s](https://rmsothebys.com/auctions/mo24/lots/r0191-2023-bugatti-chiron-super-sport/) informed the wheel proportions and visible details. [Michelin](https://www.michelinman.com/auto/auto-tips-and-advice/tires-101/how-are-tires-made) informed the internal construction. The preview uses Poly Haven’s [Small Hangar 01](https://polyhaven.com/a/small_hangar_01) and [Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02) under [CC0](https://polyhaven.com/license).

Bugatti, EB and Michelin marks identify the modeled subject. No official affiliation or endorsement is implied. The library license covers the original modeling work and does not grant trademark rights.
