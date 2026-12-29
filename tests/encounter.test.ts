import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, PerspectiveCamera, Raycaster, Sprite, Texture, Vector3 } from 'three'
import { Encounter } from '../src/encounter.ts'
import { Game } from '../src/game.ts'
import { spawn } from '../src/events.ts'

// Texture contents and lighting are checked in the browser. The real meshes
// and camera projection can be tested here without a canvas or WebGL.
const scene = new Encounter(new Texture(), new Texture())
const cameras = [new PerspectiveCamera(59, 16 / 9), new PerspectiveCamera(69, 9 / 21)]
for (const camera of cameras) {
  camera.position.y = 1.15
  camera.updateMatrixWorld()
}

for (const kind of ['stalker', 'crawler', 'lure', 'widow'] as const) {
  test(kind + ' gives a clear signal in the aisle and reaches both outcomes', () => {
    const game = new Game()
    const enemy = spawn(0, 0, 0, () => 0.5)
    enemy.kind = kind
    game.enemy = enemy
    function pose(stage: typeof enemy.stage, elapsed: number) {
      Object.assign(enemy, { stage, elapsed })
      const leap = scene.update(game, 4 + elapsed, false)
      scene.root.updateMatrixWorld(true)
      const eyes: Sprite[] = [],
        body: Mesh[] = []
      scene.root.traverseVisible((node) => {
        assert.ok(node.matrixWorld.elements.every(Number.isFinite))
        if (node instanceof Sprite && node.material.opacity > 0) eyes.push(node)
        if (node instanceof Mesh) body.push(node)
      })
      if (stage === 'approach' || stage === 'recoil') assert.equal(eyes.length, 0)
      if (stage === 'strike') {
        assert.equal(eyes.length, 2)
        for (const eye of eyes) {
          assert.equal(eye.material.color.g < 0.1, kind === 'lure')
          const point = eye.getWorldPosition(new Vector3())
          for (const camera of cameras) {
            const { x, y } = point.clone().project(camera)
            assert.ok(Math.abs(x) < 0.9 && Math.abs(y) < 0.9, 'signal outside viewport')
          }
          const origin = cameras[0].position
          const dir = point.sub(origin)
          const ray = new Raycaster(origin, dir.clone().normalize(), 0, dir.length())
          assert.equal(ray.intersectObjects(body, false).length, 0, 'signal hidden behind geometry')
        }
      }
      return leap
    }

    pose('approach', 0)
    assert.ok(scene.root.position.z < -10)
    pose('approach', enemy.approach * 0.6)
    assert.ok(Math.abs(scene.root.position.x) < 1.65)
    for (const fraction of [0, 0.5, 0.99]) pose('strike', enemy.window * fraction)
    const atStrike = scene.root.position.z
    assert.ok(atStrike > -3.6 && atStrike < -2.5)
    pose('recoil', 0.68)
    assert.ok(scene.root.position.z < atStrike)
    assert.ok(pose('leap', 0.12) < 1)
    assert.equal(pose('leap', 0.32), 1)
    assert.equal(scene.root.position.z, -0.75)
    game.enemy = null
    assert.equal(scene.update(game, 9, false), 0)
    assert.equal(scene.root.visible, false)
    assert.equal(scene.shadow.z, 0)
  })
}
