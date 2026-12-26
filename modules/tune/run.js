// A command that needs the axes homed. The button stays busy until Klipper is done, which can take many minutes.
export const homed = (planar, script) => planar.run(((planar.status.toolhead?.homed_axes ?? '').length < 3 ? 'G28\n' : '') + script)
