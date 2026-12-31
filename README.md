<div align="center">

<a href="https://rajdipdhar2007.github.io/Loci/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/art/hero-still.webp"><img src="docs/art/hero.webp" width="100%" alt="Loci: four glazed letters and a golden knot ride a rippling blue surface plotted over graph paper, beside red, green and blue axes"></picture></a>

### Type a formula. See it in 3D. Zoom as far as you like.

<a href="https://rajdipdhar2007.github.io/Loci/"><img src="docs/art/open.svg" width="330" alt="Open Loci. Free, no account needed"></a>

![React 19](https://img.shields.io/badge/React_19-1F55D6?style=for-the-badge&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript_6-12907F?style=for-the-badge&logo=typescript&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-20303F?style=for-the-badge&logo=threedotjs&logoColor=white)
[![Test and publish](https://img.shields.io/github/actions/workflow/status/RajdipDhar2007/Loci/pages.yml?style=for-the-badge&label=tests&color=E2532F)](https://github.com/RajdipDhar2007/Loci/actions/workflows/pages.yml)
![MIT](https://img.shields.io/badge/license-MIT-F0A41C?style=for-the-badge)

</div>

<a name="what-is-loci"></a>
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/art/title-what-still.webp"><img src="docs/art/title-what.webp" width="100%" alt="What is Loci?: What is Loci"></picture>

Loci is a 3D graphing calculator. Type formulas in a list on the left and they are drawn together on the right, on numbered axes you can turn, move and zoom. When you zoom, the graph is worked out again for the new range, so you see new detail and not a bigger picture.

It is made for students, teachers and anyone who wants to *see* what an equation means. It works on phones, and offline after the first visit.

<a name="see-it-in-action"></a>
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/art/title-see-still.webp"><img src="docs/art/title-see.webp" width="100%" alt="In action: See it in action"></picture>

<a href="https://rajdipdhar2007.github.io/Loci/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/art/show-still.webp"><img src="docs/art/show.webp" width="100%" alt="A monitor on graph paper plays real Loci screens: a wave, the gyroid, the Barth sextic, the sombrero and a slice"></picture></a>

<table>
<tr>
<td width="50%"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/media/plot-still.webp"><img src="docs/media/plot.webp" width="100%" alt="Real recording: z = a sin(x) cos(y) is typed, a slider is added for a and dragged, and the graph is turned"></picture><br><sub><b>Type and slide.</b> Any letter can become a slider.</sub></td>
<td width="50%"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/media/zoom-still.webp"><img src="docs/media/zoom.webp" width="100%" alt="Real recording: the Peaks surface is zoomed out, then far in, while the numbers on the axes change"></picture><br><sub><b>Zoom.</b> The numbers and the surface follow you.</sub></td>
</tr>
<tr>
<td><img src="docs/media/gyroid.webp" width="100%" alt="Screenshot: a green gyroid with its formula and a short story"><br><sub><b>Gyroid,</b> one of 41 ready-made examples.</sub></td>
<td><img src="docs/media/slice.webp" width="100%" alt="Screenshot: the Peaks surface cut at y = 0, with the cut drawn flat in a corner"><br><sub><b>Slice.</b> Cut a shape and see the cut drawn flat.</sub></td>
</tr>
<tr>
<td colspan="2"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/media/marbles-still.webp"><img src="docs/media/marbles.webp" width="100%" alt="Real recording: marbles are poured over the Peaks surface, roll into the valleys and leave dotted trails"></picture><br><sub><b>Marbles.</b> They roll downhill, so you can see the slope.</sub></td>
</tr>
</table>

<sub>These five are real captures of the running app.</sub>

<a name="what-it-understands"></a>
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/art/title-types-still.webp"><img src="docs/art/title-types.webp" width="100%" alt="What it plots: What it understands"></picture>

| You type | You get |
|---|---|
| `z = sin(x)*cos(y)` | a surface |
| `x^2 + y^2 + z^2 = 16` | a closed shape from an equation |
| `1 < x^2 + y^2 + z^2 < 9 {x > 0}` | a solid, with only the part you ask for |
| `y = x^2` | a flat curve |
| `(cos(t), sin(t), t/5)` | a path through space |
| `((3+cos(v))*cos(u), (3+cos(v))*sin(u), sin(v))` | a surface made from two numbers, u and v |
| `(1, 2, 3)` &nbsp; `segment(...)` &nbsp; `vector(...)` &nbsp; `sphere(...)` | points, lines, arrows and balls |
| `(-y, x, 0)` | a field of arrows |
| `f(x, y) = sin(x) + y^2/4` | your own function, to use in any other line |
| `z = d/dx(x^3*y)` &nbsp; `z = int(t^2, t, 0, x)` &nbsp; `sum(...)` | slopes, integrals and sums |
| `sqrt(2) + 5!` | just the answer |

Cylinder coordinates (`r`, `θ`) and ball coordinates (`ρ`, `φ`) work too. `log` is base 10 and `ln` is natural. Maths keys on the screen type the symbols for you.

<a name="tools"></a>
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/art/title-zoom-still.webp"><img src="docs/art/title-zoom.webp" width="100%" alt="Tools"></picture>

- **Zoom, move, turn:** scroll or pinch, stretch one axis, set exact ranges, or jump to the top, front and side views. Double click to zoom in on a spot.
- **Slope:** move over a surface to read the point, its slope and its curvature.
- **Slice:** cut through x, y or z and see the cut drawn flat.
- **Peaks:** finds tops, hollows and passes.
- **Crossings:** draws the line where two surfaces meet.
- **Marbles:** drop marbles on a surface, or pour twelve at once, and watch them roll downhill and leave a trail. Move a slider and the ground moves under them.
- **Looks:** solid, glass, marble, metal, pearl or wire, or colour by height, slope or curvature.
- **Lists:** folders, notes, tables of points, undo and redo.
- **Sharing:** a short link that opens your graph from the same side, your phone's share menu, a picture, a file, or an STL for a 3D printer.

<a name="lessons"></a>
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/art/title-learn-still.webp"><img src="docs/art/title-learn.webp" width="100%" alt="Lessons"></picture>

Eight short lessons run on the real graph, and you do each step with your own hands: the third axis, cutting shapes open, slope, the quadrics, volume, paths, bending and soap films. Your own work waits and comes back untouched.

<details>
<summary><b>Mouse, touch and keyboard</b></summary>

| Do this | To |
|---|---|
| drag, or arrow keys | turn |
| scroll, pinch, or `+` `-` | zoom |
| `Shift` + drag, right drag, or two fingers | move |
| `Alt` + scroll | stretch z only |
| double click | zoom in on that spot |
| `0` | back to the start |
| `M` | marbles on or off |
| `Enter` | next formula |
| `Ctrl` `Z`, `Ctrl` `Y` | undo, redo |

</details>

<a name="run-it"></a>
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/art/title-run-still.webp"><img src="docs/art/title-run.webp" width="100%" alt="Run it"></picture>

You need Node 22 or newer.

```bash
git clone https://github.com/RajdipDhar2007/Loci.git
cd Loci
npm install
npm run dev       # start it on your computer
npm test          # 105 tests of the maths, the shapes and the lessons
npm run build     # type check and build into dist/
```

<a name="under-the-hood"></a>
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/art/title-inside-still.webp"><img src="docs/art/title-inside.webp" width="100%" alt="Under the hood"></picture>

```
src/math/   reading formulas, building meshes, slope, curvature, peaks
src/gl/     the graph, axes, materials, marbles, background workers, automatic quality
src/data/   examples and lessons
src/ui/     the formula list, keys, tools and menus
```

- Formulas are read by mathjs and compiled to plain functions. The text you type is never run as code.
- Heavy shapes are worked out in the background, so turning stays smooth.
- The picture lowers its own quality if a device struggles. Without WebGL 2, Loci says so and explains what to do.
- It works with a keyboard, has light and dark themes, and stays still when your device asks for reduced motion.
- **Why it changed:** version 2 showed each shape as a sculpture in a stone hall. Version 3 puts the graph first, because that is what people came for. Files saved by older versions still open.

**How exact is it?** Shapes are drawn as fine meshes, so lengths, areas and volumes are close estimates. Slopes and integrals are worked out numerically, to about eight digits. Marbles roll on the shape as you see it in the box, slowed down and with a little friction. Very thin or very fast wiggles can be missed until you zoom in.

**Built with** [three.js](https://threejs.org), [mathjs](https://mathjs.org), [React](https://react.dev), [KaTeX](https://katex.org) and [zustand](https://github.com/pmndrs/zustand).

<a name="contributing"></a>
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/art/title-join-still.webp"><img src="docs/art/title-join.webp" width="100%" alt="Contribute: Contributing"></picture>

Ideas, bug reports and new examples are welcome. Fork it, make a branch, run `npm test`, `npm run lint` and `npm run build`, then open a pull request.

<div align="center">

<a href="https://github.com/RajdipDhar2007/Loci/stargazers"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/art/foot-still.webp"><img src="docs/art/foot.webp" width="100%" alt="Plot a star: glazed letters and a gold star ride a rippling blue surface"></picture></a>

<sub>The films on this page are 3D scenes built and path traced in Blender for this README. The screens in them play the app's real screenshots. Models and textures from <a href="https://polyhaven.com">Poly Haven</a> (CC0).</sub>

Released under the [MIT License](LICENSE). Made by [Rajdip Dhar](https://github.com/RajdipDhar2007).

</div>
