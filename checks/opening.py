"""Record the published opening, including DOM overlays above the game canvas."""
from pathlib import Path
import subprocess
import tempfile

import imageio_ffmpeg
from playwright.sync_api import sync_playwright


out = Path("playback")
out.mkdir(exist_ok=True)
size = {"width": 640, "height": 360}
with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    context = browser.new_context(viewport=size, record_video_dir=temp,
                                  record_video_size=size, reduced_motion="no-preference")
    page = context.new_page()
    page.set_default_timeout(240000)
    errors = []
    page.on("pageerror", lambda error: (errors.append(str(error)), print("Page error", error)))
    video = page.video
    try:
        with page.expect_response("**/island/opening.js") as opening:
            page.goto("https://lastchadstanding.com/play?opening", wait_until="domcontentloaded")
        assert opening.value.body() == Path("public/island/opening.js").read_bytes()
        page.wait_for_selector("#opening:not(.waiting):not(.assembled) #enterIsland")
        page.screenshot(path=out / "title.jpg")
        page.click("#enterIsland")
        print("Entered island")
        page.wait_for_selector("#hud:not([hidden])", state="attached")
        page.wait_for_selector("#breakthrough", state="detached")
        marks = page.evaluate("""() => Object.fromEntries(performance.getEntriesByType('mark')
          .filter(m=>m.name.startsWith('island-')).map(m=>[m.name,m.startTime]))""")
        print("Island timings", marks)
        page.screenshot(path=out / "gameplay.jpg")
        page.keyboard.down("w")
        page.wait_for_timeout(3500)
        page.keyboard.up("w")
        page.wait_for_timeout(1500)
        order = [marks[name] for name in ("island-playable","island-first-match-frame",
                                         "island-impact","island-shards","island-breakthrough")]
        assert order == sorted(order) and not errors, errors
    finally:
        context.close()
        browser.close()
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
        def encode(*args):
            subprocess.run([ffmpeg, "-loglevel", "error", "-y", *args], check=True)
        encode("-i", str(video.path()), "-c:v", "libx264", "-pix_fmt", "yuv420p",
               "-crf", "17", "-movflags", "+faststart", str(out / "opening.mp4"))
        encode("-i", str(out / "opening.mp4"), "-vf",
               "mpdecimate=hi=768:lo=320:frac=0.1:max=24,setpts=N/(20*TB)",
               "-r", "20", "-c:v", "libx264", "-crf", "17", "-movflags", "+faststart",
               str(out / "highlights.mp4"))
        # A compact review sheet includes the actual recorded frames around impact.
        encode("-i", str(out / "opening.mp4"), "-vf",
               "mpdecimate=hi=768:lo=320:frac=0.1,scale=256:144,tile=4x6:padding=2",
               "-q:v", "3", str(out / "review-%02d.jpg"))
