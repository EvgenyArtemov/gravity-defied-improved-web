# Woodland props

`props-atlas.png` contains six transparent cutouts: a sage pine, an autumn tree,
a cool forest pine, boulders, sage scrub, and autumn scrub. Created with OpenAI
image generation for this project, using the approved retro motorcycle concept
as the style reference. No third-party game textures were imported.

Prompt direction: early-2000s PlayStation 2 woodland game props, low-poly faceted
forms, muted painted textures, restrained lighting, side-view silhouettes and
transparent background. Three tree moods and three rock/shrub groups arranged
in a three-column, two-row atlas; no lettering, ground plane, or cast shadows.
A second pass removed the backdrop and isolated the silhouettes.

The renderer extracts alpha bounds once, caches the distant forest layers, and
seeds course-side placements from difficulty and track number. Terrain textures
are generated locally from seeded noise and small facets. Decorations have no
collision geometry.
