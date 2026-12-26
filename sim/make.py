import math,base64,io,os,random
R='/home/user/sim'; C='/home/user/klipper-config/common/'
n=[0]
def pin(): n[0]+=1; return f'gpiochip{n[0]//64}/gpio{n[0]%64}'
o=[]
def s(x): o.append(x)
s(f'''[mcu]
serial: {R}/tty
[sim_sensor]
[printer]
kinematics: corexy
max_velocity: 300
max_accel: 3000
max_z_velocity: 15
max_z_accel: 350
[virtual_sdcard]
path: {R}/data/gcodes
on_error_gcode: CANCEL_PRINT
''')
for a,m in (('x',350),('y',350),('z',330)):
    s(f'''[stepper_{a}]
step_pin: {pin()}
dir_pin: {pin()}
enable_pin: !{pin()}
rotation_distance: 40
microsteps: 2
endstop_pin: {pin()}
position_endstop: {m if a!='z' else 0}
position_max: {m}
position_min: {-5 if a=='z' else 0}
homing_speed: {80 if a!='z' else 10}
homing_retract_dist: 0
''')
for i in range(6):
    e='extruder'+(str(i) if i else '')
    s(f'''[{e}]
step_pin: {pin()}
dir_pin: {pin()}
enable_pin: !{pin()}
rotation_distance: 22
microsteps: 2
nozzle_diameter: 0.4
filament_diameter: 1.75
heater_pin: {pin()}
sensor_type: sim
min_temp: 0
max_temp: 300
control: pid
pid_kp: 26
pid_ki: 1.3
pid_kd: 131
max_extrude_only_distance: 150
max_extrude_cross_section: 50
pressure_advance: 0.04
[fan_generic T{i}_partfan]
pin: {pin()}
[heater_fan T{i}_hotend_fan]
pin: {pin()}
heater: {e}
[tool T{i}]
tool_number: {i}
extruder: {e}
fan: T{i}_partfan
gcode_x_offset: {i*0.1:.1f}
gcode_y_offset: 0
gcode_z_offset: 0
params_park_x: {30+i*55}
[gcode_macro T{i}]
variable_active: 0
variable_color: "{['ff4040','40c060','4080ff','f0b020','ffffff','303030'][i]}"
gcode:
  SELECT_TOOL T={i}
[filament_switch_sensor filament_T{i}]
switch_pin: {'!' if i in (4,) else ''}{pin()}
pause_on_runout: False
''')
s(f'''[toolchanger]
[heater_bed]
heater_pin: {pin()}
sensor_type: sim
sim_gain: 4
min_temp: 0
max_temp: 120
control: watermark
[temperature_sensor chamber]
sensor_type: sim
sim_base: 38
min_temp: 0
max_temp: 100
[temperature_sensor host]
sensor_type: sim
sim_base: 47
[temperature_sensor mainboard]
sensor_type: sim
sim_base: 41
[temperature_fan electronics]
pin: {pin()}
sensor_type: sim
sim_base: 35
min_temp: 0
max_temp: 90
target_temp: 45
control: watermark
[controller_fan board]
pin: {pin()}
[fan_generic nevermore]
pin: {pin()}
[output_pin caselight]
pin: {pin()}
pwm: True
value: 0.4
[output_pin relay]
pin: {pin()}
[led chamber_light]
red_pin: {pin()}
green_pin: {pin()}
blue_pin: {pin()}
initial_RED: 0.2
initial_GREEN: 0.5
initial_BLUE: 1
[bed_mesh]
speed: 300
horizontal_move_z: 5
mesh_min: 30,30
mesh_max: 320,320
probe_count: 7,7
algorithm: bicubic
[bed_screws]
screw1: 30,30
screw1_name: front left
screw2: 320,30
screw2_name: front right
screw3: 175,320
screw3_name: rear
[firmware_retraction]
retract_length: 0.6
[force_move]
enable_force_move: True
[gcode_macro PROMPT_TEST]
gcode:
  RESPOND TYPE=command MSG="action:prompt_begin Filament change"
  RESPOND TYPE=command MSG="action:prompt_text Which material is going in?"
  RESPOND TYPE=command MSG="action:prompt_button_group_start"
  RESPOND TYPE=command MSG="action:prompt_button PLA|M117 PLA|primary"
  RESPOND TYPE=command MSG="action:prompt_button ABS|M117 ABS|warning"
  RESPOND TYPE=command MSG="action:prompt_button_group_end"
  RESPOND TYPE=command MSG="action:prompt_footer_button Cancel|RESPOND TYPE=command MSG=action:prompt_end|error"
  RESPOND TYPE=command MSG="action:prompt_show"
''')
for f in ('hooks','mainsail','print','filament'): s(open(C+f+'.cfg').read())
s(open(C+'calibration.cfg').read().split('[gcode_macro CALIBRATE_SHAPERS]')[0])
rows=['  '+', '.join(f'{.09*math.sin(x/2.1)+.07*math.cos(y/1.6)-.03*(x-3)/3+random.uniform(-.008,.008):.6f}' for x in range(7)) for y in range(7)]
s('\n#*# <---------------------- SAVE_CONFIG ---------------------->\n#*# DO NOT EDIT THIS BLOCK OR BELOW. The contents are auto-generated.\n#*#')
for name in ('default','textured'):
    s(f'#*# [bed_mesh {name}]\n#*# version = 1\n#*# points =\n'+'\n'.join('#*# \t'+r for r in rows)+'''
#*# x_count = 7
#*# y_count = 7
#*# mesh_x_pps = 2
#*# mesh_y_pps = 2
#*# algo = bicubic
#*# tension = 0.2
#*# min_x = 30.0
#*# max_x = 319.98
#*# min_y = 30.0
#*# max_y = 319.98
#*#''')
open(R+'/data/config/printer.cfg','w').write('\n'.join(o))
open(R+'/data/config/moonraker.conf','w').write(f'''[server]
host: 127.0.0.1
port: 7125
klippy_uds_address: {R}/klippy.sock
[machine]
provider: none
validate_service: False
[authorization]
trusted_clients:
  127.0.0.1
cors_domains:
  *
[history]
[octoprint_compat]
[job_queue]
[file_manager]
enable_object_processing: False
[webcam bed]
service: mjpegstreamer-adaptive
stream_url: /webcam/?action=stream
snapshot_url: /webcam/?action=snapshot
target_fps: 15
[webcam nozzle]
service: mjpegstreamer
stream_url: /webcam/?action=stream
snapshot_url: /webcam/?action=snapshot
rotation: 180
[power light]
type: klipper_device
object_name: output_pin relay
[spoolman]
server: http://127.0.0.1:7912
''')
# print files
from PIL import Image,ImageDraw
def thumb(z,c):
    im=Image.new('RGBA',(z,z),(0,0,0,0)); d=ImageDraw.Draw(im); q=z/10
    d.polygon([(5*q,1*q),(9*q,3*q),(9*q,7*q),(5*q,9*q),(1*q,7*q),(1*q,3*q)],fill=c); d.polygon([(5*q,1*q),(9*q,3*q),(5*q,5*q),(1*q,3*q)],fill=tuple(min(255,v+60) for v in c))
    b=io.BytesIO(); im.save(b,'PNG'); return base64.b64encode(b.getvalue()).decode()
def gfile(path,layers,parts,color,tools=1,dwell=False):
    g=['; HEADER_BLOCK_START','; generated by OrcaSlicer 2.3.2 on 2026-12-20 at 10:00:00',f'; total layer number: {layers}',f'; max_z_height: {layers*.2:.2f}','; HEADER_BLOCK_END']
    for z in (32,300):
        t=thumb(z,color); g+=['; THUMBNAIL_BLOCK_START',f'; thumbnail begin {z}x{z} {len(t)}']+['; '+t[i:i+78] for i in range(0,len(t),78)]+['; thumbnail end','; THUMBNAIL_BLOCK_END']
    objs=[(80+90*(i%3),90+100*(i//3)) for i in range(parts)]
    for i,(x,y) in enumerate(objs): g.append(f'EXCLUDE_OBJECT_DEFINE NAME=part_{i} CENTER={x},{y} POLYGON=[[{x-25},{y-25}],[{x+25},{y-25}],[{x+25},{y+25}],[{x-25},{y+25}]]')
    g+=['G90','M83','G21']; e_tot=0
    for l in range(layers):
        z=.2*(l+1); g+=[';LAYER_CHANGE',f';Z:{z:.2f}',f'SET_PRINT_STATS_INFO CURRENT_LAYER={l+1}' if l else f'SET_PRINT_STATS_INFO TOTAL_LAYER={layers} CURRENT_LAYER=1',f'G1 Z{z:.2f} F900']
        for i,(x,y) in enumerate(objs):
            if tools>1: g.append(f'T{i%tools}')
            g.append(f'EXCLUDE_OBJECT_START NAME=part_{i}')
            for r,ty in ((22,'Outer wall'),(21.5,'Inner wall')):
                r*=1-.35*l/layers*(i%2); g.append(';TYPE:'+ty); N=48
                for k in range(N+1):
                    a=2*math.pi*k/N; rr=r*(1+.12*math.sin(5*a+l/6)); X=x+rr*math.cos(a); Y=y+rr*math.sin(a)
                    if k==0: g.append(f'G1 X{X:.3f} Y{Y:.3f} F18000')
                    else: L=2*math.pi*r/N; e_tot+=L*.033; g.append(f'G1 X{X:.3f} Y{Y:.3f} E{L*.033:.5f}'+(f' F{4800 if ty=="Outer wall" else 9000}' if k==1 else ''))
            g.append(';TYPE:Sparse infill' if l%8 else ';TYPE:Solid infill'); st=4 if l%8 else 1.2; v=-13
            while v<13:
                h=13; a,b=((x+v,y-h),(x+v,y+h)) if l%2 else ((x-h,y+v),(x+h,y+v)); g+=[f'G1 X{a[0]:.3f} Y{a[1]:.3f} F18000',f'G1 X{b[0]:.3f} Y{b[1]:.3f} E{26*.033:.5f} F12000']; e_tot+=26*.033; v+=st
            g.append(f'EXCLUDE_OBJECT_END NAME=part_{i}')
    g+=[f'; filament used [mm] = {e_tot:.2f}',f'; filament used [g] = {e_tot*.00298:.2f}',f'; estimated printing time (normal mode) = {layers*parts//20}m 12s','; layer_height = 0.2','; initial_layer_print_height = 0.2','; nozzle_diameter = 0.4','; filament_type = '+';'.join(['ABS']*tools),'; filament_settings_id = "Generic ABS"','; nozzle_temperature_initial_layer = 60','; first_layer_bed_temperature = 40','; filament_colour = '+';'.join(['#ff4040','#40c060','#4080ff','#f0b020','#ffffff','#303030'][:tools])]
    os.makedirs(os.path.dirname(path),exist_ok=True); open(path,'w').write('\n'.join(g)+'\n')
G=R+'/data/gcodes/'
gfile(G+'Voron_Design_Cube_v7.gcode',40,1,(230,60,60)); gfile(G+'dock_brackets_x6.gcode',60,6,(60,140,240),6); gfile(G+'functional/cable chain links.gcode',30,3,(80,190,110)); gfile(G+'functional/tall_vase.gcode',400,2,(240,170,40))
