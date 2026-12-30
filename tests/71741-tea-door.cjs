// Run from the 71741 worktree after packing the standalone page.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  try {
    const page = await browser.newPage({ offline: true,
      viewport: { width: 1120, height: 760 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    fs.mkdirSync('tmp', { recursive: true });
    await page.goto(pathToFileURL('71741.html').href);
    await page.waitForSelector('body[data-loaded="full"]', { timeout: 45000 });
    const door = '#mech-list button:first-child';
    assert.ok((await page.locator(door).textContent()).startsWith('茶室红门'), '茶室门应作为首个可交互门组');
    await page.evaluate(() => {
      const { model, parts, spec } = window.__docksDebug;
      const frame = parts.get(1411), leaf = parts.get(1412), knob = parts.get(1413);
      const unit = spec.stud;
      if (parts.size !== 5612 || frame.parent.name !== '71741/balcony' ||
          leaf.parent !== frame.parent || knob.parent !== frame.parent ||
          frame.parent.parent.name !== '71741/treat') throw Error('Unexpected module tree');
      model.updateMatrixWorld(true);
      const rest = new Map([...parts].map(([id, p]) => [id, p.matrixWorld.clone()]));
      const relative = (m, n) => m.clone().invert().multiply(n);
      const error = (a, b) => Math.max(...a.elements.map((v, i) => Math.abs(v - b.elements[i])));
      const fixed = frame.matrix.clone();
      const handle = relative(leaf.matrixWorld, knob.matrixWorld);
      const handleCenter = knob.position.clone().applyMatrix4(leaf.matrix.clone().invert());
      // Extremal vertices are the rounded ends of the two hinge pins of 60623.
      const pos = leaf.geometry.attributes.position;
      const pins = Array.from({length: pos.count}, (_, i) =>
        leaf.position.clone().fromBufferAttribute(pos, i)).sort((a, b) => a.y - b.y);
      const tips = [pins[0], pins.at(-1)];
      const inFrame = tips.map(p => p.clone().applyMatrix4(relative(frame.matrixWorld, leaf.matrixWorld)));
      const initial = leaf.quaternion.clone();
      window.checkDoor = () => {
        model.updateMatrixWorld(true);
        const q = leaf.quaternion.clone().multiply(initial.clone().invert());
        const angle = -2 * Math.atan2(q.y, q.w) * 180 / Math.PI;
        const drift = Math.max(...tips.map((p, i) => p.clone().applyMatrix4(leaf.matrixWorld)
          .distanceTo(inFrame[i].clone().applyMatrix4(frame.matrixWorld)) / unit));
        const offset = frame.position.clone().setFromMatrixPosition(frame.matrixWorld)
          .sub(frame.position.clone().setFromMatrixPosition(rest.get(1411))).divideScalar(unit);
        return { angle, drift, offset: offset.toArray().map(x => +x.toFixed(5)),
          fixed: error(frame.matrix, fixed),
          center: handleCenter.clone().applyMatrix4(leaf.matrix).distanceTo(knob.position) / unit,
          handle: error(relative(leaf.matrixWorld, knob.matrixWorld), handle),
          visible: frame.visible && leaf.visible && knob.visible };
      };
      window.changedParts = () => {
        model.updateMatrixWorld(true);
        return [...parts].filter(([id, p]) => error(p.matrixWorld, rest.get(id)) > 1e-7 || !p.visible)
          .map(([id]) => id);
      };
    });
    const home = [0,0,0], balcony = [10,7,-4], treat = [17,5,-7];
    let maxDrift = 0;
    async function check(angle, offset = home) {
      const s = await page.evaluate(() => window.checkDoor());
      assert.ok(Math.abs(s.angle - angle) < 1e-5 && s.drift < 1e-6 && s.fixed < 1e-7 &&
        s.center < 1e-6 && s.handle < 1e-5 && s.visible, JSON.stringify(s));
      assert.deepEqual(s.offset, offset);
      maxDrift = Math.max(maxDrift, s.drift);
    }
    const click = async selector => {
      await page.click(selector);
      await page.waitForSelector('body[data-dock-pose="ready"]');
    };
    async function toggle(angle, offset = home, point) {
      if (point) await page.mouse.click(...point);
      else await page.click(door);
      await page.waitForFunction(target => Math.abs(window.checkDoor().angle - target) < 1e-5 &&
        !document.querySelector('#mech-list button[aria-busy]'), angle, { timeout: 8000 });
      await check(angle, offset);
    }
    const reset = async () => {
      await page.mouse.dblclick(800, 400);
      await page.waitForFunction(() => !document.body.dataset.dockOpen &&
        !document.body.dataset.dockSolo && !document.body.dataset.exploring);
      await check(0);
      assert.deepEqual(await page.evaluate(() => window.changedParts()), []);
    };
    // Position only the inspection camera. Keep every room and brick in its page pose.
    const view = (eye, target) => page.evaluate(([eye, target]) => {
      const { camera, model, parts, renderer, spec } = window.__docksDebug;
      const point = v => parts.get(1411).parent.localToWorld(camera.position.clone().fromArray(v).multiplyScalar(spec.stud));
      camera.clearViewOffset();
      camera.position.copy(point(eye));
      camera.lookAt(point(target));
      renderer.render(model.parent, camera);
    }, [eye, target]);
    const shot = name => page.screenshot({path: 'tmp/71741-' + name + '.png'});
    await check(0);
    await click('[data-joint="balcony"]');
    await click('#dock-solo');
    await view([10.8,15.8,-25], [15,13.5,-9]);
    await shot('closed');
    // Advance the first playback on its own timeline to inspect the exact midpoint,
    // even when software WebGL renders fewer than two frames in 450 ms.
    await page.evaluate(() => {
      const raf = window.requestAnimationFrame;
      const now = performance.now();
      performance.now = () => now;
      let next;
      window.requestAnimationFrame = cb => { next = cb; return 1; };
      try {
        document.querySelector('#mech-list button').click();
        next(now + 225);
        window.finishDoor = next;
      } finally { window.requestAnimationFrame = raf; delete performance.now; }
    });
    const mid = await page.evaluate(() => window.checkDoor());
    assert.ok(Math.abs(mid.angle - 45) < 1e-5, JSON.stringify(mid));
    await check(mid.angle, balcony);
    console.log('Midpoint', mid);
    await shot('middle');
    await page.evaluate(() => window.finishDoor(performance.now() + 500));
    console.log('Open', await page.evaluate(() => window.checkDoor()));
    await check(90, balcony);
    await shot('open');
    await reset();
    await toggle(90);
    assert.deepEqual(await page.evaluate(() => window.changedParts()), [1412,1413]);
    await toggle(0);
    await toggle(90);
    await click('[data-joint="balcony"]');
    await check(90, balcony);
    await toggle(0, balcony);
    await toggle(90, balcony);
    await click('#dock-solo');
    assert.equal(await page.getAttribute('body', 'data-dock-solo'), 'balcony');
    await check(90, balcony);
    await toggle(0, balcony);
    await view([11.6,13.5,-16.8], [13.25,13.5,-8.6]);
    const hit = ref => page.evaluate(id => {
      const { parts, camera } = window.__docksDebug;
      const p = parts.get(id);
      const c = p.geometry.boundingBox.getCenter(camera.position.clone());
      if (id === 1412) c.y -= 0.48; // solid lower panel, away from the window
      c.applyMatrix4(p.matrixWorld).project(camera);
      return [(1+c.x)*innerWidth/2, (1-c.y)*innerHeight/2];
    }, ref);
    await toggle(90, balcony, await hit(1413));
    await toggle(0, balcony, await hit(1412));
    await click('#dock-back');
    await click('[data-joint="balcony"]');
    await check(0);
    await toggle(90);
    await click('[data-joint="treat"]');
    await check(90, treat);
    await toggle(0, treat);
    await toggle(90, treat);
    await click('[data-joint="balcony"]');
    await check(90, [27,12,-11]);
    await toggle(0, [27,12,-11]);
    await click('[data-joint="balcony"]');
    await click('[data-joint="treat"]');
    await check(0);
    await toggle(90);
    await click('[data-joint="balcony"]');
    await click('#dock-solo');
    await reset();
    console.log('Module, picking and reset checks passed');
    // Pick the balcony floor and use the actual first-person reticle.
    await view([13.45,14.8,-14.6], [13.45,10.2,-12.9]);
    await page.click('#explore-pick');
    await page.mouse.click(560,380);
    await page.waitForSelector('body[data-exploring]', { timeout: 6000 });
    await page.keyboard.press('v');
    await page.waitForFunction(() => window.__docksDebug.camera.fov === 74 && document.pointerLockElement);
    await page.keyboard.down('c');
    await page.waitForFunction(() => {
      const {camera,spec} = window.__docksDebug;
      return camera.position.y/spec.stud < 13.8;
    }, null, {timeout: 6000});
    await shot('explore');
    await toggle(90, home, [560,380]);
    await page.keyboard.up('c');
    await reset();
    assert.deepEqual(errors, []);
    console.log('Exploration and 5612-part reset passed. Maximum pin drift (studs)', maxDrift);
  } finally { await browser.close(); }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
