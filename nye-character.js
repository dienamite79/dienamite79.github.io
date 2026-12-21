(() => {
  'use strict';

  const stage = document.querySelector('.character-stage');
  const drawing = stage?.querySelector('img');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // Pivots and silhouettes are traced in the 1289 × 657 original photograph.
  // Each limb retains the full continuous pencil outline across its joints.
  const hip = [683, 554];
  const headPivot = [370, 393];
  const nearLeg = [[673, 562], [907, 550], [1177, 593]];
  const farLeg = [[714, 517], [949, 404], [1121, 473]];
  const nearArm = [[395, 493], [353, 542], [290, 456]];
  const farArm = [[485, 393], [611, 349], [763, 419]];
  const layers = [
    { name: 'farLeg', joints: farLeg, blends: [39, 15],
      outline: [[696,518],[731,479],[748,483],[769,471],[799,452],[823,431],[861,398],[920,355],[1010,350],[1213,365],[1214,512],[1030,511],[937,457],[892,487],[842,516],[825,528],[754,525],[703,533]] },
    { name: 'nearLeg', joints: nearLeg, blends: [40, 14],
      outline: [[621,617],[643,579],[677,541],[698,522],[730,523],[765,517],[807,522],[850,514],[905,507],[949,505],[1097,539],[1186,559],[1210,545],[1233,514],[1288,510],[1288,655],[940,642],[811,610],[689,615]] },
    { name: 'seat',
      outline: [[621,615],[646,569],[695,515],[741,482],[765,479],[758,509],[755,532],[746,555],[727,580],[705,594],[664,610]] },
    { name: 'farArm', joints: farArm, blends: [24],
      outline: [[451,387],[492,356],[576,318],[651,312],[747,356],[826,405],[827,437],[800,454],[781,469],[761,475],[740,471],[722,439],[632,388],[568,387],[553,402],[510,421],[462,411]] },
    { name: 'nearArm', joints: nearArm, blends: [24],
      outline: [[237,426],[263,425],[299,417],[316,414],[317,426],[332,431],[343,456],[358,472],[365,469],[371,452],[399,451],[443,499],[424,532],[397,549],[371,589],[333,586],[294,556],[260,497],[237,467]] },
    { name: 'torso',
      outline: [[454,370],[473,372],[495,365],[551,377],[570,389],[624,396],[738,469],[745,486],[731,498],[701,525],[676,551],[648,589],[628,616],[611,622],[492,581],[408,537],[379,519],[357,483],[359,450],[397,451],[440,455],[449,430],[435,402],[448,377]] },
    { name: 'head', joints: [headPivot], blends: [26],
      outline: [[193,8],[238,8],[261,91],[312,113],[367,101],[418,96],[490,138],[520,207],[518,302],[487,358],[441,373],[423,378],[441,400],[455,410],[447,454],[447,462],[398,459],[367,450],[364,440],[348,404],[316,414],[279,423],[237,430],[186,425],[125,384],[114,302],[137,199],[208,154]] },
    { name: 'leftStar', outline: [[5,254],[87,254],[86,339],[5,340]] },
    { name: 'topStar', outline: [[432,8],[505,8],[505,70],[432,70]] },
    { name: 'rightStar', outline: [[514,154],[580,155],[581,222],[515,221]] }
  ];

  const radians = degrees => degrees * Math.PI / 180;
  const degrees = radians => radians * 180 / Math.PI;
  const mix = (a, b, t) => a + (b - a) * t;
  const limit = t => Math.min(1, Math.max(0, t));
  const smooth = t => { t = limit(t); return t * t * (3 - 2 * t); };
  const within = (t, from, to) => smooth((t - from) / (to - from));
  const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const direction = (a, b) => degrees(Math.atan2(b[1] - a[1], b[0] - a[0]));
  const pathValue = (points, t) => {
    let i = 1;
    while (i < points.length - 1 && t > points[i][0]) i++;
    const a = points[i - 1], b = points[i];
    return mix(a[1], b[1], within(t, a[0], b[0]));
  };

  // A bone maps an original pivot to its posed location in poster coordinates.
  function bone(source, target, angle, scale) {
    const c = Math.cos(radians(angle)) * scale, s = Math.sin(radians(angle)) * scale;
    return [c, s, -s, c, target[0] - c * source[0] + s * source[1],
      target[1] - s * source[0] - c * source[1]];
  }
  function point(m, p) {
    return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
  }

  // Two-link inverse kinematics keeps each planted foot fixed while the hip
  // passes over it, then follows the separate lift and roll of the swing foot.
  function placeLeg(joints, torso, ankle, shoeAngle, scale) {
    const [a, b, c] = joints;
    const root = point(torso, a);
    const upperLength = distance(a, b) * scale, lowerLength = distance(b, c) * scale;
    const reach = Math.max(0.001, distance(root, ankle));
    const length = Math.min(upperLength + lowerLength - 0.00001,
      Math.max(Math.abs(upperLength - lowerLength) + 0.00001, reach));
    const x = (ankle[0] - root[0]) / reach, y = (ankle[1] - root[1]) / reach;
    const along = (upperLength ** 2 - lowerLength ** 2 + length ** 2) / (2 * length);
    const out = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2));
    const knee = [root[0] + x * along + y * out, root[1] + y * along - x * out];
    const end = [root[0] + x * length, root[1] + y * length];
    return [bone(a, root, direction(root, knee) - direction(a, b), scale),
      bone(b, knee, direction(knee, end) - direction(b, c), scale), bone(c, end, shoeAngle, scale)];
  }

  function placeArm(joints, torso, upperAngle, lowerAngle, scale) {
    const [a, b, c] = joints;
    const upper = bone(a, point(torso, a), upperAngle - direction(a, b), scale);
    const lower = bone(b, point(upper, b), lowerAngle - direction(b, c), scale);
    return [upper, lower];
  }

  const stepTime = 0.37;
  const settleTime = 2.25;
  const standingScale = 0.53;
  const finishX = 655;
  function plantedFoot(step, offset, stride, startX, scale, isNear, steps) {
    const phase = step + offset;
    const cycle = Math.floor(phase / 2) * 2;
    const time = phase - cycle;
    const swing = limit(time - 1);
    const contact = cycle + 0.5 - offset + 2 * smooth(swing);
    const x = startX + stride * contact;
    const depth = smooth(contact / steps);
    const lift = Math.sin(swing * Math.PI);
    const angle = 88 - 19 * lift + 7 * Math.sin(swing * Math.PI * 2);
    const sole = (isNear ? 94 : 84) * scale;
    return { x, y: mix(isNear ? 463 : 447,isNear ? 607 : 587,depth) - sole - 37 * lift, angle };
  }

  function pose(seconds, startX, steps) {
    const walkTime = steps * stepTime;
    const seat = limit((seconds - walkTime) / settleTime);
    const step = Math.min(steps, seconds / stepTime);
    const stride = (finishX - startX) / steps;
    const wave = Math.cos(step * Math.PI);
    const bob = Math.sin(step * Math.PI) ** 2;
    // He approaches across the floor on a diagonal. The increase in scale
    // begins with his first steps, and the floor recedes into the distance.
    const depth = smooth(step / steps);
    const scale = seat ? pathValue([[0,standingScale],[.19,.56],[.43,.67],[.65,.81],[.86,.955],[1,1]], seat)
      : mix(.345,standingScale,depth);
    const hx = seat ? pathValue([[0,finishX],[.16,638],[.4,543],[.53,553],[.69,611],[.87,676],[1,hip[0]]], seat)
      : startX + step * stride;
    const hy = seat ? pathValue([[0,404],[.14,418],[.43,545],[.53,558],[.70,552],[1,hip[1]]], seat)
      : mix(291,404,depth) - 6 * bob;
    const angle = seat ? pathValue([[0,65],[.12,72],[.29,59],[.46,38],[.63,20],[.82,5],[1,0]], seat)
      : 65 + 2 * Math.sin(step * Math.PI);
    const torso = bone(hip, [hx, hy], angle, scale);
    const nod = seat ? pathValue([[0,20],[.15,30],[.43,22],[.64,12],[.88,-2],[1,0]], seat)
      : 20 + 2.5 * Math.sin(step * Math.PI);
    const head = bone(headPivot, point(torso, headPivot), nod, scale);
    const poses = { torso: [torso], seat: [torso], head: [head, torso] };
    for (const [name, joints, isNear] of [['nearLeg', nearLeg, true], ['farLeg', farLeg, false]]) {
      const foot = plantedFoot(step, isNear ? 0 : 1, stride, startX, seat ? standingScale : scale, isNear, steps);
      const extension = within(seat, isNear ? 0.21 : 0.32, isNear ? 0.92 : 0.86);
      const end = joints[2];
      const ankle = [mix(foot.x, end[0], extension), mix(foot.y, end[1], extension)
        - (isNear ? 20 : 31) * Math.sin(extension * Math.PI)];
      if (seat) {
        if (!isNear) {
          // Take the trailing slipper forward before dropping the hips. This
          // leaves room for the knee instead of folding the shin over the thigh.
          ankle[0] = pathValue([[0,foot.x],[.08,foot.x+16],[.22,717],[.31,754],
            [.44,782],[.55,832],[.7,945],[.85,1062],[1,end[0]]],seat);
          ankle[1] = pathValue([[0,587-84*standingScale],[.13,507],[.23,516],
            [.32,537],[.48,518],[.73,471],[1,end[1]]],seat);
        }
        const root = point(torso,joints[0]);
        const max = (distance(joints[0],joints[1])+distance(joints[1],joints[2])) * scale;
        const reach = max * mix(isNear ? .96 : .90,1,within(seat,.8,1));
        const dx = Math.sqrt(Math.max(0,reach ** 2 - (ankle[1]-root[1]) ** 2));
        ankle[0] = Math.min(ankle[0],root[0]+dx);
      }
      poses[name] = placeLeg(joints, torso, ankle, mix(foot.angle, 0, extension), scale);
    }
    const nUpper = seat ? pathValue([[0,122],[.26,127],[.50,113],[.65,123],[.82,135],[1,direction(...nearArm)]], seat) : 92 + 30 * wave;
    const nLower = seat ? pathValue([[0,92],[.23,106],[.50,104],[.61,113],[.72,157],[.82,195],[.94,232],[1,360+direction(nearArm[1],nearArm[2])]], seat) : 64 + 28 * wave;
    const fUpper = seat ? pathValue([[0,79],[.24,54],[.45,12],[.7,-11],[1,direction(...farArm)]], seat) : 98 - 19 * wave;
    const fLower = seat ? pathValue([[0,57],[.23,46],[.52,13],[.72,20],[1,direction(farArm[1],farArm[2])]], seat) : 74 - 17 * wave;
    poses.nearArm = placeArm(nearArm, torso, nUpper, nLower, scale);
    poses.farArm = placeArm(farArm, torso, fUpper, fLower, scale);
    const stars = ['leftStar','topStar','rightStar'];
    stars.forEach((name, i) => {
      const appear = within(seat, .66 + i * .045, .90 + i * .045);
      const m = head.slice();
      m[5] += 12 * (1 - appear);
      poses[name] = [m];
      poses[name].alpha = appear;
    });
    return poses;
  }

  function layerBounds(layer) {
    const xs = layer.outline.map(p => p[0]), ys = layer.outline.map(p => p[1]);
    const x = Math.min(...xs) - 1, y = Math.min(...ys) - 1;
    return { x, y, w: Math.max(...xs) - x + 2, h: Math.max(...ys) - y + 2 };
  }

  function makeAtlas(image) {
    const atlas = document.createElement('canvas');
    atlas.width = 1400;
    let x = 2, y = 2, row = 0;
    const regions = layers.map(layer => {
      const box = layerBounds(layer);
      if (x + box.w + 2 > atlas.width) { x = 2; y += row + 4; row = 0; }
      const region = { ...box, u: x, v: y };
      x += box.w + 4; row = Math.max(row, box.h);
      return region;
    });
    atlas.height = y + row + 2;
    const ctx = atlas.getContext('2d');
    for (let i = 0; i < layers.length; i++) {
      const { x, y, u, v } = regions[i];
      ctx.save();
      ctx.translate(u - x, v - y);
      ctx.beginPath();
      layers[i].outline.forEach(([px, py]) => ctx.lineTo(px, py));
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(image, 0, 0);
      ctx.restore();
    }
    return { atlas, regions };
  }

  function jointBlend(position, before, joint, after, width) {
    const a = distance(before, joint), b = distance(joint, after);
    const dx = (joint[0]-before[0])/a + (after[0]-joint[0])/b;
    const dy = (joint[1]-before[1])/a + (after[1]-joint[1])/b;
    const along = ((position[0]-joint[0])*dx + (position[1]-joint[1])*dy) / Math.hypot(dx,dy);
    return smooth(0.5 + along / (width * 2));
  }

  // The mesh bends the crayon texture itself. Only the short strips around
  // each knee, elbow, ankle and the base of the skull share adjacent bones.
  function weights(layer, p) {
    if (layer.name === 'head') {
      const neck = smooth((p[1] - 397 + (p[0] - 370) * .62) / 45);
      // The neck is a narrow wedge underneath the drawn jaw.
      const belowJaw = smooth((p[1] - (401 - .40 * (p[0] - 350))) / 12);
      const jaw = (p[0] >= 343 && p[0] < 456) ? neck * belowJaw : 0;
      return [1 - jaw, jaw, 0];
    }
    if (!layer.joints) return [1,0,0];
    const [a,b,c] = layer.joints;
    const elbow = jointBlend(p, a, b, c, layer.blends[0]);
    if (layer.blends.length === 1) return [1-elbow,elbow,0];
    const shoe = smooth(.5 + ((p[0]-c[0]) * (c[0]-b[0]) + (p[1]-c[1])*(c[1]-b[1])) /
      (distance(b,c) * layer.blends[1] * 2));
    return [1-elbow, elbow*(1-shoe), elbow*shoe];
  }

  function makeMesh(layer, region, atlas) {
    const { x, y, w, h, u, v } = region;
    const cols = layer.joints ? Math.ceil(w / 18) : 1;
    const rows = layer.joints ? Math.ceil(h / 16) : 1;
    const vertices = [], indices = [];
    for (let j=0; j<=rows; j++) {
      for (let i=0; i<=cols; i++) {
        const dx = w*i/cols, dy = h*j/rows;
        const p = [x+dx, y+dy];
        vertices.push(...p, (u+dx)/atlas.width, (v+dy)/atlas.height, ...weights(layer,p));
        if (i<cols && j<rows) {
          const a = j*(cols+1) + i, b=a+1, c=a+cols+1, d=c+1;
          indices.push(a,b,c,c,b,d);
        }
      }
    }
    return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
  }

  function renderer(canvas, image) {
    const gl = canvas.getContext('webgl', { alpha:true, antialias:true, premultipliedAlpha:true, depth:false });
    if (!gl) return null;
    const shaders = [];
    const program = gl.createProgram();
    function shader(kind, source) {
      const s = gl.createShader(kind);
      gl.shaderSource(s, source); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(program, s); shaders.push(s);
    }
    shader(gl.VERTEX_SHADER, `
      attribute vec2 sourcePoint;
      attribute vec2 sourceUV;
      attribute vec3 influence;
      uniform mat3 firstBone, secondBone, thirdBone;
      uniform vec2 origin, sceneSize;
      varying vec2 uv;
      void main() {
        vec3 p = vec3(sourcePoint, 1.);
        vec2 world = (firstBone*p*influence.x + secondBone*p*influence.y + thirdBone*p*influence.z).xy;
        vec2 screen = (world-origin) / sceneSize;
        gl_Position = vec4(screen.x*2.-1.,1.-screen.y*2.,0.,1.);
        uv = sourceUV;
      }`);
    shader(gl.FRAGMENT_SHADER, `
      precision mediump float;
      varying vec2 uv;
      uniform sampler2D crayon;
      uniform float opacity;
      void main() { gl_FragColor = texture2D(crayon,uv) * opacity; }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const u = name => gl.getUniformLocation(program,name);
    const points = gl.getAttribLocation(program,'sourcePoint'), texcoords = gl.getAttribLocation(program,'sourceUV'),
      influences = gl.getAttribLocation(program,'influence');
    [points, texcoords, influences].forEach(attrib => gl.enableVertexAttribArray(attrib));
    const bones = ['firstBone','secondBone','thirdBone'].map(u);
    const origin = u('origin'), sceneSize = u('sceneSize'), opacity = u('opacity');
    const { atlas, regions } = makeAtlas(image);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const sprites = layers.map((layer,i) => {
      const mesh = makeMesh(layer, regions[i], atlas);
      const vb=gl.createBuffer(), ib=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,vb); gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
      return { layer, vb, ib, count:mesh.indices.length };
    });
    return {
      resize(box, stageBox) {
        const pixels = Math.min(window.devicePixelRatio || 1,1.5, 3200/box.width);
        canvas.width = Math.max(1,Math.round(box.width*pixels));
        canvas.height = Math.max(1,Math.round(box.height*pixels));
        const ratio = 1289 / stageBox.width;
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.uniform2f(origin,(box.left-stageBox.left)*ratio,(box.top-stageBox.top)*ratio);
        gl.uniform2f(sceneSize,box.width*ratio,box.height*ratio);
      },
      draw(poses) {
        gl.clear(gl.COLOR_BUFFER_BIT);
        for (const { layer, vb, ib, count } of sprites) {
          const matrices = poses[layer.name];
          if (matrices.alpha === 0) continue;
          gl.uniform1f(opacity,matrices.alpha ?? 1);
          bones.forEach((uniform,i) => {
            const [a,b,c,d,x,y] = matrices[Math.min(i,matrices.length-1)];
            gl.uniformMatrix3fv(uniform,false,[a,b,0,c,d,0,x,y,1]);
          });
          gl.bindBuffer(gl.ARRAY_BUFFER,vb);
          gl.vertexAttribPointer(points,2,gl.FLOAT,false,28,0);
          gl.vertexAttribPointer(texcoords,2,gl.FLOAT,false,28,8);
          gl.vertexAttribPointer(influences,3,gl.FLOAT,false,28,16);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
          gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
        }
      },
      release() {
        sprites.forEach(({vb,ib}) => { gl.deleteBuffer(vb); gl.deleteBuffer(ib); });
        gl.deleteTexture(texture); gl.deleteProgram(program);
        shaders.forEach(s => gl.deleteShader(s));
      }
    };
  }

  function play(signal) {
    if (!drawing || signal?.aborted || reducedMotion.matches) return Promise.resolve();
    return new Promise(resolve => {
      let painter, canvas, frame, done = false;
      let ready = drawing.complete && drawing.naturalWidth > 0;

      function finish() {
        if (done) return;
        done = true;
        cancelAnimationFrame(frame);
        stage.classList.remove('is-walking');
        signal?.removeEventListener('abort',finish);
        reducedMotion.removeEventListener('change',finish);
        document.removeEventListener('visibilitychange',visibility);
        window.removeEventListener('resize',resize);
        canvas?.removeEventListener('webglcontextlost',finish);
        canvas?.remove();
        try { painter?.release(); } finally { resolve(); }
      }

      function resize() {
        painter.resize(canvas.getBoundingClientRect(),stage.getBoundingClientRect());
      }

      function visibility() {
        if (document.hidden) {
          if (canvas) finish();
        } else {
          start();
        }
      }

      function start() {
        if (done || !ready || document.hidden || canvas) return;
        try {
          canvas = document.createElement('canvas');
          canvas.setAttribute('aria-hidden','true');
          stage.append(canvas);
          canvas.addEventListener('webglcontextlost',finish,{once:true});
          painter = renderer(canvas,drawing);
          if (!painter) { finish(); return; }
          const bounds = stage.getBoundingClientRect();
          if (!bounds.width) { finish(); return; }
          const startX = -Math.max(0,bounds.left) * 1289 / bounds.width - 250;
          // Finish with the front foot planted ahead, whatever the viewport width.
          const steps = Math.max(4,2*Math.round((finishX-startX)/290));
          resize();
          window.addEventListener('resize',resize);
          let began;
          function tick(now) {
            if (began === undefined) began = now;
            const seconds = (now-began)/1000;
            if (seconds >= steps*stepTime + settleTime) { finish(); return; }
            try {
              painter.draw(pose(seconds,startX,steps));
              frame = requestAnimationFrame(tick);
            } catch { finish(); }
          }
          frame = requestAnimationFrame(tick);
        } catch {
          // The original image is the final frame even if graphics setup fails.
          finish();
        }
      }

      // Mask the resting pose in the same task in which the coordinator reveals
      // the stage, including when the image still needs to be decoded.
      stage.classList.add('is-walking');
      signal?.addEventListener('abort',finish,{once:true});
      reducedMotion.addEventListener('change',finish);
      document.addEventListener('visibilitychange',visibility);
      if (ready) {
        start();
      } else {
        drawing.decode().then(() => { ready = true; start(); },finish);
      }
    });
  }

  let entrance;
  window.playNyeCharacter = signal => entrance ??= play(signal);
})();
