# A made-up thermometer: heats with the heater's power, cools to the room.
import math, random
class Sim:
    def __init__(self, config):
        self.printer = config.get_printer(); self.reactor = self.printer.get_reactor()
        self.name = config.get_name(); self.gain = config.getfloat('sim_gain', 9.); self.base = config.getfloat('sim_base', 24.)
        self.t = self.base
        self.printer.register_event_handler("klippy:connect", lambda: self.reactor.register_timer(self.tick, self.reactor.NOW))
    def setup_minmax(self, a, b): pass
    def setup_callback(self, cb): self.cb = cb
    def get_report_time_delta(self): return .3
    def tick(self, now):
        h = self.printer.lookup_object('heaters').heaters.get(self.name.split()[-1])
        p = h.last_pwm_value if h else 0
        self.t += .3 * (p * self.gain - (self.t - self.base) * self.gain / 350.)
        self.cb(self.printer.lookup_object('mcu').estimated_print_time(now), self.t + random.gauss(0, .04))
        return now + .3
def load_config(config):
    config.get_printer().load_object(config, "heaters").add_sensor_factory("sim", Sim)
