import { motion, type Variants } from 'framer-motion'
import { WEIGHTY_EASE } from '../lib/motion'
import { CornerPlate } from './CornerPlate'
import { JaaliPattern } from './JaaliPattern'
import { Latch } from './Latch'
import './gallaBox.css'

// Camera distance for the 3D scene, in px.
export const PERSPECTIVE_PX = 1500

type Props = {
  opening: boolean
  // 1 = full animation, smaller = faster (used after the first open).
  speed: number
  // How much bigger the box should look at the end of the zoom (e.g. 2 = twice as big).
  zoom: number
}

// The four corners of a face. The plate is drawn for top-left, so we mirror it.
const CORNERS = [
  { top: 0, left: 0, transform: 'none' },
  { top: 0, right: 0, transform: 'scaleX(-1)' },
  { bottom: 0, left: 0, transform: 'scaleY(-1)' },
  { bottom: 0, right: 0, transform: 'scale(-1, -1)' },
]

// The 3D rosewood galla petti. The parent switches `opening` to true;
// the latch flips up, then the lid swings back on its rear hinge.
export function GallaPettiBox({ opening, speed, zoom }: Props) {
  const s = speed
  // Perspective maths: an object moved z px towards a camera that is P px away
  // looks P / (P - z) times bigger. Solve for z to get the zoom we want.
  const dollyZ = PERSPECTIVE_PX * (1 - 1 / zoom)

  const latch: Variants = {
    closed: { rotateX: 0 },
    // Mouse hover: lift the latch a little to invite a click.
    hover: { rotateX: 16, transition: { type: 'spring', stiffness: 260, damping: 16 } },
    // Small lift, then a firm flip up.
    open: {
      rotateX: [0, 8, 118],
      transition: { duration: 0.6 * s, times: [0, 0.22, 1], ease: WEIGHTY_EASE }, // 1) latch: 0 → 0.6 s
    },
  }

  const lid: Variants = {
    closed: { rotateX: 0 },
    // The lid "cracks" open slightly, then swings back with weight.
    open: {
      rotateX: [0, 4, 108],
      transition: { duration: 1.0 * s, delay: 0.5 * s, times: [0, 0.12, 1], ease: [WEIGHTY_EASE, WEIGHTY_EASE] }, // 2) lid: 0.5 → 1.5 s
    },
  }

  // As the box opens, tip it towards us so we look down into it (velvet floor,
  // brass dividers, glow) and move it towards the camera (z) = a real 3D zoom.
  const tilt: Variants = {
    closed: { rotateX: -20, z: 0 },
    open: {
      rotateX: -52,
      z: dollyZ,
      transition: {
        // 3) tip towards us and zoom in: 1.0 → 2.3 s
        rotateX: { duration: 1.1 * s, delay: 1.0 * s, ease: WEIGHTY_EASE },
        z: { duration: 1.0 * s, delay: 1.3 * s, ease: WEIGHTY_EASE },
      },
    },
  }

  const glow: Variants = {
    closed: { opacity: 0 },
    open: { opacity: 1, transition: { duration: 0.9 * s, delay: 0.6 * s, ease: WEIGHTY_EASE } },
  }

  return (
    <motion.div initial="closed" animate={opening ? 'open' : 'closed'} whileHover={opening ? undefined : 'hover'}>
      <div className="gp-scene" style={{ perspective: PERSPECTIVE_PX }}>
        <motion.div className="gp-box" variants={tilt}>
          {/* ---------- BODY ---------- */}
          <div className="gp-body">
            {/* inside of the box */}
            <div className="gp-face gp-inner-floor">
              <motion.div className="gp-glow" variants={glow} />
            </div>
            <div className="gp-face gp-inner-back wood gp-shade gp-shade--inner">
              <motion.div className="gp-glow" variants={glow} />
            </div>
            <div className="gp-face gp-inner-front wood gp-shade gp-shade--inner" />
            <div className="gp-face gp-inner-left wood gp-shade gp-shade--inner" />
            <div className="gp-face gp-inner-right wood gp-shade gp-shade--inner" />
            <div className="gp-face gp-rim" />

            {/* outside of the box */}
            <div className="gp-face gp-bottom wood" />
            <div className="gp-face gp-back wood gp-bound gp-shade gp-shade--side" />
            <div className="gp-face gp-left wood gp-bound gp-shade gp-shade--side">
              <div className="gp-panel" />
            </div>
            <div className="gp-face gp-right wood gp-bound gp-shade gp-shade--side">
              <div className="gp-panel" />
            </div>
            <div className="gp-face gp-front wood gp-bound gp-shade gp-shade--front">
              <div className="gp-panel" />
              <JaaliPattern className="gp-inlay" />
              {CORNERS.map((c, i) => (
                <CornerPlate key={i} className="gp-corner" style={{ ...c, width: '13%' }} />
              ))}
              <span className="gp-foot" style={{ left: '6%' }} />
              <span className="gp-foot" style={{ right: '6%' }} />
            </div>
          </div>

          {/* Brass loop on the body front that the latch hooks over */}
          <div className="gp-staple" />

          {/* ---------- LID (rotates on its back hinge) ---------- */}
          <motion.div className="gp-lid" variants={lid}>
            <div className="gp-face gp-under">
              <JaaliPattern className="gp-inlay" />
            </div>
            <div className="gp-face gp-back wood gp-bound gp-shade gp-shade--side" />
            <div className="gp-face gp-left wood gp-bound gp-shade gp-shade--side" />
            <div className="gp-face gp-right wood gp-bound gp-shade gp-shade--side" />
            <div className="gp-face gp-top wood gp-bound gp-shade gp-shade--top">
              <div className="gp-panel" />
              <JaaliPattern className="gp-inlay" />
              {CORNERS.map((c, i) => (
                <CornerPlate key={i} className="gp-corner" style={{ ...c, width: '10%' }} />
              ))}
            </div>
            <div className="gp-face gp-front wood gp-bound gp-shade gp-shade--front">
              {CORNERS.slice(0, 2).map((c, i) => (
                <CornerPlate key={i} className="gp-corner" style={{ ...c, width: '7%' }} />
              ))}
            </div>

            {/* Latch is fixed to the lid, so it rides up with it */}
            <div className="gp-latch-mount">
              <motion.div className="gp-latch" variants={latch}>
                <Latch />
              </motion.div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </motion.div>
  )
}
