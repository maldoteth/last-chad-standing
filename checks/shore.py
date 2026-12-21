"""Record a coastal run or a guarded exchange on the published island."""
import base64
import io
import os
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright


out = Path("playback")
out.mkdir(exist_ok=True)
errors = []
scene = os.environ.get("SCENE", "shore")


def fight(page):
    page.keyboard.press("h")
    page.keyboard.down("c")
    page.wait_for_function("!!window.runner")
    return page.evaluate("""async () => {
      const canvas = document.querySelector('#world'), frames = [], hits = []
      let after = 0, last = 0
      for(let i=0;i<150;i++){
        await new Promise(requestAnimationFrame)
        if(runner.flinch>last){
          hits.push({kick:runner.guardKick, low:!!runner.guardLow, arm:runner.guardArm, frame:i})
          after = 12
        }
        last = runner.flinch
        frames.push(canvas.toDataURL('image/jpeg',.93).split(',')[1])
        if(frames.length>32) frames.shift()
        if(after && --after===0) break
      }
      return [frames, hits]
    }""")


def crater(page):
    page.keyboard.press("h")
    page.wait_for_function("!!window.runner")
    frames = []
    for i in range(18):
        frame, end = page.evaluate("""async i => {
          const {land} = await import('/island/field.js')
          const z = -197 - i * 1.13
          runner.p.set(130, land(130,z), z)
          await new Promise(requestAnimationFrame)
          const canvas = document.querySelector('#world')
          return [canvas.toDataURL('image/jpeg',.93).split(',')[1], runner.p.toArray()]
        }""", i)
        print("Crossing sample", i, end)
        (out / f"view-{i:02}.jpg").write_bytes(base64.b64decode(frame))
        frames.append(frame)
    return frames, end


def shore(page):
    page.keyboard.press("h")
    page.wait_for_function("!!window.runner")
    page.evaluate("""async () => {
      const {land} = await import('/island/field.js')
      runner.p.set(-275, land(-275, 4), 4)
      await new Promise(requestAnimationFrame)
    }""")
    page.mouse.move(460, 155)
    page.mouse.down()
    page.mouse.move(230, 135)
    page.mouse.up()
    # Sample the original approach at two-metre intervals. Keep each
    # frame as it arrives so a slow software renderer leaves evidence.
    frames = []
    for i in range(13):
        frame, end = page.evaluate("""async i => {
          const {land} = await import('/island/field.js')
          const x = -275 - 2*i, z = 4 - .385*i
          runner.p.set(x, land(x,z), z)
          await new Promise(requestAnimationFrame)
          const canvas = document.querySelector('#world')
          return [canvas.toDataURL('image/jpeg',.93).split(',')[1], runner.p.toArray()]
        }""", i)
        print("Shore sample", i, end)
        (out / f"view-{i:02}.jpg").write_bytes(base64.b64decode(frame))
        frames.append(frame)
    return frames, end


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    width = 640
    page = browser.new_page(viewport={"width": width, "height": width * 9 // 16})
    page.set_default_timeout(180000)
    page.on("pageerror", lambda e: (print(e), errors.append(str(e))))
    page.on("console", lambda m: errors.append(m.text[:500]) if m.type == "error" else None)
    with page.expect_response("**/island/world.js") as source, \
            page.expect_response("**/island/magma.js") as magma, \
            page.expect_response("**/island/motion.js") as motion, \
            page.expect_response("**/island/game.js") as game:
        route = "/play?opening" if scene == "guard" else "/play"
        page.goto("https://lastchadstanding.com" + route, wait_until="domcontentloaded")
    for module, response in [("world", source), ("motion", motion), ("game", game), ("magma", magma)]:
        assert response.value.body() == Path(f"public/island/{module}.js").read_bytes(), module
    print("Published modules match", scene)
    if scene == "guard":
        # Capture the opening in the same game instance as the guarded exchange.
        page.wait_for_selector("#opening:not(.waiting):not(.assembled) #enterIsland")
        page.screenshot(path=out / "title.jpg")
        page.click("#enterIsland")
        page.wait_for_function("performance.getEntriesByName('island-breakthrough').length === 1")
        marks = page.evaluate("""() => ['island-playable','island-first-match-frame',
          'island-impact','island-breakthrough'].map(key=>performance.getEntriesByName(key)[0].startTime)""")
        print("Ready, drawn, impact, revealed (ms)", marks)
        assert marks == sorted(marks)
        page.wait_for_selector("#hud:not([hidden])", state="attached")
        page.screenshot(path=out / "match.jpg")
        page.evaluate("""() => {
          document.querySelector('#pause').click()
          document.querySelector('#leave').click()
        }""")
    page.wait_for_selector("#go:enabled", state="attached")
    page.evaluate("""async () => {
      const {Object3D} = await import('three')
      const proto = Object3D.prototype, get = proto.getWorldPosition
      proto.getWorldPosition = function(target) {
        if(this.isBone) {
          let node = this.parent
          while(node && !node.userData.contactRig) node = node.parent
          const rig = node?.userData.contactRig
          if(rig && !rig.observed) {
            rig.observed = true
            const align = rig.align
            rig.align = function(f) {
              if(f.id === 0) window.runner = f
              return align.call(this, f)
            }
          }
        }
        return get.call(this, target)
      }
    }""")
    # Open and select in one browser task so the overview doesn't
    # render between navigation events on a software-only runner.
    page.evaluate("""scene => {
      document.querySelector('#atlas').click()
      document.querySelectorAll('#districts button')[{guard:8,shore:4,crater:7}[scene]].click()
      const label = scene==='crater' ? 'Lava crossing' : 'Farm track'
      const start = scene==='guard' ? document.querySelector('#faceoff') :
        [...document.querySelectorAll('#route button')].find(b=>b.textContent.includes(label))
      if(!start || start.hidden || start.disabled) throw Error('Route unavailable')
      start.click()
    }""", scene)
    print("Recording", scene)
    frames, end = {"guard": fight, "shore": shore, "crater": crater}[scene](page)
    browser.close()

print("Frames", len(frames), "end", end, "errors", errors)
images = [Image.open(io.BytesIO(base64.b64decode(frame))) for frame in frames]
sheet = Image.new("RGB", (960, 720))
for i in range(12):
    frame = images[round(i*(len(images)-1)/11)]
    sheet.paste(frame.resize((320, 180)), (320*(i%3), 180*(i//3)))
sheet.save(out / f"{scene}.jpg", quality=96)
images[0].save(out / f"{scene}.webp", save_all=True, append_images=images[1:], duration=100, quality=86)
assert not errors and len(frames) >= 12
if scene == "guard":
    assert end
elif scene == "crater":
    assert end[2] < -215 and abs(end[1] - 12) < .1
else:
    assert end[0] < -298
