// Tuning overlay injected before </body> in apps/staging/website.html.
//
// Renders absolutely-positioned sliders that mutate window.__afaEngine.setConfig
// against the REAL hybrid particle engine. Gated on ?tune=1 in the URL so the
// regular staging page stays clean. Knob defaults mirror GAME_CONFIG in
// apps/mobile/app/fluid-shell/FluidShell.tsx so values translate one-to-one
// back into source via the "copy values" button.
//
// The overlay is dependency-free vanilla JS so it ships in every build.

export const TUNE_INJECT = `
<style>
  #afa-tune { position: fixed; top: 12px; right: 12px; z-index: 99999;
    background: rgba(28,28,26,0.92); color: #fafafa; padding: 14px 16px;
    border-radius: 12px; width: 320px; max-height: 92vh; overflow-y: auto;
    font: 12px/1.4 -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
    box-shadow: 0 10px 40px rgba(0,0,0,0.35); }
  #afa-tune h3 { margin: 0 0 8px; font-size: 11px; letter-spacing: 1.4px;
    text-transform: uppercase; color: #f7e9c9; }
  #afa-tune .row { display: grid; grid-template-columns: 1fr 56px;
    gap: 6px 10px; align-items: center; margin-bottom: 4px; }
  #afa-tune label { color: rgba(250,250,250,0.78); font-size: 11px; }
  #afa-tune .val { font-variant-numeric: tabular-nums; font-weight: 600; text-align: right; }
  #afa-tune input[type=range] { grid-column: span 2; width: 100%; accent-color: #f7e9c9; }
  #afa-tune .actions { display: flex; gap: 6px; margin-top: 8px; }
  #afa-tune button { flex: 1; padding: 6px 8px; border-radius: 6px;
    border: 1px solid rgba(255,255,255,0.18); background: rgba(255,255,255,0.06);
    color: #fafafa; font-size: 11px; cursor: pointer; }
  #afa-tune button:hover { background: rgba(255,255,255,0.12); }
  #afa-tune .note { margin-top: 8px; font-size: 10px; color: rgba(250,250,250,0.55); line-height: 1.3; }
  #afa-tune .status { margin-top: 4px; font-size: 10px; color: rgba(250,250,250,0.5); }
</style>
<div id="afa-tune"><h3>tuning · hybrid engine</h3><div class="status" id="afa-tune-status">waiting for engine…</div></div>
<script>
  (function () {
    if (new URLSearchParams(location.search).get('tune') !== '1') {
      var el = document.getElementById('afa-tune');
      if (el) el.remove();
      return;
    }
    var KNOBS = [
      { key: 'SPLAT_RADIUS',                     min: 0.05, max: 0.8,  step: 0.01, val: 0.36, dp: 2 },
      { key: 'SPLAT_INTENSITY',                  min: 0.5,  max: 12.0, step: 0.1,  val: 4.8,  dp: 1 },
      { key: 'SEGMENT_PARTICLES_PER_SUBSAMPLE',  min: 16,   max: 512,  step: 4,    val: 288,  dp: 0 },
      { key: 'PARTICLES_PER_SPLAT',              min: 16,   max: 512,  step: 4,    val: 80,   dp: 0 },
      { key: 'SPRITE_PX',                        min: 2,    max: 64,   step: 1,    val: 10,   dp: 0 },
      { key: 'MASS_DECAY',                       min: 0.01, max: 2.0,  step: 0.01, val: 0.4,  dp: 2 },
      { key: 'VELOCITY_DISSIPATION',             min: 0,    max: 12,   step: 0.1,  val: 4.5,  dp: 1 },
      { key: 'OPACITY_K',                        min: 0.2,  max: 6.0,  step: 0.05, val: 1.5,  dp: 2 },
      { key: 'ABSORB_SCALE',                     min: 0.2,  max: 4.0,  step: 0.05, val: 1.0,  dp: 2 },
      { key: 'SHADING_STRENGTH',                 min: 0,    max: 1,    step: 0.02, val: 1.0,  dp: 2 },
      { key: 'WET_SHEEN',                        min: 0,    max: 2,    step: 0.02, val: 0.2,  dp: 2 },
      { key: 'MIX_STRENGTH',                     min: 0.05, max: 1.0,  step: 0.05, val: 0.5,  dp: 2 },
    ];
    var fmt = function (v, dp) { return dp > 0 ? v.toFixed(dp) : String(Math.round(v)); };
    var panel = document.getElementById('afa-tune');
    var status = document.getElementById('afa-tune-status');
    var DEFAULTS = {};
    KNOBS.forEach(function (k) {
      DEFAULTS[k.key] = k.val;
      var row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = '<label>' + k.key + '</label><span class="val" id="v-' + k.key + '">' + fmt(k.val, k.dp) + '</span><input type="range" id="r-' + k.key + '" min="' + k.min + '" max="' + k.max + '" step="' + k.step + '" value="' + k.val + '">';
      panel.appendChild(row);
    });
    var actions = document.createElement('div');
    actions.className = 'actions';
    actions.innerHTML = '<button id="afa-reset">reset</button><button id="afa-copy">copy values</button>';
    panel.appendChild(actions);
    var note = document.createElement('div');
    note.className = 'note';
    note.textContent = 'Mutates window.__afaEngine.setConfig live. SIM_RESOLUTION / MAX_PARTICLES are init-time only — reload to change those.';
    panel.appendChild(note);

    function currentCfg() {
      var cfg = {};
      KNOBS.forEach(function (k) { cfg[k.key] = parseFloat(document.getElementById('r-' + k.key).value); });
      return cfg;
    }
    function apply(partial) {
      var eng = window.__afaEngine;
      if (eng && typeof eng.setConfig === 'function') eng.setConfig(partial);
    }
    function waitForEngine() {
      if (window.__afaEngine) {
        status.textContent = 'engine connected · live tuning active';
        apply(currentCfg());
        return;
      }
      setTimeout(waitForEngine, 200);
    }
    waitForEngine();
    KNOBS.forEach(function (k) {
      var slider = document.getElementById('r-' + k.key);
      var out = document.getElementById('v-' + k.key);
      slider.addEventListener('input', function () {
        var v = parseFloat(slider.value);
        out.textContent = fmt(v, k.dp);
        var p = {}; p[k.key] = v; apply(p);
      });
    });
    document.getElementById('afa-reset').addEventListener('click', function () {
      KNOBS.forEach(function (k) {
        var slider = document.getElementById('r-' + k.key);
        slider.value = DEFAULTS[k.key];
        slider.dispatchEvent(new Event('input'));
      });
    });
    document.getElementById('afa-copy').addEventListener('click', async function () {
      var lines = KNOBS.map(function (k) {
        var v = parseFloat(document.getElementById('r-' + k.key).value);
        return '  ' + k.key + ': ' + fmt(v, k.dp) + ',';
      });
      var text = 'const GAME_CONFIG: Partial<FluidConfig> = {\\n' + lines.join('\\n') + '\\n};';
      try { await navigator.clipboard.writeText(text); status.textContent = 'copied to clipboard'; }
      catch (e) { console.log(text); status.textContent = 'copy failed (see console)'; }
    });
  })();
</script>
`;
