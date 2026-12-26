let e = import ./env.nix; in e.fw.overrideAttrs (o: { postPatch = (o.postPatch or "") + ''
  chmod -R u+w . ; ${e.py}/bin/python3 -I ${./gpio_stub.py} . ''; })
