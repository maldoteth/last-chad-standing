"""Record the western approach on the published island."""
import base64
import io
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright


out = Path("playback")
out.mkdir(exist_ok=True)
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 960, "height": 540})
    page.set_default_timeout(180000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text[:500]) if m.type == "error" else None)
    with page.expect_response("**/island/world.js") as source:
        page.goto("https://lastchadstanding.com/play", wait_until="domcontentloaded")
    assert source.value.body() == Path("public/island/world.js").read_bytes(), "World revision mismatch"
    page.wait_for_selector("#go:enabled")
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
    page.click("#atlas")
    page.locator("#districts button").nth(4).click()
    page.locator("#route button").filter(has_text="Farm track").click()
    page.keyboard.press("h")
    page.wait_for_function("!!window.runner")
    page.evaluate("""async () => {
      const {land} = await import('/island/field.js')
      runner.p.set(-275, land(-275, 4), 4)
      for(let i=0;i<5;i++) await new Promise(requestAnimationFrame)
    }""")
    page.mouse.move(640, 245)
    page.mouse.down()
    page.mouse.move(410, 225, steps=4)
    page.mouse.up()
    page.keyboard.down("w")
    frames, end = page.evaluate("""async () => {
      const canvas = document.querySelector('#world'), frames = []
      for(let i=0;i<210;i++){
        await new Promise(requestAnimationFrame)
        if(i%3===0) frames.push(canvas.toDataURL('image/jpeg',.93).split(',')[1])
        if(runner.p.x < -299) break
      }
      return [frames, runner.p.toArray()]
    }""")
    page.keyboard.up("w")
    browser.close()

print("Frames", len(frames), "end", end, "errors", errors)
images = [Image.open(io.BytesIO(base64.b64decode(frame))) for frame in frames]
sheet = Image.new("RGB", (960, 720))
for i in range(12):
    frame = images[round(i*(len(images)-1)/11)]
    sheet.paste(frame.resize((320, 180)), (320*(i%3), 180*(i//3)))
sheet.save(out / "shore.jpg", quality=96)
images[0].save(out / "shore.webp", save_all=True, append_images=images[1:], duration=100, quality=86)
assert not errors and end[0] < -298 and len(frames) >= 12
