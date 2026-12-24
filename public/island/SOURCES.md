# Island assets

[Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/6927e3f720516e33929f0361d564a2c075f4b3d2/Models/CarConcept) by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original GLB is distributed unchanged. Island GT adapts the scale, wheel pivots, glass, doors, lights and steering at runtime. The Khronos and 3D Commerce marks remain the property of The Khronos Group and are excluded from the material license. See the [original mark notice](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/6927e3f720516e33929f0361d564a2c075f4b3d2/LICENSES/LicenseRef-LegalMark-Khronos.txt).

The roadside coupes use the Car Concept paint and upholstery variants Carmine, Pearl and Graphite.

The six files in kit/engine are [Racing car engine sound loops](https://opengameart.org/content/racing-car-engine-sound-loops) by domasx2, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The WAV files are unchanged from this [archived copy](https://github.com/yashimosh/border-run/tree/38d6afa442a06bbd414f21ac05c0f1b4d08bd705/public/sfx/engine).

The stone shapes and material in riverStone.js adapt [Salmon Run geometry.js and world.wgsl](https://github.com/petergpt/salmon-run/tree/47a7e3463c0968861c001becc584ace90245aae0/src) under the MIT notice in waterOptics.js. The unmodified rock and rockN textures use [Mossy Rock](https://polyhaven.com/a/mossy_rock) by Rob Tuytel (CC0).

The river and surf use [Salmon Run](https://github.com/petergpt/salmon-run/tree/47a7e3463c0968861c001becc584ace90245aae0) surface height, foam, gravel, gravel normal and riverbank environment maps (river-*.jpg). Shader adaptations from water.wgsl, base.wgsl and world.wgsl share the MIT notice in waterOptics.js. Original CC0 materials include [Monbachtal Riverbank](https://polyhaven.com/a/monbachtal_riverbank) by Andreas Mischok and [River Small Rocks](https://polyhaven.com/a/river_small_rocks) by Rob Tuytel and Rico Cilliers.

The shallow-water solver and wall tracing under fluid/ are unmodified from [Gaussian Splat Lite](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/tree/2920607c1f5384c74ce0af3edad2173e9807df27/examples/examples/water-simulation). See fluid/LICENSE, fluid/NOTICE and fluid/THIRD_PARTY_LICENSES.md. Only the simulation runs here. The sea shader and portal use WebGL 2.

Terrain uses WebP-encoded 1K colour and OpenGL normal textures from Poly Haven under [CC0](https://polyhaven.com/license).

- [Coast Sand 01](https://polyhaven.com/a/coast_sand_01)
- [Grass Ground](https://polyhaven.com/a/grass_ground)
- [Rock Face 03](https://polyhaven.com/a/rock_face_03)

[Three.js r180](https://github.com/mrdoob/three.js/blob/r180/LICENSE) provides the renderer, sky and geometry utilities.

The woodland uses [Forest Leaves 03](https://polyhaven.com/a/forest_leaves_03), [Bark Brown 02](https://polyhaven.com/a/bark_brown_02), [Fern 02](https://polyhaven.com/a/fern_02) and the leaf atlas from [Island Tree 01](https://polyhaven.com/a/island_tree_01) under the same CC0 license. Foliage uses WebP cutouts with combined opacity maps.

The seven character exports are from the original Last Chad Standing production scene. The terrain license does not apply to the fighters.

The [Open Motion Project by ACCAD, The Ohio State University](https://accad.osu.edu/research/motion-lab/mocap-system-and-data) supplies eleven [Male 2 motion captures](https://accad.osu.edu/sites/accad.osu.edu/files/Male2_bvh.zip) under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The game extracts hip and knee angles from G9 Roundhouse Right T2, G15 Roundhouse Body Right and G17 Push Kick Left, aligns their heading and timing and blends them into the fighter poses.

E15 Block Left Middle and E16 Block Right Middle provide the timing of the rib kick and body hook guards. The game tracks the forearm relative to the hips, then fits the recorded joint movement to the existing contact pose.

E11 Block Left High and E13 Block Right High supply separate wrist, elbow and shoulder timing for defending against straight punches. The game measures motion relative to the hips and aligns peak wrist height with contact.

E8 Bounce supplies hip height, weight transfer, shoulder rotation and separate hand movements between strikes. The game centres the recorded changes on each fighter's own stance and blends the end of the recording into the beginning.

The E1 Jab Left, E4 Cross Right and E9 Body Hook Left captures retain the original compressed BVH data from that archive. The game trims the holds, aligns the attack direction and scales shoulder travel, wrist reach and elbow movement to each fighter's proportions.

Vehicles and recorded effects use Kenney's [Car Kit 3.1](https://kenney.nl/assets/car-kit) and [Impact Sounds 1.0](https://kenney.nl/assets/impact-sounds), both under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

Motion curves for jabs, crosses, hit reactions, knockouts, jogging and sprinting are adapted from [Universal Animation Library Standard](https://quaternius.com/packs/universalanimationlibrary.html) by Quaternius, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The source GLB has SHA-256 69591853d817488edaa8fd9bf8fc1d821eaeaf789f8627b3cd23b41c4ed67997. Curves in motion.json store character-space rotation changes from the T pose and pelvis offsets in metres.

The clearing uses [Mossy Rock](https://polyhaven.com/a/mossy_rock) colour and normal maps from Poly Haven under CC0.

The third punch combines the hook and recovery curves from [Universal Animation Library 2 Standard](https://quaternius.com/packs/universalanimationlibrary2.html), by Quaternius under CC0.

District architecture and roads use 1K diffuse and normal textures from Poly Haven under CC0.

- [damaged plaster](https://polyhaven.com/a/damaged_plaster)
- [cracked concrete](https://polyhaven.com/a/cracked_concrete)
- [brown planks 03](https://polyhaven.com/a/brown_planks_03)
- [asphalt 02](https://polyhaven.com/a/asphalt_02)
- [clay roof tiles](https://polyhaven.com/a/clay_roof_tiles)

Chest impacts use Hit_Chest from Universal Animation Library Standard. The fall and recovery pair use Hit_Knockback and LayToIdle from Universal Animation Library 2 Standard, both by Quaternius under CC0.

Additional island scenery from Poly Haven under CC0, simplified for real-time rendering.

- [barrel 03](https://polyhaven.com/a/barrel_03)
- [concrete road barrier 02](https://polyhaven.com/a/concrete_road_barrier_02)
- [dead tree trunk 02](https://polyhaven.com/a/dead_tree_trunk_02)
- [sand rocks small 01](https://polyhaven.com/a/sand_rocks_small_01)
- [wooden crate 01](https://polyhaven.com/a/wooden_crate_01)
- [Boulder 01](https://polyhaven.com/a/boulder_01)
- [Coast Land Rocks 02](https://polyhaven.com/a/coast_land_rocks_02)

The outdoor light probe uses [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy) from Poly Haven under CC0.

The meadow uses grass, daisy and clover shapes generated with [WeedsJS](https://github.com/maxliebscher/weedsjs), copyright (c) 2026 maxliebscher, under the MIT License in `meadow.LICENSE`.

Online lobbies use [realtime-js](https://github.com/supabase/supabase-js) 2.121.0 by Supabase, under the MIT License in `net/LICENSE`.
