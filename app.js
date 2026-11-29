(() => {
  const ROOT_SPECS = [
    { pc: 0, label: 'C', letter: 0, alter: 0 }, { pc: 1, label: 'Db', letter: 1, alter: -1 },
    { pc: 2, label: 'D', letter: 1, alter: 0 }, { pc: 3, label: 'Eb', letter: 2, alter: -1 },
    { pc: 4, label: 'E', letter: 2, alter: 0 }, { pc: 5, label: 'F', letter: 3, alter: 0 },
    { pc: 6, label: 'Gb', letter: 4, alter: -1 }, { pc: 7, label: 'G', letter: 4, alter: 0 },
    { pc: 8, label: 'Ab', letter: 5, alter: -1 }, { pc: 9, label: 'A', letter: 5, alter: 0 },
    { pc: 10, label: 'Bb', letter: 6, alter: -1 }, { pc: 11, label: 'B', letter: 6, alter: 0 }
  ];
  const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const NATURAL_PC = new Array(0, 2, 4, 5, 7, 9, 11);
  const INSTRUMENTS = ['Cathedral Choir', 'String Ensemble', 'Pipe Organ'];
  const MODE_ORDER = ['Dorian', 'Hypodorian', 'Aeolian', 'Hypoaeolian', 'Phrygian', 'Hypophrygian'];
  const MODES = {
    Dorian:       { intervals: new Array(0, 2, 3, 5, 7, 9, 10), hypo: false },
    Hypodorian:   { intervals: new Array(0, 2, 3, 5, 7, 9, 10), hypo: true  },
    Aeolian:      { intervals: new Array(0, 2, 3, 5, 7, 8, 10), hypo: false },
    Hypoaeolian:  { intervals: new Array(0, 2, 3, 5, 7, 8, 10), hypo: true  },
    Phrygian:     { intervals: new Array(0, 1, 3, 5, 7, 8, 10), hypo: false },
    Hypophrygian: { intervals: new Array(0, 1, 3, 5, 7, 8, 10), hypo: true  }
  };
  const MELODY_PATTERN = [
    { deg: 0, oct: 0 }, { deg: 2, oct: 0 }, { deg: 4, oct: 0 }, { deg: 3, oct: 0 },
    { deg: 2, oct: 0 }, { deg: 1, oct: 0 }, { deg: 0, oct: 0 }, { deg: 4, oct: 0 },
    { deg: 6, oct: 0 }, { deg: 5, oct: 0 }, { deg: 4, oct: 0 }, { deg: 3, oct: 0 },
    { deg: 4, oct: 0 }, { deg: 4, oct: 0 },
    { deg: 4, oct: 0 }, { deg: 6, oct: 0 }, { deg: 0, oct: 1 }, { deg: 6, oct: 0 },
    { deg: 5, oct: 0 }, { deg: 4, oct: 0 }, { deg: 3, oct: 0 }, { deg: 4, oct: 0 },
    { deg: 2, oct: 0 }, { deg: 3, oct: 0 }, { deg: 4, oct: 0 }, { deg: 2, oct: 0 },
    { deg: 1, oct: 0 }, { deg: 0, oct: 0 }
  ];
  const TEMPERAMENTS = {
    Equal:       new Array(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
    Pythagorean: new Array(0, -9.78, 3.91, -5.87, 7.82, -1.96, -11.73, 1.96, -7.82, 5.87, -3.91, 9.78)
  };
  const CADENCE_STEPS = new Array(7, 13, 21, 27);
  const PHRASE_STARTS = new Array(0, 8, 14, 22);

  const state = {
    mode: 'Phrygian', rootPc: 10, hypoOctaveUp: false, triadQuality: 'minor',
    temperament: 'Equal', a4Hz: 440, tempo: 54, timeSignature: '4/4',
    compoundPattern: 'long-short', noteSustain: 105, loop: true, retrograde: false,
    abLoop: false, loopA: 6, loopB: 9, t1Rule: 'alt-sup-inf', t1Pos: 2,
    t2Rule: 'alt-inf-sup', t2Pos: 2, droneContinuous: true, revMix: 0.35, revDecay: 2.4,
    voices: [
      { id: 'm1', name: 'M-Voice 1 (Melody)', instrument: 'Cathedral Choir', vol: 0.85, pan: -0.15, oct: 0, solo: false, rests: new Array(28).fill(false) },
      { id: 'm2', name: 'M-Voice 2 (Mirror)', instrument: 'Cathedral Choir', vol: 0.72, pan: 0.15,  oct: 0, solo: false, rests: new Array(28).fill(false) },
      { id: 't1', name: 'T-Voice 1 (Bell 1)', instrument: 'Cathedral Choir', vol: 0.75, pan: -0.45, oct: 0, solo: false, rests: new Array(28).fill(false) },
      { id: 't2', name: 'T-Voice 2 (Bell 2)', instrument: 'Cathedral Choir', vol: 0.75, pan: 0.45,  oct: 0, solo: false, rests: new Array(28).fill(false) },
      { id: 'dr', name: 'Drone (Pedal)',      instrument: 'Cathedral Choir', vol: 0.85, pan: 0.0,   oct: 0, solo: false, rests: new Array(28).fill(false) }
    ]
  };

  let isPlaying = false, isPaused = false, isHolding = false, wasPlayingBeforeHold = false;
  let currentStep = 0, playSessionId = 0, stepTimeoutId = null;
  let audioCtx = null, masterVoiceBus = null, masterExprGain = null, dryGain = null, wetGain = null, convolver = null;
  let activeDroneState = null, activeHoldNodes = [];

  const $ = (id) => document.getElementById(id);
  function showToast(msg) {
    const el = $('toast'); if (!el) return;
    el.textContent = msg; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function spellPitchClass(pc, preferredDegree = null) {
    const rootSpec = ROOT_SPECS[state.rootPc], scale = MODES[state.mode].intervals;
    const rel = ((pc - state.rootPc) + 12) % 12;
    let deg = preferredDegree;
    if (deg === null) {
      const idx = scale.indexOf(rel);
      deg = idx !== -1 ? idx : (rel === 6 ? 4 : (rel === 1 ? 1 : (rel === 8 ? 5 : null)));
    }
    if (deg !== null) {
      const letterIdx = (rootSpec.letter + deg) % 7;
      let diff = (pc - NATURAL_PC[letterIdx] + 12) % 12;
      if (diff > 6) diff -= 12;
      const suffixes = { '-2': 'bb', '-1': 'b', '0': '', '1': '#', '2': '##' };
      if (suffixes[String(diff)] !== undefined) {
        return { step: LETTERS[letterIdx], alter: diff, label: LETTERS[letterIdx] + suffixes[String(diff)] };
      }
    }
    const fb = ROOT_SPECS[pc];
    return { step: fb.label, alter: fb.alter, label: fb.label };
  }

  function midiToName(midi, preferredDegree = null) {
    const pc = ((midi % 12) + 12) % 12;
    let oct = Math.floor(midi / 12) - 1;
    const sp = spellPitchClass(pc, preferredDegree);
    if (sp.step === 'C' && sp.alter < 0 && pc === 11) oct += 1;
    if (sp.step === 'B' && sp.alter > 0 && pc === 0) oct -= 1;
    return sp.label + oct;
  }

  function midiToFreq(midi) {
    const semi = (((midi % 12) - state.rootPc) + 12) % 12;
    const cents = (TEMPERAMENTS[state.temperament] || TEMPERAMENTS.Equal)[semi] || 0;
    return 440 * Math.pow(2, (midi - 69 + cents / 100) / 12);
  }

  function getTriadIntervals() {
    return state.triadQuality === 'fifth' ? new Array(0, 7) : new Array(0, 3, 7);
  }

  function getStepDurationSec(stepIdx) {
    const q = 60 / state.tempo;
    if (state.timeSignature === '4/4') return CADENCE_STEPS.includes(stepIdx) ? q * 1.5 : q;
    const eighth = q / 2, even = stepIdx % 2 === 0;
    return state.compoundPattern === 'long-short' ? (even ? eighth * 2 : eighth) : (even ? eighth : eighth * 2);
  }

  function pickTintinnabuliNote(targetMidi, pool, rule, pos, stepIdx) {
    const dir = rule === 'superior' ? 'sup' : (rule === 'inferior' ? 'inf' : (rule === 'alt-sup-inf' ? (stepIdx % 2 === 0 ? 'sup' : 'inf') : (stepIdx % 2 === 0 ? 'inf' : 'sup')));
    if (dir === 'sup') {
      const above = pool.filter(n => n > targetMidi);
      return above[Math.min(pos - 1, above.length - 1)] || targetMidi + 12;
    }
    const below = pool.filter(n => n < targetMidi).reverse();
    return below[Math.min(pos - 1, below.length - 1)] || targetMidi - 12;
  }

  function computeArrangement() {
    const modeObj = MODES[state.mode], scale = modeObj.intervals, isHypo = modeObj.hypo;
    const rootBase = 48 + state.rootPc + ((isHypo && state.hypoOctaveUp) ? 12 : 0);
    const triadInts = getTriadIntervals(), pool = [];
    for (let oct = 1; oct <= 8; oct++) triadInts.forEach(iv => pool.push(oct * 12 + state.rootPc + iv));
    pool.sort((a, b) => a - b);

    return MELODY_PATTERN.map((pat, i) => {
      const octOff = (isHypo && pat.deg >= 4 && pat.oct === 0) ? pat.oct - 1 : pat.oct;
      const m1Raw = rootBase + scale[pat.deg] + octOff * 12;
      const m2Deg = (pat.deg - 2 + 7) % 7;
      const m2Raw = rootBase + scale[m2Deg] + (pat.deg < 2 ? octOff - 1 : octOff) * 12;
      return {
        stepIdx: i,
        m1: m1Raw + state.voices[0].oct * 12,
        m2: m2Raw + state.voices[1].oct * 12,
        t1: pickTintinnabuliNote(m1Raw, pool, state.t1Rule, state.t1Pos, i) + state.voices[2].oct * 12,
        t2: pickTintinnabuliNote(m1Raw, pool, state.t2Rule, state.t2Pos, i) + state.voices[3].oct * 12,
        dr: (rootBase - 12) + state.voices[4].oct * 12,
        m1Deg: pat.deg, m2Deg, dur: getStepDurationSec(i)
      };
    });
  }

  function getOrderedStepIndices() {
    const arr = Array.from({ length: 28 }, (_, i) => i);
    return state.retrograde ? arr.reverse() : arr;
  }

  function getStartStep() {
    const hasAb = state.abLoop && state.loopB > state.loopA;
    return state.retrograde ? (hasAb ? state.loopB : 27) : (hasAb ? state.loopA : 0);
  }

  function ensureAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      masterExprGain = audioCtx.createGain();
      dryGain = audioCtx.createGain();
      wetGain = audioCtx.createGain();
      convolver = audioCtx.createConvolver();
      rebuildImpulse();
      masterExprGain.connect(dryGain);
      masterExprGain.connect(convolver);
      convolver.connect(wetGain);
      dryGain.connect(audioCtx.destination);
      wetGain.connect(audioCtx.destination);
      updateReverbGains();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (!masterVoiceBus) {
      masterVoiceBus = audioCtx.createGain();
      masterVoiceBus.connect(masterExprGain);
    }
  }

  function rebuildImpulse() {
    if (!audioCtx || !convolver) return;
    const rate = audioCtx.sampleRate, len = Math.max(1, Math.floor(rate * state.revDecay));
    const buf = audioCtx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    }
    convolver.buffer = buf;
  }

  function updateReverbGains() {
    if (!dryGain || !wetGain) return;
    dryGain.gain.value = 1 - state.revMix * 0.5;
    wetGain.gain.value = state.revMix;
  }

  function isVoiceAudible(idx) {
    const anySolo = state.voices.some(v => v.solo);
    return anySolo ? state.voices[idx].solo : true;
  }

  function synthesizeTone(ctx, dest, freq, startTime, duration, instrument, gainVal, panVal, continuous = false, isDrone = false) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(panVal, startTime);
    const env = ctx.createGain();

    if (isDrone) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
(() => {
  const ROOT_SPECS = [
    { pc: 0, label: 'C', letter: 0, alter: 0 }, { pc: 1, label: 'Db', letter: 1, alter: -1 },
    { pc: 2, label: 'D', letter: 1, alter: 0 }, { pc: 3, label: 'Eb', letter: 2, alter: -1 },
    { pc: 4, label: 'E', letter: 2, alter: 0 }, { pc: 5, label: 'F', letter: 3, alter: 0 },
    { pc: 6, label: 'Gb', letter: 4, alter: -1 }, { pc: 7, label: 'G', letter: 4, alter: 0 },
    { pc: 8, label: 'Ab', letter: 5, alter: -1 }, { pc: 9, label: 'A', letter: 5, alter: 0 },
    { pc: 10, label: 'Bb', letter: 6, alter: -1 }, { pc: 11, label: 'B', letter: 6, alter: 0 }
  ];
  const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const NATURAL_PC = new Array(0, 2, 4, 5, 7, 9, 11);
  const INSTRUMENTS = ['Cathedral Choir', 'String Ensemble', 'Pipe Organ'];
  const MODE_ORDER = ['Dorian', 'Hypodorian', 'Aeolian', 'Hypoaeolian', 'Phrygian', 'Hypophrygian'];
  const MODES = {
    Dorian:       { intervals: new Array(0, 2, 3, 5, 7, 9, 10), hypo: false },
    Hypodorian:   { intervals: new Array(0, 2, 3, 5, 7, 9, 10), hypo: true  },
    Aeolian:      { intervals: new Array(0, 2, 3, 5, 7, 8, 10), hypo: false },
    Hypoaeolian:  { intervals: new Array(0, 2, 3, 5, 7, 8, 10), hypo: true  },
    Phrygian:     { intervals: new Array(0, 1, 3, 5, 7, 8, 10), hypo: false },
    Hypophrygian: { intervals: new Array(0, 1, 3, 5, 7, 8, 10), hypo: true  }
  };
  const MELODY_PATTERN = [
    { deg: 0, oct: 0 }, { deg: 2, oct: 0 }, { deg: 4, oct: 0 }, { deg: 3, oct: 0 },
    { deg: 2, oct: 0 }, { deg: 1, oct: 0 }, { deg: 0, oct: 0 }, { deg: 4, oct: 0 },
    { deg: 6, oct: 0 }, { deg: 5, oct: 0 }, { deg: 4, oct: 0 }, { deg: 3, oct: 0 },
    { deg: 4, oct: 0 }, { deg: 4, oct: 0 },
    { deg: 4, oct: 0 }, { deg: 6, oct: 0 }, { deg: 0, oct: 1 }, { deg: 6, oct: 0 },
    { deg: 5, oct: 0 }, { deg: 4, oct: 0 }, { deg: 3, oct: 0 }, { deg: 4, oct: 0 },
    { deg: 2, oct: 0 }, { deg: 3, oct: 0 }, { deg: 4, oct: 0 }, { deg: 2, oct: 0 },
    { deg: 1, oct: 0 }, { deg: 0, oct: 0 }
  ];
  const TEMPERAMENTS = {
    Equal:       new Array(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
    Pythagorean: new Array(0, -9.78, 3.91, -5.87, 7.82, -1.96, -11.73, 1.96, -7.82, 5.87, -3.91, 9.78)
  };
  const CADENCE_STEPS = new Array(7, 13, 21, 27);
  const PHRASE_STARTS = new Array(0, 8, 14, 22);

  const state = {
    mode: 'Phrygian', rootPc: 10, hypoOctaveUp: false, triadQuality: 'minor',
    temperament: 'Equal', a4Hz: 440, tempo: 54, timeSignature: '4/4',
    compoundPattern: 'long-short', noteSustain: 105, loop: true, retrograde: false,
    abLoop: false, loopA: 6, loopB: 9, t1Rule: 'alt-sup-inf', t1Pos: 2,
    t2Rule: 'alt-inf-sup', t2Pos: 2, droneContinuous: true, revMix: 0.35, revDecay: 2.4,
    voices: [
      { id: 'm1', name: 'M-Voice 1 (Melody)', instrument: 'Cathedral Choir', vol: 0.85, pan: -0.15, oct: 0, solo: false, rests: new Array(28).fill(false) },
      { id: 'm2', name: 'M-Voice 2 (Mirror)', instrument: 'Cathedral Choir', vol: 0.72, pan: 0.15,  oct: 0, solo: false, rests: new Array(28).fill(false) },
      { id: 't1', name: 'T-Voice 1 (Bell 1)', instrument: 'Cathedral Choir', vol: 0.75, pan: -0.45, oct: 0, solo: false, rests: new Array(28).fill(false) },
      { id: 't2', name: 'T-Voice 2 (Bell 2)', instrument: 'Cathedral Choir', vol: 0.75, pan: 0.45,  oct: 0, solo: false, rests: new Array(28).fill(false) },
      { id: 'dr', name: 'Drone (Pedal)',      instrument: 'Cathedral Choir', vol: 0.85, pan: 0.0,   oct: 0, solo: false, rests: new Array(28).fill(false) }
    ]
  };

  let isPlaying = false, isPaused = false, isHolding = false, wasPlayingBeforeHold = false;
  let currentStep = 0, playSessionId = 0, stepTimeoutId = null;
  let audioCtx = null, masterVoiceBus = null, masterExprGain = null, dryGain = null, wetGain = null, convolver = null;
  let activeDroneState = null, activeHoldNodes = [];

  const $ = (id) => document.getElementById(id);
  function showToast(msg) {
    const el = $('toast'); if (!el) return;
    el.textContent = msg; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function spellPitchClass(pc, preferredDegree = null) {
    const rootSpec = ROOT_SPECS[state.rootPc], scale = MODES[state.mode].intervals;
    const rel = ((pc - state.rootPc) + 12) % 12;
    let deg = preferredDegree;
    if (deg === null) {
      const idx = scale.indexOf(rel);
      deg = idx !== -1 ? idx : (rel === 6 ? 4 : (rel === 1 ? 1 : (rel === 8 ? 5 : null)));
    }
    if (deg !== null) {
      const letterIdx = (rootSpec.letter + deg) % 7;
      let diff = (pc - NATURAL_PC[letterIdx] + 12) % 12;
      if (diff > 6) diff -= 12;
      const suffixes = { '-2': 'bb', '-1': 'b', '0': '', '1': '#', '2': '##' };
      if (suffixes[String(diff)] !== undefined) {
        return { step: LETTERS[letterIdx], alter: diff, label: LETTERS[letterIdx] + suffixes[String(diff)] };
      }
    }
    const fb = ROOT_SPECS[pc];
    return { step: fb.label, alter: fb.alter, label: fb.label };
  }

  function midiToName(midi, preferredDegree = null) {
    const pc = ((midi % 12) + 12) % 12;
    let oct = Math.floor(midi / 12) - 1;
    const sp = spellPitchClass(pc, preferredDegree);
    if (sp.step === 'C' && sp.alter < 0 && pc === 11) oct += 1;
    if (sp.step === 'B' && sp.alter > 0 && pc === 0) oct -= 1;
    return sp.label + oct;
  }

  function midiToFreq(midi) {
    const semi = (((midi % 12) - state.rootPc) + 12) % 12;
    const cents = (TEMPERAMENTS[state.temperament] || TEMPERAMENTS.Equal)[semi] || 0;
    return 440 * Math.pow(2, (midi - 69 + cents / 100) / 12);
  }

  function getTriadIntervals() {
    return state.triadQuality === 'fifth' ? new Array(0, 7) : new Array(0, 3, 7);
  }

  function getStepDurationSec(stepIdx) {
    const q = 60 / state.tempo;
    if (state.timeSignature === '4/4') return CADENCE_STEPS.includes(stepIdx) ? q * 1.5 : q;
    const eighth = q / 2, even = stepIdx % 2 === 0;
    return state.compoundPattern === 'long-short' ? (even ? eighth * 2 : eighth) : (even ? eighth : eighth * 2);
  }

  function pickTintinnabuliNote(targetMidi, pool, rule, pos, stepIdx) {
    const dir = rule === 'superior' ? 'sup' : (rule === 'inferior' ? 'inf' : (rule === 'alt-sup-inf' ? (stepIdx % 2 === 0 ? 'sup' : 'inf') : (stepIdx % 2 === 0 ? 'inf' : 'sup')));
    if (dir === 'sup') {
      const above = pool.filter(n => n > targetMidi);
      return above[Math.min(pos - 1, above.length - 1)] || targetMidi + 12;
    }
    const below = pool.filter(n => n < targetMidi).reverse();
    return below[Math.min(pos - 1, below.length - 1)] || targetMidi - 12;
  }

  function computeArrangement() {
    const modeObj = MODES[state.mode], scale = modeObj.intervals, isHypo = modeObj.hypo;
    const rootBase = 48 + state.rootPc + ((isHypo && state.hypoOctaveUp) ? 12 : 0);
    const triadInts = getTriadIntervals(), pool = [];
    for (let oct = 1; oct <= 8; oct++) triadInts.forEach(iv => pool.push(oct * 12 + state.rootPc + iv));
    pool.sort((a, b) => a - b);

    return MELODY_PATTERN.map((pat, i) => {
      const octOff = (isHypo && pat.deg >= 4 && pat.oct === 0) ? pat.oct - 1 : pat.oct;
      const m1Raw = rootBase + scale[pat.deg] + octOff * 12;
      const m2Deg = (pat.deg - 2 + 7) % 7;
      const m2Raw = rootBase + scale[m2Deg] + (pat.deg < 2 ? octOff - 1 : octOff) * 12;
      return {
        stepIdx: i,
        m1: m1Raw + state.voices[0].oct * 12,
        m2: m2Raw + state.voices[1].oct * 12,
        t1: pickTintinnabuliNote(m1Raw, pool, state.t1Rule, state.t1Pos, i) + state.voices[2].oct * 12,
        t2: pickTintinnabuliNote(m1Raw, pool, state.t2Rule, state.t2Pos, i) + state.voices[3].oct * 12,
        dr: (rootBase - 12) + state.voices[4].oct * 12,
        m1Deg: pat.deg, m2Deg, dur: getStepDurationSec(i)
      };
    });
  }

  function getOrderedStepIndices() {
    const arr = Array.from({ length: 28 }, (_, i) => i);
    return state.retrograde ? arr.reverse() : arr;
  }

  function getStartStep() {
    const hasAb = state.abLoop && state.loopB > state.loopA;
    return state.retrograde ? (hasAb ? state.loopB : 27) : (hasAb ? state.loopA : 0);
  }

  function ensureAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      masterExprGain = audioCtx.createGain();
      dryGain = audioCtx.createGain();
      wetGain = audioCtx.createGain();
      convolver = audioCtx.createConvolver();
      rebuildImpulse();
      masterExprGain.connect(dryGain);
      masterExprGain.connect(convolver);
      convolver.connect(wetGain);
      dryGain.connect(audioCtx.destination);
      wetGain.connect(audioCtx.destination);
      updateReverbGains();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (!masterVoiceBus) {
      masterVoiceBus = audioCtx.createGain();
      masterVoiceBus.connect(masterExprGain);
    }
  }

  function rebuildImpulse() {
    if (!audioCtx || !convolver) return;
    const rate = audioCtx.sampleRate, len = Math.max(1, Math.floor(rate * state.revDecay));
    const buf = audioCtx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    }
    convolver.buffer = buf;
  }

  function updateReverbGains() {
    if (!dryGain || !wetGain) return;
    dryGain.gain.value = 1 - state.revMix * 0.5;
    wetGain.gain.value = state.revMix;
  }

  function isVoiceAudible(idx) {
    const anySolo = state.voices.some(v => v.solo);
    return anySolo ? state.voices[idx].solo : true;
  }

  function synthesizeTone(ctx, dest, freq, startTime, duration, instrument, gainVal, panVal, continuous = false, isDrone = false) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(panVal, startTime);
    const env = ctx.createGain();

    if (isDrone) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
filter.frequency.setValueAtTime(950, startTime);
env.connect(filter);
filter.connect(panner);
} else {
env.connect(panner);
}
panner.connect(dest);
const nodes = [];
const addOsc = (type, mult, amp, detune = 0) => {
const osc = ctx.createOscillator(), g = ctx.createGain();
osc.type = type;
osc.frequency.setValueAtTime(freq * mult, startTime);
osc.detune.setValueAtTime(detune, startTime);
g.gain.setValueAtTime(amp, startTime);
osc.connect(g);
g.connect(env);
osc.start(startTime);
if (!continuous) osc.stop(startTime + duration + 0.5);
nodes.push(osc);
};
let attack = 0.06, release = 0.28;
if (isDrone) {
attack = 0.16; release = 0.35;
addOsc('sine', 1, 0.55, -3); addOsc('triangle', 1, 0.38, 3); addOsc('sine', 2, 0.45, 0); addOsc('sine', 3, 0.20, 0);
} else if (instrument === 'String Ensemble') {
attack = 0.12; release = 0.32;
addOsc('sawtooth', 1, 0.25, -6); addOsc('sawtooth', 1, 0.25, 6); addOsc('triangle', 1, 0.35, 0);
} else if (instrument === 'Pipe Organ') {
attack = 0.03; release = 0.22;
addOsc('sine', 1, 0.48, 0); addOsc('sine', 2, 0.28, 0); addOsc('sine', 0.5, 0.24, 0);
} else {
attack = 0.14; release = 0.35;
addOsc('sine', 1, 0.55, -4); addOsc('triangle', 1, 0.35, 4); addOsc('sine', 2, 0.12, 0);
}
const peakGain = Math.max(0.0001, gainVal * (isDrone ? 0.55 : 0.28));
env.gain.setValueAtTime(0.0001, startTime);
if (continuous) {
env.gain.linearRampToValueAtTime(peakGain, startTime + attack);
} else {
env.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(attack, duration * 0.45));
const holdEnd = Math.max(startTime + attack, startTime + duration);
env.gain.setValueAtTime(peakGain * 0.94, holdEnd);
env.gain.exponentialRampToValueAtTime(0.0001, holdEnd + release);
}
return { nodes, env, panner };
}
function stopDrone() {
if (!activeDroneState || !audioCtx) { activeDroneState = null; return; }
const d = activeDroneState; activeDroneState = null;
const now = audioCtx.currentTime;
try {
d.env.gain.cancelScheduledValues(now);
d.env.gain.setValueAtTime(Math.max(0.0001, d.env.gain.value), now);
d.env.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
d.nodes.forEach(n => n.stop(now + 0.2));
} catch (e) {}
}
function stopHoldNotes() {
if (!audioCtx) return;
const now = audioCtx.currentTime;
activeHoldNodes.forEach(d => {
try {
d.env.gain.cancelScheduledValues(now);
d.env.gain.setValueAtTime(Math.max(0.0001, d.env.gain.value), now);
d.env.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
d.nodes.forEach(n => n.stop(now + 0.25));
} catch (e) {}
});
activeHoldNodes = [];
}
function startHoldNotes() {
stopHoldNotes(); ensureAudio();
const s = computeArrangement()[currentStep], now = audioCtx.currentTime;
[s.m1, s.m2, s.t1, s.t2, s.dr].forEach((m, idx) => {
if ((idx === 4 && state.droneContinuous && activeDroneState) || !isVoiceAudible(idx) || state.voices[idx].rests[currentStep]) return;
const v = state.voices[idx];
activeHoldNodes.push(synthesizeTone(audioCtx, masterVoiceBus, midiToFreq(m), now, 10, v.instrument, v.vol, v.pan, true, idx === 4));
});
}
function toggleFermataHold() {
if (!isHolding) {
isHolding = true; wasPlayingBeforeHold = isPlaying;
playSessionId++; clearTimeout(stepTimeoutId); isPlaying = false;
startHoldNotes(); updateTransportUI(); updateLiveNotes(null);
showToast(\u{1D110} Fermata Hold ON \u2014 Sustaining Step ${currentStep + 1});
} else {
isHolding = false; stopHoldNotes(); updateTransportUI();
if (wasPlayingBeforeHold) {
wasPlayingBeforeHold = false; ensureAudio(); playSessionId++;
isPlaying = true; isPaused = false; updateTransportUI();
advanceOneStepAndSchedule(playSessionId);
} else showToast('\u{1D110} Fermata Hold released');
}
}
function startContinuousDrone(midi) {
stopDrone();
if (!state.droneContinuous || !isVoiceAudible(4) || state.voices.rests[currentStep]) return;
ensureAudio();
const v = state.voices;
activeDroneState = synthesizeTone(audioCtx, masterVoiceBus, midiToFreq(midi), audioCtx.currentTime, 10, v.instrument, v.vol, v.pan, true, true);
}
function cutMasterBus() {
stopHoldNotes(); stopDrone();
if (masterVoiceBus && audioCtx) {
try { masterVoiceBus.gain.setValueAtTime(0, audioCtx.currentTime); masterVoiceBus.disconnect(); } catch (e) {}
masterVoiceBus = null;
}
}
function handleStop() {
playSessionId++; isPlaying = false; isPaused = false; isHolding = false; wasPlayingBeforeHold = false;
clearTimeout(stepTimeoutId); cutMasterBus();
currentStep = getStartStep(); updateTransportUI(); updateLiveNotes(null);
}
function handlePause() {
if (!isPlaying && !isHolding) return;
playSessionId++; isPlaying = false; isHolding = false; wasPlayingBeforeHold = false; isPaused = true;
clearTimeout(stepTimeoutId); cutMasterBus(); updateTransportUI();
}
function handlePlay() {
if (isHolding) { toggleFermataHold(); return; }
if (isPlaying) return;
ensureAudio();
if (!isPaused && ((state.retrograde && currentStep === 0) || (!state.retrograde && currentStep === 27))) currentStep = getStartStep();
playSessionId++; isPlaying = true; isPaused = false; updateTransportUI();
const arr = computeArrangement();
if (state.droneContinuous && !state.voices.rests[currentStep]) startContinuousDrone(arr[currentStep].dr);
scheduleStep(playSessionId);
}
function advanceOneStepAndSchedule(session) {
const arr = computeArrangement(), hasAb = state.abLoop && state.loopB > state.loopA;
if (state.retrograde) {
currentStep = (hasAb && currentStep <= state.loopA) ? state.loopB : currentStep - 1;
if (currentStep < 0) { if (state.loop) currentStep = 27; else { handleStop(); return; } }
} else {
currentStep = (hasAb && currentStep >= state.loopB) ? state.loopA : currentStep + 1;
if (currentStep >= arr.length) { if (state.loop) currentStep = 0; else { handleStop(); return; } }
}
scheduleStep(session);
}
function scheduleStep(session) {
if (session !== playSessionId || !isPlaying || isHolding) return;
const s = computeArrangement()[currentStep];
if (state.droneContinuous) {
if (state.voices.rests[currentStep]) { if (activeDroneState) stopDrone(); }
else if (!activeDroneState && isVoiceAudible(4)) startContinuousDrone(s.dr);
}
const hold = s.dur * (state.noteSustain / 100), now = audioCtx.currentTime;
[s.m1, s.m2, s.t1, s.t2, s.dr].forEach((m, idx) => {
if ((idx === 4 && state.droneContinuous) || !isVoiceAudible(idx) || state.voices[idx].rests[currentStep]) return;
const v = state.voices[idx];
synthesizeTone(audioCtx, masterVoiceBus, midiToFreq(m), now, hold, v.instrument, v.vol, v.pan, false, idx === 4);
});
updateLiveNotes(s); updateTransportUI();
stepTimeoutId = setTimeout(() => { if (session === playSessionId && isPlaying && !isHolding) advanceOneStepAndSchedule(session); }, s.dur * 1000);
}
function getTriadDegreeForMidi(midi) {
const rel = (((midi % 12) - state.rootPc) + 12) % 12;
return rel === 0 ? 0 : (rel === 3 ? 2 : (rel === 7 ? 4 : null));
}
function updateLiveNotes(stepData) {
const s = stepData || computeArrangement()[currentStep];
[{ midi: s.m1, deg: s.m1Deg }, { midi: s.m2, deg: s.m2Deg }, { midi: s.t1, deg: getTriadDegreeForMidi(s.t1) }, { midi: s.t2, deg: getTriadDegreeForMidi(s.t2) }, { midi: s.dr, deg: 0 }].forEach((it, idx) => {
const el = $('notePill_' + idx), isR = state.voices[idx].rests[currentStep];
if (el) { el.textContent = isR ? 'REST' : midiToName(it.midi, it.deg); el.classList.toggle('rest-pill', isR); }
});
}
function refreshRestIndicators() {
document.querySelectorAll('.step-tick').forEach((tick, i) => {
const anyR = state.voices.some(v => v.rests[i]);
tick.classList.toggle('has-rest', anyR);
tick.textContent = anyR ? ${i + 1}R : (i + 1);
});
updateLiveNotes(null);
if (isHolding) startHoldNotes();
}
function updateTransportUI() {
$('btnPlay').classList.toggle('active', isPlaying);
$('btnPause').classList.toggle('active', isPaused);
$('btnLoop').textContent = Loop Play: ${state.loop ? 'ON' : 'OFF'};
$('btnLoop').classList.toggle('active', state.loop);
$('btnFermataHold').textContent = isHolding ? '\u{1D110} Fermata Hold: ON' : '\u{1D110} Fermata Hold: OFF';
$('btnFermataHold').classList.toggle('active', isHolding);
$('btnRetrograde').textContent = Retrograde: ${state.retrograde ? 'ON' : 'OFF'};
$('btnRetrograde').classList.toggle('active', state.retrograde);
$('btnAbLoop').textContent = A/B Loop: ${state.abLoop ? 'ON' : 'OFF'} (${state.loopA + 1}\u2013${state.loopB + 1});
$('btnAbLoop').classList.toggle('active', state.abLoop);
const dir = state.retrograde ? 'Retrograde' : 'Forward';
const r = $('stepReadout');
r.textContent = isHolding ? \u{1D110} HOLDING Step ${currentStep + 1} / 28 : Step ${currentStep + 1} / 28 (${dir});
r.classList.toggle('hold-badge', isHolding);
$('timelineProgress').style.width = (((currentStep + 1) / 28) * 100) + '%';
const ab = $('abRegion');
if (state.loopB > state.loopA) {
ab.style.display = 'block';
ab.style.left = (state.loopA / 28) * 100 + '%';
ab.style.width = ((state.loopB - state.loopA + 1) / 28) * 100 + '%';
ab.style.opacity = state.abLoop ? '1' : '0.45';
} else ab.style.display = 'none';
}
function updateTuningUI() {
$('triadNotesReadout').textContent = getTriadIntervals().map(iv => spellPitchClass((state.rootPc + iv) % 12, iv === 0 ? 0 : (iv === 3 ? 2 : 4)).label).join(' - ');
$('rootReadout').textContent = Active Root: ${ROOT_SPECS[state.rootPc].label};
const tonic = 48 + state.rootPc + ((MODES[state.mode].hypo && state.hypoOctaveUp) ? 12 : 0);
$('tuningReadout').textContent = Tonic Frequency: ${midiToName(tonic, 0)} = ${midiToFreq(tonic).toFixed(2)} Hz \u2022 ${state.temperament} Temperament (A4 = 440 Hz);
updateLiveNotes(null);
if (isHolding) startHoldNotes();
}
function renderVoicesUI() {
const list = $('voiceList');
list.innerHTML = '';
state.voices.forEach((v, idx) => {
if (!INSTRUMENTS.includes(v.instrument)) v.instrument = 'Cathedral Choir';
if (!Array.isArray(v.rests) || v.rests.length !== 28) v.rests = new Array(28).fill(false);
const strip = document.createElement('div');
strip.className = 'voice-strip';
strip.innerHTML = <div><div class="voice-name">${v.name}</div><span class="note-pill" id="notePill_${idx}">Bb3</span></div> <div class="toolbar-row"><button type="button" class="${v.solo ? 'warn active' : ''}" data-act="solo" data-idx="${idx}">S</button></div> <select data-act="inst" data-idx="${idx}">${INSTRUMENTS.map(ins =><option value="${ins}" ${v.instrument === ins ? 'selected' : ''}>${ins}).join('')}</select> <div class="slider-group"><span>Volume: <strong id="volLbl_${idx}">${Math.round(v.vol * 100)}%</strong></span><input type="range" min="0" max="100" value="${Math.round(v.vol * 100)}" data-act="vol" data-idx="${idx}" /></div> <div class="slider-group"><span>Pan: <strong id="panLbl_${idx}">${v.pan === 0 ? 'C' : (v.pan < 0 ? 'L' + Math.abs(Math.round(v.pan * 100)) : 'R' + Math.round(v.pan * 100))}</strong></span><input type="range" min="-100" max="100" value="${Math.round(v.pan * 100)}" data-act="pan" data-idx="${idx}" /></div> <div style="display:flex;align-items:center;justify-content:flex-end;gap:6px;"><span style="font-size:0.78rem;color:var(--muted);">Oct:</span><select data-act="oct" data-idx="${idx}">${[-2, -1, 0, 1, 2].map(o => <option value="${o}" ${v.oct === o ? 'selected' : ''}>${o > 0 ? '+' + o : o}).join('')}</select></div>;
list.appendChild(strip);
});
list.querySelectorAll('[data-act]').forEach(el => {
const idx = Number(el.dataset.idx), act = el.dataset.act;
if (act === 'solo') el.onclick = () => { state.voices[idx].solo = !state.voices[idx].solo; renderVoicesUI(); if (idx === 4 && isPlaying) startContinuousDrone(computeArrangement()[currentStep].dr); if (isHolding) startHoldNotes(); };
else if (act === 'inst') el.onchange = () => { state.voices[idx].instrument = el.value; if (idx === 4 && isPlaying) startContinuousDrone(computeArrangement()[currentStep].dr); if (isHolding) startHoldNotes(); };
else if (act === 'vol') el.oninput = () => {
state.voices[idx].vol = Number(el.value) / 100;
$('volLbl_' + idx).textContent = el.value + '%';
if (idx === 4 && activeDroneState && audioCtx) activeDroneState.env.gain.setTargetAtTime(Math.max(0.0001, state.voices.vol * 0.55), audioCtx.currentTime, 0.04);
};
else if (act === 'pan') el.oninput = () => {
const val = Number(el.value) / 100; state.voices[idx].pan = val;
$('panLbl_' + idx).textContent = val === 0 ? 'C' : (val < 0 ? 'L' + Math.abs(el.value) : 'R' + el.value);
if (idx === 4 && activeDroneState && audioCtx) activeDroneState.panner.pan.setTargetAtTime(val, audioCtx.currentTime, 0.04);
};
else if (act === 'oct') el.onchange = () => { state.voices[idx].oct = Number(el.value); updateLiveNotes(null); if (idx === 4 && isPlaying) startContinuousDrone(computeArrangement()[currentStep].dr); if (isHolding) startHoldNotes(); };
});
refreshRestIndicators();
}
function renderRootGrid() {
const grid = $('rootGrid'); grid.innerHTML = '';
ROOT_SPECS.forEach(spec => {
const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = spec.label;
btn.className = spec.pc === state.rootPc ? 'active' : '';
btn.onclick = () => { state.rootPc = spec.pc; grid.querySelectorAll('button').forEach((b, i) => b.classList.toggle('active', ROOT_SPECS[i].pc === state.rootPc)); updateTuningUI(); if (isPlaying) startContinuousDrone(computeArrangement()[currentStep].dr); };
grid.appendChild(btn);
});
}
function downloadBlob(blob, filename) {
const url = URL.createObjectURL(blob), a = document.createElement('a');
a.href = url; a.download = filename; a.click();
setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function initControls() {
renderRootGrid();
$('btnMenuToggle').onclick = (e) => { e.stopPropagation(); $('exportMenu').classList.toggle('open'); };
window.addEventListener('click', () => $('exportMenu').classList.remove('open'));
const modeGrid = $('modeGrid');
MODE_ORDER.forEach(m => {
const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = m;
btn.className = m === state.mode ? 'active' : '';
btn.onclick = () => { state.mode = m; modeGrid.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.textContent === m)); updateTuningUI(); if (isPlaying) startContinuousDrone(computeArrangement()[currentStep].dr); };
modeGrid.appendChild(btn);
});
$('btnHypoOct').onclick = () => {
state.hypoOctaveUp = !state.hypoOctaveUp;
$('btnHypoOct').textContent = Hypo +1 Oct: ${state.hypoOctaveUp ? 'ON' : 'OFF'};
$('btnHypoOct').classList.toggle('active', state.hypoOctaveUp);
updateTuningUI(); if (isPlaying) startContinuousDrone(computeArrangement()[currentStep].dr);
};
const setTriad = (q) => {
state.triadQuality = q === 'fifth' ? 'fifth' : 'minor';
$('btnTriadMinor').classList.toggle('active', state.triadQuality === 'minor');
$('btnTriadFifth').classList.toggle('active', state.triadQuality === 'fifth');
updateTuningUI();
};
$('btnTriadMinor').onclick = () => setTriad('minor');
$('btnTriadFifth').onclick = () => setTriad('fifth');
$('selTemperament').onchange = (e) => { state.temperament = e.target.value; updateTuningUI(); };
$('btnPlay').onclick = handlePlay;
$('btnPause').onclick = handlePause;
$('btnStop').onclick = handleStop;
$('btnFermataHold').onclick = toggleFermataHold;
$('btnLoop').onclick = () => { state.loop = !state.loop; updateTransportUI(); };
$('btnRetrograde').onclick = () => {
state.retrograde = !state.retrograde;
if ((!isPlaying && !isPaused) || (state.retrograde && currentStep === 0) || (!state.retrograde && currentStep === 27)) currentStep = getStartStep();
updateTransportUI(); updateLiveNotes(null);
};
$('btnSetA').onclick = () => { state.loopA = currentStep; if (state.loopB <= state.loopA) state.loopB = 27; updateTransportUI(); showToast(Loop Start A: Step ${state.loopA + 1}); };
$('btnSetB').onclick = () => { state.loopB = Math.max(state.loopA + 1, currentStep); updateTransportUI(); showToast(Loop End B: Step ${state.loopB + 1}); };
$('btnAbLoop').onclick = () => { state.abLoop = !state.abLoop; if (!isPlaying && !isPaused) currentStep = getStartStep(); updateTransportUI(); updateLiveNotes(null); };
$('btnClearAb').onclick = () => { state.abLoop = false; state.loopA = 6; state.loopB = 9; updateTransportUI(); showToast('A/B Loop reset to Steps 7\u201310'); };
for (let i = 0; i < 28; i++) {
const div = document.createElement('div');
div.className = 'step-tick' + (PHRASE_STARTS.includes(i) ? ' phrase-start' : '');
div.textContent = i + 1;
$('stepTicks').appendChild(div);
}
let dragging = false;
const seek = (e) => {
const rect = $('timelineBar').getBoundingClientRect();
currentStep = Math.floor(Math.max(0, Math.min(0.999, (e.clientX - rect.left) / rect.width)) * 28);
updateTransportUI(); updateLiveNotes(null); if (isHolding) startHoldNotes();
};
$('timelineBar').addEventListener('mousedown', (e) => { dragging = true; seek(e); });
window.addEventListener('mousemove', (e) => { if (dragging) seek(e); });
window.addEventListener('mouseup', () => { dragging = false; });
const setTs = (ts) => {
state.timeSignature = ts;
$('btnTs44').classList.toggle('active', ts === '4/4');
$('btnTs68').classList.toggle('active', ts === '6/8');
$('patternHint').textContent = ts === '6/8' ? 'Active in 6/8' : 'Switch to 6/8 to hear alternating pattern';
};
$('btnTs44').onclick = () => setTs('4/4');
$('btnTs68').onclick = () => setTs('6/8');
const setPat = (p) => {
state.compoundPattern = p;
$('btnPatLongShort').classList.toggle('active', p === 'long-short');
$('btnPatShortLong').classList.toggle('active', p === 'short-long');
};
$('btnPatLongShort').onclick = () => setPat('long-short');
$('btnPatShortLong').onclick = () => setPat('short-long');
$('rngSustain').oninput = () => { state.noteSustain = Number($('rngSustain').value); $('sustainVal').textContent = state.noteSustain + '%'; };
const setTempo = (bpm) => { state.tempo = bpm; $('rngTempo').value = bpm; $('tempoVal').textContent = bpm + ' BPM'; };
$('rngTempo').oninput = (e) => setTempo(Number(e.target.value));
$('btnBpm27').onclick = () => setTempo(27);
$('btnBpm54').onclick = () => setTempo(54);
$('btnBpm108').onclick = () => setTempo(108);
$('selT1Rule').onchange = (e) => { state.t1Rule = e.target.value; updateLiveNotes(null); if (isHolding) startHoldNotes(); };
$('selT1Pos').onchange  = (e) => { state.t1Pos = Number(e.target.value); updateLiveNotes(null); if (isHolding) startHoldNotes(); };
$('selT2Rule').onchange = (e) => { state.t2Rule = e.target.value; updateLiveNotes(null); if (isHolding) startHoldNotes(); };
$('selT2Pos').onchange  = (e) => { state.t2Pos = Number(e.target.value); updateLiveNotes(null); if (isHolding) startHoldNotes(); };
$('rngRevMix').oninput = (e) => { state.revMix = Number(e.target.value) / 100; updateReverbGains(); };
$('rngRevDecay').oninput = (e) => { state.revDecay = Number(e.target.value); rebuildImpulse(); };
$('btnDroneCont').onclick = () => {
state.droneContinuous = !state.droneContinuous;
$('btnDroneCont').textContent = Drone CONT: ${state.droneContinuous ? 'ON' : 'OFF'};
$('btnDroneCont').classList.toggle('active', state.droneContinuous);
if (isPlaying) { state.droneContinuous ? startContinuousDrone(computeArrangement()[currentStep].dr) : stopDrone(); }
};
const renderScoreTable = () => {
const arr = computeArrangement(), order = getOrderedStepIndices();
$('scoreModalTitle').textContent = Martyrs — ${ROOT_SPECS[state.rootPc].label} ${state.mode} (${state.timeSignature});
let html = <table class="score-table"><thead><tr><th>Step</th><th>M-Voice 1</th><th>M-Voice 2</th><th>T-Voice 1</th><th>T-Voice 2</th><th>Drone</th></tr></thead><tbody>;
order.forEach(sIdx => {
const s = arr[sIdx];
const cells = [
{ l: midiToName(s.m1, s.m1Deg), v: 0 }, { l: midiToName(s.m2, s.m2Deg), v: 1 },
{ l: midiToName(s.t1, getTriadDegreeForMidi(s.t1)), v: 2 }, { l: midiToName(s.t2, getTriadDegreeForMidi(s.t2)), v: 3 },
{ l: midiToName(s.dr, 0), v: 4 }
];
html += <tr><td>${sIdx + 1}</td> + cells.map(c => <td class="clickable-note ${state.voices[c.v].rests[sIdx] ? 'rest-td' : ''}" data-sv="${c.v}" data-ss="${sIdx}">${state.voices[c.v].rests[sIdx] ? 'REST' : c.l}</td>).join('') + </tr>;
});
$('scoreTableContainer').innerHTML = html + </tbody></table>;
$('scoreTableContainer').querySelectorAll('[data-sv]').forEach(td => {
td.onclick = () => { state.voices[Number(td.dataset.sv)].rests[Number(td.dataset.ss)] ^= 1; refreshRestIndicators(); renderScoreTable(); };
});
};
$('btnViewScore').onclick = () => { renderScoreTable(); $('scoreModal').classList.add('open'); };
$('btnCloseScore').onclick = () => $('scoreModal').classList.remove('open');
$('btnToggleStepRest').onclick = () => {
const allR = state.voices.every(v => v.rests[currentStep]);
state.voices.forEach(v => { v.rests[currentStep] = !allR; });
refreshRestIndicators(); renderScoreTable();
};
$('btnClearRests').onclick = () => { state.voices.forEach(v => v.rests.fill(false)); refreshRestIndicators(); renderScoreTable(); };
window.addEventListener('keydown', (e) => {
if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
if (e.code === 'Space') { e.preventDefault(); isHolding ? toggleFermataHold() : (isPlaying ? handlePause() : handlePlay()); }
else if (e.key === 'h' || e.key === 'H') toggleFermataHold();
else if (e.code === 'ArrowRight') { currentStep = (currentStep + 1) % 28; updateTransportUI(); updateLiveNotes(null); if (isHolding) startHoldNotes(); }
else if (e.code === 'ArrowLeft') { currentStep = (currentStep + 27) % 28; updateTransportUI(); updateLiveNotes(null); if (isHolding) startHoldNotes(); }
});
const applyStateObj = (obj) => {
Object.assign(state, obj);
if (!MODES[state.mode]) state.mode = 'Phrygian';
if (!TEMPERAMENTS[state.temperament]) state.temperament = 'Equal';
if (state.triadQuality === 'dim') state.triadQuality = 'minor';
renderRootGrid(); renderVoicesUI(); updateTuningUI(); updateTransportUI();
};
$('btnCopyCode').onclick = async () => {
const code = 'MARTYRS1:' + btoa(unescape(encodeURIComponent(JSON.stringify(state))));
try { await navigator.clipboard.writeText(code); showToast('Preset code copied!'); } catch { prompt('Copy preset code:', code); }
};
$('btnLoadCode').onclick = () => { $('txtPresetCode').value = ''; $('codeModal').classList.add('open'); };
$('btnCloseCode').onclick = () => $('codeModal').classList.remove('open');
$('btnApplyCode').onclick = () => {
const raw = $('txtPresetCode').value.trim();
try { applyStateObj(JSON.parse(raw.startsWith('MARTYRS1:') ? decodeURIComponent(escape(atob(raw.slice(9)))) : raw)); $('codeModal').classList.remove('open'); showToast('Preset loaded!'); } catch { showToast('Invalid preset code'); }
};
$('btnSaveJson').onclick = () => downloadBlob(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), martyrs-${ROOT_SPECS[state.rootPc].label}-${state.mode}.json);
$('btnLoadJson').onclick = () => $('fileJsonInput').click();
$('fileJsonInput').onchange = (e) => {
const f = e.target.files[0]; if (!f) return;
const r = new FileReader(); r.onload = () => { try { applyStateObj(JSON.parse(r.result)); showToast('JSON loaded!'); } catch { showToast('Invalid JSON'); } };
r.readAsText(f);
};
$('btnExportWav').onclick = async () => {
showToast('Rendering WAV...');
const arr = computeArrangement(), order = getOrderedStepIndices();
const totalDur = order.reduce((sum, idx) => sum + arr[idx].dur, 0) + state.revDecay + 0.5;
const sr = 44100, off = new OfflineAudioContext(2, Math.ceil(totalDur * sr), sr);
const bus = off.createGain(); bus.connect(off.destination);
let t = 0.05;
order.forEach(sIdx => {
const s = arr[sIdx];
[s.m1, s.m2, s.t1, s.t2, s.dr].forEach((m, idx) => {
if (!isVoiceAudible(idx) || state.voices[idx].rests[sIdx]) return;
const v = state.voices[idx];
synthesizeTone(off, bus, midiToFreq(m), t, s.dur * (state.noteSustain / 100), v.instrument, v.vol, v.pan, false, idx === 4);
});
t += s.dur;
});
const buf = await off.startRendering(), numCh = 2, len = buf.length * 4 + 44, out = new ArrayBuffer(len), view = new DataView(out);
const ws = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
ws(0, 'RIFF'); view.setUint32(4, len - 8, true); ws(8, 'WAVE'); ws(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, numCh, true); view.setUint32(24, sr, true); view.setUint32(28, sr * 4, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true); ws(36, 'data'); view.setUint32(40, len - 44, true);
let p = 44; const c0 = buf.getChannelData(0), c1 = buf.getChannelData(1);
for (let i = 0; i < buf.length; i++) {
const a = Math.max(-1, Math.min(1, c0[i])), b = Math.max(-1, Math.min(1, c1[i]));
view.setInt16(p, a < 0 ? a * 0x8000 : a * 0x7FFF, true); p += 2;
view.setInt16(p, b < 0 ? b * 0x8000 : b * 0x7FFF, true); p += 2;
}
downloadBlob(new Blob([out], { type: 'audio/wav' }), martyrs-${ROOT_SPECS[state.rootPc].label}-${state.mode}.wav);
showToast('WAV exported!');
};
$('btnExportMidi').onclick = () => {
const arr = computeArrangement(), order = getOrderedStepIndices(), ppq = 480, mpqn = Math.round(60000000 / state.tempo);
const vl = (v) => { const b = [v & 0x7F]; while ((v >>= 7) > 0) b.unshift((v & 0x7F) | 0x80); return b; };
const tracks = [[0x00, 0xFF, 0x51, 0x03, (mpqn >> 16) & 0xFF, (mpqn >> 8) & 0xFF, mpqn & 0xFF, 0x00, 0xFF, 0x2F, 0x00]];
['m1', 'm2', 't1', 't2', 'dr'].forEach((k, ch) => {
const ev = []; let d = 0;
order.forEach(sIdx => {
const s = arr[sIdx], tk = Math.round((s.dur / (60 / state.tempo)) * ppq);
if (state.voices[ch].rests[sIdx]) d += tk;
else { ev.push(...vl(d), 0x90 | ch, s[k] & 0x7F, 90, ...vl(tk), 0x80 | ch, s[k] & 0x7F, 0); d = 0; }
});
ev.push(...vl(d), 0xFF, 0x2F, 0x00); tracks.push(ev);
});
const bytes = [0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, (ppq >> 8) & 0xFF, ppq & 0xFF];
tracks.forEach(tr => bytes.push(0x4D, 0x54, 0x72, 0x6B, (tr.length >> 24) & 0xFF, (tr.length >> 16) & 0xFF, (tr.length >> 8) & 0xFF, tr.length & 0xFF, ...tr));
downloadBlob(new Blob([new Uint8Array(bytes)], { type: 'audio/midi' }), martyrs-${ROOT_SPECS[state.rootPc].label}-${state.mode}.mid);
showToast('MIDI exported!');
};
$('btnExportXml').onclick = () => {
const arr = computeArrangement(), order = getOrderedStepIndices();
const parts = ['m1', 'm2', 't1', 't2', 'dr'].map((k, idx) => {
const notes = order.map(sIdx => {
const s = arr[sIdx], type = state.timeSignature === '6/8' ? ((state.compoundPattern === 'long-short' ? sIdx % 2 === 0 : sIdx % 2 === 1) ? 'quarter' : 'eighth') : 'quarter';
if (state.voices[idx].rests[sIdx]) return <note><rest/><duration>1</duration><type>${type}</type></note>;
const m = s[k], pc = ((m % 12) + 12) % 12, sp = spellPitchClass(pc, k === 'm1' ? s.m1Deg : (k === 'm2' ? s.m2Deg : (k === 'dr' ? 0 : getTriadDegreeForMidi(m))));
let oct = Math.floor(m / 12) - 1;
if (sp.step === 'C' && sp.alter < 0 && pc === 11) oct += 1;
if (sp.step === 'B' && sp.alter > 0 && pc === 0) oct -= 1;
return <note><pitch><step>${sp.step}</step>${sp.alter ? ${sp.alter} : ''}<octave>${oct}</octave></pitch><duration>1</duration><type>${type}</type></note>;
}).join('');
return <part id="P${idx + 1}"><measure number="1">${notes}</measure></part>;
}).join('');
const pl = state.voices.map((v, i) => <score-part id="P${i + 1}"><part-name>${v.name}</part-name></score-part>).join('');
downloadBlob(new Blob([<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><part-list>${pl}</part-list>${parts}</score-partwise>], { type: 'application/vnd.recordare.musicxml+xml' }), martyrs-${ROOT_SPECS[state.rootPc].label}-${state.mode}.musicxml);
showToast('MusicXML exported!');
};
}
initControls();
renderVoicesUI();
updateTuningUI();
updateTransportUI();
})();
