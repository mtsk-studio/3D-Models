# Chiron Super Sport · Front-left wheel

[Open the interactive wheel](https://mtsk-studio.github.io/3D-Models/#/chiron-wheel) · [Download the GLB](https://mtsk-studio.github.io/3D-Models/glb/chiron-wheel.glb)

MTSK Studio built this independent, AI-assisted study in Blender. Drag to orbit, use the wheel or pinch to zoom, and right-drag to pan. In **Parts**, pick an assembly or search for a component. Double-click the model to isolate a visible piece. On touchscreens, tap a piece in Parts mode. Choose **Tire cutaway** to see the illustrative tire construction.

## Brake test

Choose a speed and brake pressure. **Apply brake** starts a timed stop. **Release brake** holds the current speed. The wheel floats in the viewer. No ground deformation is baked into the download.

Speed is road-equivalent. The wheel RPM readout uses a nominal diameter of 679 mm and assumes no slip or tire growth. At 440 km/h the front wheel turns at about 3,438 RPM.

The [manufacturer’s technical sheet](https://bugatti-newsroom.imgix.net/6673edce31d99cf64fc74087/211122_BU_Chiron%20Super%20Sport_ENG.pdf) gives full-pressure stop distances of 33, 124, 270 and 520 m from 100, 200, 300 and 400 km/h respectively. The viewer interpolates between those points and holds the endpoint deceleration above 400 km/h. Lower pressure scales the modeled deceleration proportionally. Elapsed times and partial-pressure results are simulated. There is no tire slip, heat or brake fade model. These values are for the visual demonstration only.

## Asset details

- GLB 2.0 with embedded textures. The original 74,415,576-byte export was reduced to 64,707,172 bytes by removing unused tangent data. The geometry and animations are unchanged.
- 1,160 separately named mesh nodes, 1,507,182 triangles, 44 embedded images and eight attachment markers. The tread is continuous, and reinforcement filaments are grouped into runs. Hidden mechanical details, fastener placements and tire layers are visual estimates.
- The eight clips are Roll, Steer, Brake, Index badge, Withdraw bolts, Remove badge, Remove wheel and Separate tire. Each spans one second. Steer is centered at 0.5. Other clips start at their neutral setting. The timing and brake controls run in the web viewer.
- The model uses meters, with Y up and Z outboard. The origin is at the nominal ground level, with the spindle 339.5 mm above it. A front-right installation needs the correct handed hardware and tire orientation. The 355/25 ZR21 rear fitment requires a separate model.

## Sources

[Bugatti](https://newsroom.bugatti.com/en/press-releases/shaped-by-speed-the-cutting-edge-technology-behind-worlds-fastest-and-most-luxurious-grand-tourisme) and [RM Sotheby’s](https://rmsothebys.com/auctions/mo24/lots/r0191-2023-bugatti-chiron-super-sport/) informed the wheel proportions and visible details. [Michelin](https://www.michelinman.com/auto/auto-tips-and-advice/tires-101/how-are-tires-made) informed the internal construction. The preview uses Poly Haven’s [Small Hangar 01](https://polyhaven.com/a/small_hangar_01) and [Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02) under [CC0](https://polyhaven.com/license).

Bugatti, EB and Michelin marks identify the modeled subject. No official affiliation or endorsement is implied. The library license covers the original modeling work and does not grant trademark rights.
