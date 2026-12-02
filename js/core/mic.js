/* js/core/mic.js · BDAY.mic, the optional breath detector (SPEC 6.5.5). Never required. */
(function (BDAY) {
  'use strict';
  var noop = function () {};
  var failedThisVisit = false, st = 'idle', run = null, token = 0, offVis = null;

  function setState(s) { st = s; BDAY.state.mic = s; }
  function hasAC() { return !!(window.AudioContext || window.webkitAudioContext); }
  function call(fn, arg) { if (typeof fn === 'function') { try { fn(arg); } catch (e) { BDAY.util.fault('core:mic', e); } } }

  function teardown() {
    if (!run) return;
    var r = run;
    run = null;
    if (r.offFrame) r.offFrame();
    if (r.stream) { try { r.stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) { /* ignore */ } }
    [r.src, r.lp, r.an, r.mute].forEach(function (n) { if (n) { try { n.disconnect(); } catch (e) { /* ignore */ } } });
  }
  function fail(reason, o) {
    if (st === 'failed' || st === 'blown') return;
    failedThisVisit = true;
    teardown();
    setState('failed');
    call(o && o.onState, 'failed');
    call(o && o.onFail, reason);
  }
  function rmsOf(an, buf) {
    var sum = 0, i;
    if (an.getFloatTimeDomainData) {
      an.getFloatTimeDomainData(buf);
      for (i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    } else {
      var b = new Uint8Array(buf.length);
      an.getByteTimeDomainData(b);
      for (i = 0; i < b.length; i++) { var x = (b[i] - 128) / 128; sum += x * x; }
    }
    return Math.sqrt(sum / buf.length);
  }

  BDAY.mic = {
    available: function () {
      return !failedThisVisit && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) &&
        window.isSecureContext === true && hasAC();
    },
    start: function (o) {
      o = o || {};
      var timeoutMs = o.timeoutMs == null ? 8000 : o.timeoutMs, sustainMs = o.sustainMs == null ? 350 : o.sustainMs;
      var calibrateMs = o.calibrateMs == null ? 400 : o.calibrateMs, cutoffHz = o.cutoffHz == null ? 600 : o.cutoffHz;
      var minLevel = o.minLevel == null ? 0.12 : o.minLevel, floorFactor = o.floorFactor == null ? 3 : o.floorFactor;
      if (st === 'asking' || st === 'calibrating' || st === 'listening') return;
      teardown();
      var my = ++token;
      if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) || !hasAC()) { fail('unsupported', o); return; }
      if (window.isSecureContext !== true) { fail('insecure', o); return; }
      var ctx = BDAY.audio.context();
      if (!ctx) { BDAY.audio.unlock(); ctx = BDAY.audio.context(); }
      if (!ctx) { fail('unsupported', o); return; }
      if (!offVis) {
        offVis = BDAY.on('visibility', function (d) {
          if (d.hidden && run && (st === 'asking' || st === 'calibrating' || st === 'listening')) fail('hidden', run.o);
        });
      }
      setState('asking');
      run = { o: o };
      call(o.onState, 'asking');
      var p;
      try {
        p = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      } catch (e) { fail('error', o); return; }
      p.then(function (stream) {
        if (my !== token || !run) { try { stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) { /* ignore */ } return; }
        var r = run;
        r.stream = stream;
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(noop);
        r.src = ctx.createMediaStreamSource(stream);
        r.lp = ctx.createBiquadFilter();
        r.lp.type = 'lowpass';
        r.lp.frequency.value = cutoffHz;
        r.an = ctx.createAnalyser();
        r.an.fftSize = 1024;
        r.mute = ctx.createGain();
        r.mute.gain.value = 0;
        r.src.connect(r.lp); r.lp.connect(r.an); r.an.connect(r.mute); r.mute.connect(ctx.destination);
        var buf = new Float32Array(r.an.fftSize), t = 0, floorSum = 0, floorN = 0, floor = 0, over = 0, listenT = 0;
        setState('calibrating');
        call(o.onState, 'calibrating');
        r.offFrame = BDAY.clock.frame(function (dt) {
          if (run !== r) return false;
          var rms = rmsOf(r.an, buf);
          t += dt;
          if (st === 'calibrating') {
            floorSum += rms; floorN += 1;
            if (t >= calibrateMs) {
              floor = floorN ? floorSum / floorN : 0;
              setState('listening');
              call(o.onState, 'listening');
            }
            return true;
          }
          listenT += dt;
          var threshold = Math.max(minLevel, floorFactor * floor);
          call(o.onLevel, BDAY.util.clamp((rms - floor) / Math.max(1e-6, threshold - floor), 0, 1.5));
          over = rms >= threshold ? over + dt : 0;
          if (over >= sustainMs) {
            teardown();
            setState('blown');
            call(o.onState, 'blown');
            call(o.onBlow);
            return false;
          }
          if (listenT >= timeoutMs) { fail('timeout', o); return false; }
          return true;
        });
      }, function (err) {
        if (my !== token) return;
        var n = err && err.name;
        fail(n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError' ? 'denied'
          : n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError' ? 'no-device' : 'error', o);
      });
    },
    stop: function () {
      token++;
      teardown();
      if (st !== 'blown' && st !== 'failed') setState('stopped');
    }
  };
  Object.defineProperty(BDAY.mic, 'state', { enumerable: true, get: function () { return st; } });
  BDAY.state.mic = st;
})(window.BDAY = window.BDAY || {});
