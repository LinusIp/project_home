/* Hovli Explorer · baked: models whose light was computed in Blender (blender/bake_web.py). Each part is a Draco glb with one
   mesh per finish plus a light map; here the finish gets its sharp texture from explore-look.js and its light from the map.
   Real-time lights no longer touch these surfaces, except the sun in daylight mode. Exposes window.HX_BAKED. */
(function(){
'use strict';
const T = THREE, CDN = 'https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/libs/draco/';
/* shared by every baked surface: how much of the baked light shows, and how much of the live sun */
const LIGHT = {bake:{value:1}, live:{value:0}};
const SHINE = new Set(['amber', 'holo', 'ui0', 'ui1', 'ui2', 'tag0', 'tag1', 'led', 'shade', 'bulb', 'fire', 'ledGreen', 'ledBlue', 'headlamp', 'taillamp', 'screen', 'film', 'flame']), GLASS = new Set(['glass', 'glassLit', 'gh', 'road']), LEAVES = new Set(['olea', 'leafA', 'leafB', 'fir']);

/* the finish of a baked surface: texture × baked light, with reflections that fade where the bake is dark */
function surface(src, map, range){
  const m = new T.MeshStandardMaterial({map:src.map, color:src.color.clone(), roughness:src.roughness, metalness:src.metalness, side:src.side, lightMap:map, lightMapIntensity:range}); m.envMapIntensity = src.envMapIntensity; m.name = src.name;
  const tri = src.userData.tri && !/^(art|board)/.test(src.name);
  m.customProgramCacheKey = () => 'baked' + (tri ? '-tri' : '');
  m.onBeforeCompile = sh => {
    sh.uniforms.uBake = LIGHT.bake; sh.uniforms.uLive = LIGHT.live;
    if(tri) window.HX_LOOK.triplanarShader(sh, src.userData.tri);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBake, uLive;')
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\nreflectedLight.directDiffuse *= uLive; reflectedLight.directSpecular *= uLive; irradiance = vec3(0.0);')
      .replace('#include <lights_fragment_maps>', `
        vec3 bakedLight = texture2D( lightMap, vUv2 ).rgb * lightMapIntensity * uBake;
        irradiance += bakedLight * PI;
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          float lum = dot( bakedLight, vec3( .3, .59, .11 ) ), lit = clamp( mix( lum * 1.6, .12 + lum * 3.0, metalnessFactor ) + uLive * .35, 0.0, 1.6 );   // metal has only its reflections to show
          radiance += getIBLRadiance( geometry.viewDir, geometry.normal, material.roughness ) * lit;
        #endif`); };
  return m; }

let gltf = null, tex = null;
function loaders(){ if(gltf) return; const d = new T.DRACOLoader(); d.setDecoderPath(CDN); gltf = new T.GLTFLoader(); gltf.setDRACOLoader(d); tex = new T.TextureLoader(); }
const get = (l, url) => new Promise((ok, no) => l.load(url, ok, undefined, () => no(new Error('could not load ' + url))));
/* fetches one part and returns {group, meta}; finish(name) looks up the page's own material */
async function load(part, version, finish, small){ loaders(); const inside = part.startsWith('cut_');
  const v = '?v=' + version, at = 'models/' + part, [meta, model, map] = await Promise.all([fetch(at + '.json' + v).then(r => { if(!r.ok) throw new Error(part + ' has no bake'); return r.json(); }), get(gltf, at + '.glb' + v), get(tex, at + (small ? '-s' : '') + '.webp' + v)]);
  map.flipY = false; map.encoding = T.sRGBEncoding; map.minFilter = map.magFilter = T.LinearFilter; map.generateMipmaps = false;   // no mipmaps: neighbours in the map are strangers in the house
  const group = new T.Group(), leaf = new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide}), glow = [];
  leaf.customProgramCacheKey = () => 'leaf' + inside;
  leaf.onBeforeCompile = sh => { sh.uniforms.uBake = LIGHT.bake; sh.uniforms.uLive = LIGHT.live; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBake, uLive;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= (uBake + uLive) * ' + (inside ? '2.4' : '1.5') + ';'); };
  model.scene.updateMatrixWorld(true); model.scene.traverse(o => { if(!o.isMesh) return; let n = o.name.replace(/_?\d+$/, m => /^(art|ui|tag)/.test(o.name) ? m : ''); const src = finish(n) || finish(o.name) || (n = (o.parent && o.parent.name) || n, finish(n)); if(!src){ console.warn('no finish for', o.name); return; }
    const g = o.geometry, isArt = /^(art|board)/.test(n), mesh = new T.Mesh(g); mesh.name = n;
    if(LEAVES.has(n)) mesh.material = leaf;
    else if(SHINE.has(n) || GLASS.has(n)) { mesh.material = src; if(n === 'flame') mesh.renderOrder = 3; }
    else { if(!isArt) g.setAttribute('uv2', g.attributes.uv); if(src.map && !g.attributes.uv) g.setAttribute('uv', g.attributes.uv2); mesh.material = surface(src, map, meta.range); }
    mesh.castShadow = !GLASS.has(n) && !SHINE.has(n); mesh.receiveShadow = !SHINE.has(n); mesh.matrixAutoUpdate = false; group.add(mesh); });
  return {group, meta, map}; }

window.HX_BAKED = {load, LIGHT};
})();
