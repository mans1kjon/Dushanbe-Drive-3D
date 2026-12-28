import * as THREE from 'three';

export function createInterior(car) {
  const interior = new THREE.Group();
  car.add(interior);

  const mat = (color, roughness=.72, metalness=0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const dark = mat(0x111820), soft = mat(0x202a32), leather = mat(0x242a2e);
  const trim = mat(0x9a7950,.38,.55), screen = new THREE.MeshStandardMaterial({
    color:0x142b32, emissive:0x1b5962, emissiveIntensity:.7, roughness:.3
  });
  const addBox = (w,h,d,material,x,y,z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true;
    interior.add(m); return m;
  };

  // Dashboard and centre console, positioned behind the windscreen.
  addBox(1.72,.24,.52,soft,0,1.04,-.72);
  addBox(.66,.34,.42,dark,0,.82,-.53);
  addBox(.38,.19,.025,screen,0,1.12,-.47);
  addBox(.5,.08,.12,trim,0,.91,-.48);
  for (const x of [-.52,.52]) {
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(.105,.105,.025,32),dark);
    gauge.rotation.x=Math.PI/2; gauge.position.set(x,1.16,-.45); interior.add(gauge);
    const face = new THREE.Mesh(new THREE.CircleGeometry(.082,32),mat(0x9db6bb,.35));
    face.position.set(x,1.16,-.432); interior.add(face);
  }
  // Steering wheel: visible from the driver's seat.
  const wheelMat=mat(0x080b0e,.42);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.235,.026,10,48),wheelMat);
  rim.position.set(0,1.25,-.17); interior.add(rim);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.055,24),trim);
  hub.rotation.x=Math.PI/2; hub.position.set(0,1.25,-.17); interior.add(hub);
  for (const a of [0,2.1,4.18]) {
    const spoke=new THREE.Mesh(new THREE.BoxGeometry(.025,.22,.035),wheelMat);
    spoke.position.set(Math.sin(a)*.12,1.25+Math.cos(a)*.12,-.17);
    spoke.rotation.z=-a; interior.add(spoke);
  }
  // Seats and door trim, kept low enough not to obstruct the road view.
  for (const x of [-.48,.48]) {
    addBox(.58,.16,.62,leather,x,.72,.63);
    const back=addBox(.58,.72,.16,leather,x,1.12,.88);
    back.rotation.x=-.08;
    addBox(.08,.48,.12,soft,x*1.82,1.15,.08);
  }
  addBox(.26,.13,.55,soft,0,.65,.2);
  addBox(.2,.12,.28,trim,0,.73,.05);

  return {
    setVisible(value) { interior.visible=value; }
  };
}
