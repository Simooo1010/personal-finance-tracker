/** The surface of a liquid: fill plus level line, 24px tall, to put on top of its body. */
export default function Wave() {
  return (
    <>
      <span className="liquid-wave liquid-wave-fill liquid-wave-front" style={{ top: 0 }} aria-hidden="true" />
      <span className="liquid-wave liquid-wave-line liquid-wave-stroke" style={{ top: 0 }} aria-hidden="true" />
    </>
  )
}
