/** a line of places through land that repeats every `tile` metres both ways, closing on itself, for boats to follow */
export function createLane(points, tile) {
  const many = points.length, near = d => d - tile * Math.round(d / tile), after = (k, onward) => (k + onward + many) % many
  const step = (k, onward) => { const [x, z] = points[k], [u, v] = points[after(k, onward)]; return [near(u - x), near(v - z)] }
  const nearest = ({ x, y }) => {
    let k = 0, best = Infinity
    points.forEach(([u, v], i) => {
      const far = Math.hypot(near(u - x), near(v - y))
      if (far < best) [best, k] = [far, i]
    })
    return { k, near: best, x: x + near(points[k][0] - x), z: y + near(points[k][1] - y) }
  }
  const course = k => { const [bx, bz] = step(k, -1), [ax, az] = step(k, 1); return Math.atan2(bz - az, ax - bx) }
  return {
    points, nearest, course,
    /** the bearing to, and the way to, the furthest place along the lane, between `least` and `most` metres on, that a boat can make for in a straight line */
    furthest(here, onward, least, most, clear) {
      let { k, x, z } = nearest(here), gone = 0, aim = null, run = 0
      while (gone < most) {
        const [dx, dz] = step(k, onward)
        x += dx
        z += dz
        gone += Math.hypot(dx, dz)
        k = after(k, onward)
        if (aim !== null && !clear(here, x, z)) break
        if (gone >= least) [aim, run] = [Math.atan2(here.y - z, x - here.x), gone]
      }
      return { aim, run }
    },
    /** the bearings to places so far along the lane from where a boat is nearest it */
    bearings(here, onward, ...lengths) {
      let { k, x, z } = nearest(here), gone = 0
      return lengths.map(length => {
        while (gone < length) {
          const [dx, dz] = step(k, onward)
          x += dx
          z += dz
          gone += Math.hypot(dx, dz)
          k = after(k, onward)
        }
        return Math.atan2(here.y - z, x - here.x)
      })
    },
  }
}
