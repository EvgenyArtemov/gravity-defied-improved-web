# Retro bike and rider artwork

Generated with the built-in ImageGen tool from the user-approved PS2-inspired
GASGAS concept. These are original generated assets, not extracted game artwork.
The source PNGs retain transparency and are consumed directly without destructive
cropping or resampling. `RetroArtwork.ts` reads alpha bounds once at startup and
attaches each region to the existing simulation joints.

The style brief is a faceted, low-poly early-2000s console model with diffuse
textures and baked upper-left lighting: dusty red/off-white plastics, worn silver
metal, blue/white fabric, off-white armored boots, and dark gloves. Keep a strict
side view, natural standing trials posture, and a slim seatless GASGAS silhouette.
No cartoon outlines, photorealism, modern glossy materials, or scene backgrounds.

## Rider prompt / layout

Produce a transparent 4-column, 2-row modular skeletal sprite atlas. Place one
isolated cutout per equal cell with margins, no labels or grid. Top row: torso
(hip left, shoulder right), thigh (knee left, hip right), shin (ankle left, knee
right), upper arm (shoulder left, elbow right). Bottom row: forearm (elbow left,
wrist right), upright right-facing helmet with short peak and goggles, upright
armored right-facing boot, glove wrapped around an invisible grip. Segment axes
are approximately horizontal; joint anchors are calibrated in code rather than
stretching the alpha bounds. Preserve the approved concept's colors, fabric
panels, faceted folds, buckles, and weathered textures.

## Bike prompt / layout

Produce a transparent 2-column, 2-row atlas with isolated side-view cutouts and
no labels or grid. Top left: slim red/white GASGAS chassis, exposed engine,
exhaust, skid plate, swingarm, and raised rear mudguard; omit wheels, fork,
handlebars, rider, and front mudguard. Rear axle near 15% x / 71% y of its cell.
Top right: front wheel with large rim, narrow knobby tire and crossed wire spokes.
Bottom left: rear wheel with smaller rim, tall knobby tire, spokes and sprocket.
Bottom right: slim curved red front mudguard. Leave the background and gaps
between spokes transparent. Match the approved low-poly textured concept.

## Rendering

The generated atlas dimensions need not divide evenly into their grid. Pixel
bounds must be rounded before reading alpha. Near/far sleeves share geometry;
a darker far-side atlas is cached at load time. Bike controls and forks remain
joint-driven vector geometry. The front mudguard uses its calibrated arc centre as the axle pivot. Boots
rotate toward the knee around the ball of the sole on the footpeg, with the
rendered ankle and shin sharing that transform. The handlebar is outlined above
the number plate so the riser and grip connections remain visible. Physics,
collision radii, save data, and the simplified line-rendering options are unchanged.

## Front plate

`front-plate.png` was generated with the built-in ImageGen tool, using the bike
atlas as its material reference. Prompt: one isolated upright narrow trapezoidal
GASGAS-style front plate, worn off-white plastic, muted red rectangular insert,
subtle dirty diffuse texture, small low-poly bevels and upper-left baked light;
transparent background, no numbers, letters, forks, clamps, handlebars, or other
bike parts. The runtime clips the material to a narrow upright board in the steering-head
coordinate system. Controls and the plate use the rigid frame joints; suspension
changes only the fork extension and wheel position. The rear wheel diffuse
texture is reprojected once onto concentric hub, rim, and tire circles so its
painted eccentricity does not produce wobble during rotation.


## Wheel geometry and layering

The rear tire retains the generated rubber texture. Its rim, crossed spokes,
sprocket, and hub are built as concentric geometry and baked into the wheel
cache at load time, so rotation cannot reveal an eccentric painted axle. A
separate swingarm follows the actual rear suspension axle; its baked-in source
counterpart is masked out. The rear mudguard lip and near-side front fork are
rendered after the wheels, allowing the tire to tuck under the mudguard while
keeping the near fork leg and axle clamp in front of the spokes.
