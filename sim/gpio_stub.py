# Turns src/linux/gpio.c and analog.c into ones that need no hardware: outputs do nothing, inputs read "triggered".
import re,sys
p=sys.argv[1]
g=open(p+'/src/linux/gpio.c').read()
def body(name,new):
    global g
    g,n=re.subn(r'(\n'+name+r'\([^)]*\)\n\{\n).*?(\n\}\n)',lambda m:m[1]+new+m[2],g,flags=re.S); assert n==1,name
body('gpio_out_reset','    g.line->state = !!val;')
body('gpio_out_write','    g.line->state = !!val;')
body('gpio_in_reset','')
body('gpio_in_read','    return 1;')
g=re.sub(r'static int\nget_chip_fd.*?\n\}\n','',g,flags=re.S)
g=re.sub(r'static void\ngpio_release_line.*?\n\}\n','',g,flags=re.S)
g=g.replace('static int gpio_chip_fd[16] = {\n    -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1,\n};','')
open(p+'/src/linux/gpio.c','w').write(g)
