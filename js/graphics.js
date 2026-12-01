// GraphicsManager：畫面品質集中管理（渲染器、色調映射、色彩管理、陰影、抗鋸齒、後製：SSAO／Bloom／景深／暗角、畫質分級）
// 畫質：ultra（極致）／high（高）／mid（中）／low（低）。HDRI 環境光在 js/env.js（每個時段自己的 HDRI）。
import * as THREE from 'three';

// v57：兩層陰影（近的細、遠的大）。第 2 盞太陽只拿來算遠處的影子，不另外照亮；只有場景裡剛好兩盞太陽（HIGH／ULTRA）才走這段
export function installCascade() {
  const k = 'lights_fragment_begin', src = THREE.ShaderChunk[k]; if (src.includes('CASCADE2')) return;
  const a = src.indexOf('#pragma unroll_loop_start', src.indexOf('NUM_DIR_LIGHTS > 0')), b = src.indexOf('#pragma unroll_loop_end', a) + '#pragma unroll_loop_end'.length;
  THREE.ShaderChunk[k] = src.slice(0, a) + `#if NUM_DIR_LIGHTS == 2 && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2 // CASCADE2
	directionalLight = directionalLights[ 0 ];
	getDirectionalLightInfo( directionalLight, directLight );
	if ( directLight.visible && receiveShadow ) {
		vec3 c0 = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w, e0 = abs( c0 * 2.0 - 1.0 );
		float edge = max( max( e0.x, e0.y ), e0.z ), m = smoothstep( 0.82, 0.98, edge ), sh = 1.0;
		if ( m < 1.0 ) { directionalLightShadow = directionalLightShadows[ 0 ]; sh = getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] ); }
		if ( m > 0.0 ) { directionalLightShadow = directionalLightShadows[ 1 ]; sh = mix( sh, getShadow( directionalShadowMap[ 1 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 1 ] ), m ); }
		directLight.color *= sh;
	}
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	#else
	` + src.slice(a, b) + `
	#endif
` + src.slice(b);
}

// v58：空氣感：遠處用指數霧、越高越薄、朝太陽那邊偏太陽色（只有 HIGH／ULTRA）
export function installAtmosphere() {
  const k = 'fog_fragment'; if (THREE.ShaderChunk[k].includes('ATMOS')) return;
  const src = THREE.ShaderChunk[k];
  THREE.ShaderChunk[k] = `#if defined( USE_FOG ) && ( defined( STANDARD ) || defined( LAMBERT ) ) && ! defined( FOG_EXP2 ) && NUM_DIR_LIGHTS > 0 // ATMOS
	{
		vec3 aV = - vViewPosition, aUp = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz;
		float aH = max( cameraPosition.y + dot( aV, aUp ), 0.0 ), aD = max( vFogDepth - fogNear * 0.6, 0.0 );
		float aF = ( 1.0 - exp( - pow( aD / ( fogFar * 0.68 ), 1.25 ) ) ) * mix( 1.0, exp( - aH / 520.0 ), 0.55 );
		float aS = pow( max( dot( normalize( aV ), directionalLights[ 0 ].direction ), 0.0 ), 6.0 );
		vec3 aC = mix( fogColor, fogColor * 0.35 + directionalLights[ 0 ].color * 0.32, aS * 0.6 );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, aC, clamp( aF, 0.0, 1.0 ) );
	}
#else
` + src + `
#endif`;
}
export const QUALITY = {
  ultra: { pr: 2, shadow: 4096, ssao: true, ssaoSamples: 16, ssaoBlend: 0.75, bloom: true, dof: true, msaa: 4, postPR: 2, label: 'ULTRA' },
  high: { pr: 2, shadow: 2048, ssao: true, ssaoSamples: 12, ssaoBlend: 0.6, bloom: true, dof: false, msaa: 4, postPR: 1.5, label: 'HIGH' },
  mid: { pr: 1.5, shadow: 1024, ssao: false, bloom: true, dof: false, msaa: 2, postPR: 1.25, label: 'MEDIUM' },
  low: { pr: 1.5, shadow: 0, ssao: false, bloom: false, dof: false, msaa: 0, postPR: 1, label: 'LOW' },
};

// v56：這個瀏覽器用什麼在畫 3D。soft＝沒用到顯示卡（硬體加速被關掉，全靠 CPU，會像當機）；weak＝內建顯示卡
export function gpuInfo() {
  const mk = (o) => { try { return document.createElement('canvas').getContext('webgl2', o); } catch (e) { return null; } };
  const gl = mk({ powerPreference: 'high-performance' }); if (!gl) return { name: '', none: true, soft: true, weak: true };
  const x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  const strict = mk({ powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  const soft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(name) || (!strict && !/NVIDIA|GeForce|AMD|Radeon|Intel|Apple|Adreno|Mali|PowerVR/i.test(name)); // 名字看得出是真顯示卡就不算（第二個畫面可能只是記憶體不夠開不起來）
  for (const g of [gl, strict]) g?.getExtension('WEBGL_lose_context')?.loseContext();
  return { name, soft, weak: soft || (/Intel/i.test(name) && !/Arc/i.test(name)) };
}
export function createRenderer(canvas, quality) {
  const Q = QUALITY[quality] || QUALITY.high;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low' || window.devicePixelRatio < 2, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, Q.pr)); // 最高 2 倍
  renderer.shadowMap.enabled = Q.shadow > 0;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; // 柔和陰影
  renderer.toneMapping = THREE.ACESFilmicToneMapping; // 色調映射（曝光由 env.js 依時段調整 toneMappingExposure）
  renderer.outputColorSpace = THREE.SRGBColorSpace;   // 色彩管理
  return { renderer, Q };
}

// 太陽陰影解析度
export function setupShadows(sun, Q) {
  if (!Q.shadow) { sun.castShadow = false; return; }
  sun.shadow.mapSize.set(Q.shadow, Q.shadow);
  if (Q.shadow >= 4096) sun.shadow.radius = 2;
}

// 後製：RenderPass → SSAO(GTAO) → Bloom → 景深 → OutputPass → 暗角
export async function createPost(renderer, scene, camera, Q) {
  if (!Q.bloom) return null;
  const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { UnrealBloomPass }, { OutputPass }, { ShaderPass }, { VignetteShader }] = await Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/GTAOPass.js'), import('three/addons/postprocessing/UnrealBloomPass.js'),
    import('three/addons/postprocessing/OutputPass.js'), import('three/addons/postprocessing/ShaderPass.js'),
    import('three/addons/shaders/VignetteShader.js'),
  ]);
  const w = window.innerWidth, h = window.innerHeight;
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: Q.msaa });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(Math.min(renderer.getPixelRatio(), Q.postPR));
  composer.setSize(w, h);
  composer.addPass(new RenderPass(scene, camera));
  let gtao = null;
  if (Q.ssao) { // 環境光遮蔽（角落、車底、輪拱比較暗）
    gtao = new GTAOPass(scene, camera, w, h);
    gtao.updateGtaoMaterial({ radius: 1.2, distanceExponent: 1.6, thickness: 2.0, scale: 1.0, samples: Q.ssaoSamples });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    gtao.blendIntensity = Q.ssaoBlend;
    const ov = gtao.overrideVisibility.bind(gtao); // 樹葉立牌是透空的，算角落陰影時要先藏起來（不然會變一塊方形黑影）
    gtao.overrideVisibility = () => { ov(); scene.traverse((o) => { if (o.userData.noAO) o.visible = false; }); };
    composer.addPass(gtao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.45, 1.6); // 車燈、路燈這種很亮的東西會發光
  // v71 光暈上限：太亮的點（大燈照到很近的東西）光暈會糊成一大塊白色方塊
  { const h = bloom.materialHighPassFilter, a = 'vec4 texel = texture2D( tDiffuse, vUv );'; if (h && h.fragmentShader.includes(a)) { h.fragmentShader = h.fragmentShader.replace(a, a + ' texel.rgb = min( texel.rgb, vec3( 7.0 ) );'); h.needsUpdate = true; } }
  composer.addPass(bloom);
  let bokeh = null;
  if (Q.dof) { // 景深：對焦在卡車，遠景稍微柔一點（駕駛座不開）
    const { BokehPass } = await import('three/addons/postprocessing/BokehPass.js');
    bokeh = new BokehPass(scene, camera, { focus: 20, aperture: 0.00012, maxblur: 0.006 }); composer.addPass(bokeh);
  }
  composer.addPass(new OutputPass());
  const vignette = new ShaderPass(VignetteShader); // 暗角：畫面四周稍微暗一點，像電影鏡頭
  vignette.uniforms.offset.value = 1.0; vignette.uniforms.darkness.value = 0.92;
  composer.addPass(vignette);
  return { composer, gtao, bloom, vignette, bokeh, slow: 0, setSize(a, b) { composer.setSize(a, b); } };
}

// 每一格更新後製參數（晚上光暈強一點、景深對焦距離）
export function updatePost(post, { night, focusDist, cabView }) {
  post.bloom.strength = 0.3 + night * 0.55;
  if (post.bokeh) { const u = post.bokeh.uniforms; u.focus.value = focusDist || 20; u.maxblur.value = cabView ? 0 : 0.006; }
}
