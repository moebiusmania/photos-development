import{t}from"./Pass.F5j9tsDA.js";import{$ as e,S as s,U as r,Z as i,o,t as a}from"./stage.B7Cdot2F.js";import{n}from"./village.DqOPPD90.js";function c(c,l){let u=new a(c,{aspect:1.2,fov:42,orbit:{yaw:0,pitch:0}}),d=n();u.scene.add(d.scene),u.fly([0,1.9,5.6],[0,2.75,0],0);let f=new e(1,1,{type:s,samples:4}),p={image:{value:f.texture},size:{value:new i(1,1)},centre:{value:new i},radius:{value:1}},m=new t(new r({uniforms:p,vertexShader:`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,fragmentShader:`
      uniform sampler2D image; uniform vec2 size; uniform vec2 centre; uniform float radius; varying vec2 vUv;
      vec3 tone(vec2 uv){ return clamp(sRGBTransferOETF(vec4(texture2D(image, uv).rgb, 1.0)).rgb, 0.0, 1.0); }
      void main(){
        vec2 away = vUv * size - centre;
        float d = length(away) / radius;
        if (d < 1.0) {
          // Dentro la lente: positivo e un po’ ingrandito.
          gl_FragColor = vec4(tone((centre + away * (0.72 + 0.1 * d * d)) / size), 1.0);
        } else {
          // Fuori: negativo, con la maschera arancione delle pellicole a colori.
          vec3 negative = pow(1.0 - tone(vUv), vec3(1.9)) * vec3(0.98, 0.62, 0.34) + vec3(0.11, 0.035, 0.04);
          gl_FragColor = vec4(negative, 1.0);
        }
      }`,depthTest:!1})),h=new i(.62,.56),g=h.clone(),_=!1,v=t=>{let e=c.getBoundingClientRect();h.set((t.clientX-e.left)/e.width,(t.clientY-e.top)/e.height),_=!0},y=c.parentElement??c;y.addEventListener(`pointermove`,v),y.addEventListener(`pointerdown`,v);let b=0;u.onFrame(t=>{o()||(b+=t),d.update(b),_||h.set(.6+Math.sin(b*.35)*.24,.62+Math.sin(b*.55)*.12),g.lerp(h,1-Math.exp(-t*(_?12:3)));let{clientWidth:e,clientHeight:s}=c,r=l.offsetWidth/2;l.style.transform=`translate(${g.x*e-r}px, ${g.y*s-r}px)`,p.size.value.set(e,s),p.centre.value.set(g.x*e,(1-g.y)*s),p.radius.value=r}),u.render=()=>{let{renderer:t}=u,e=t.getDrawingBufferSize(new i);(f.width!==e.x||f.height!==e.y)&&f.setSize(e.x,e.y),t.setRenderTarget(f),t.render(u.scene,u.camera),t.setRenderTarget(null),m.render(t)},c.parentElement?.classList.add(`is-ready`)}export{c as startHero};