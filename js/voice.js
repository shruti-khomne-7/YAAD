/*
 * Yaad voice: speech in (Web Speech API) and speech out (speechSynthesis).
 * Language per call: 'hi' -> hi-IN, 'mr' -> mr-IN, 'en' -> en-IN.
 *
 * Push-to-talk only. The mic opens for ONE utterance after a press (or for the
 * one-word answer right after a read-back / language menu the user started),
 * then closes. It is never left listening in the background.
 */
(function (root) {
  'use strict';

  const CODES = { hi: 'hi-IN', mr: 'mr-IN', en: 'en-IN' };
  const Recognition = root.SpeechRecognition || root.webkitSpeechRecognition || null;
  const synth = root.speechSynthesis || null;

  let current = null;     // active recognition
  let voices = [];

  function loadVoices() {
    if (synth) voices = synth.getVoices() || [];
  }
  if (synth) {
    loadVoices();
    if ('onvoiceschanged' in synth) synth.onvoiceschanged = loadVoices;
  }

  function code(lang) { return CODES[lang] || lang || CODES.hi; }

  // Best voice for a language. Marathi voices are rare: fall back to a Hindi
  // voice (same Devanagari script) rather than an English one.
  function voiceFor(lang) {
    const c = code(lang);
    const prefix = c.slice(0, 2);
    const exact = voices.find((v) => v.lang === c) || voices.find((v) => v.lang && v.lang.replace('_', '-').startsWith(prefix));
    if (exact) return { voice: exact, lang: c, native: true };
    if (prefix === 'mr') {
      const hi = voices.find((v) => v.lang === 'hi-IN') || voices.find((v) => /^hi/i.test(v.lang));
      if (hi) return { voice: hi, lang: 'hi-IN', native: false };
    }
    return { voice: null, lang: c, native: false };
  }

  const canListen = () => Boolean(Recognition);
  const canSpeak = () => Boolean(synth);
  const hasVoice = (lang) => { loadVoices(); return voiceFor(lang).native; };
  const isListening = () => Boolean(current);

  // Speak and resolve when finished (or after a safety timeout: some browsers
  // never fire onend). Never rejects.
  function speak(text, lang) {
    return new Promise((resolve) => {
      if (!synth || !text) return resolve();
      try { synth.cancel(); } catch (_) { /* ignore */ }
      const u = new SpeechSynthesisUtterance(text);
      const v = voiceFor(lang);
      u.lang = v.lang;
      if (v.voice) u.voice = v.voice;
      u.rate = 0.9; // a little slower: easier to catch a wrong date
      let done = false;
      const finish = () => { if (!done) { done = true; clearTimeout(t); resolve(); } };
      const t = setTimeout(finish, Math.min(40000, 2500 + text.length * 110));
      u.onend = finish;
      u.onerror = finish;
      synth.speak(u);
    });
  }

  function stopSpeaking() {
    try { if (synth) synth.cancel(); } catch (_) { /* ignore */ }
  }

  /*
   * Listen for one utterance in the given language.
   * Resolves { text, confidence, alternatives: [{ text, confidence }] } or { error }
   * ('no-speech' | 'not-allowed' | 'unsupported' | 'aborted' | ...).
   * Up to 3 alternatives, so the app can pick one that parses when the first does not.
   * confidence 0 means "not reported" (some browsers never fill it in).
   * onInterim(text) receives live partial text for on-screen captions.
   */
  function listenOnce(onInterim, lang) {
    return new Promise((resolve) => {
      if (!Recognition) return resolve({ error: 'unsupported' });
      stop();
      const rec = new Recognition();
      rec.lang = code(lang);
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      current = rec;

      let finalText = '';
      let finals = [];      // each final result's alternatives
      let error = null;
      rec.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) {
            finalText += r[0].transcript;
            const alts = [];
            for (let a = 0; a < r.length; a++) alts.push({ text: r[a].transcript, confidence: r[a].confidence || 0 });
            finals.push(alts);
          } else interim += r[0].transcript;
        }
        if (onInterim) onInterim((finalText + ' ' + interim).trim());
      };
      rec.onerror = (e) => { error = e.error || 'error'; };
      rec.onend = () => {
        if (current === rec) current = null;
        const text = finalText.trim();
        if (!text) return resolve({ error: error || 'no-speech' });
        // One final segment: its alternatives are whole-utterance alternatives.
        // Several segments: only the joined best guess is meaningful.
        const alternatives = finals.length === 1
          ? finals[0].map((a) => ({ text: a.text.trim(), confidence: a.confidence })).filter((a) => a.text)
          : [{ text, confidence: Math.min.apply(null, finals.map((f) => f[0].confidence)) }];
        resolve({ text, confidence: alternatives[0].confidence, alternatives });
      };
      try { rec.start(); }
      catch (e) { current = null; resolve({ error: 'start-failed' }); }
    });
  }

  /*
   * Continuous listening for the language screen: the mic opens AT THE SAME TIME
   * as the spoken menu, so a reply one second in is heard. onSegment(text, isFinal)
   * gets every interim and final transcript, including alternatives of finals.
   * Returns { stop(), onend } or null if recognition is unavailable.
   */
  function listenStream(lang, onSegment) {
    if (!Recognition) return null;
    stop();
    const rec = new Recognition();
    rec.lang = code(lang);
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    current = rec;
    let ended = false;
    const ctl = {
      error: null,
      onend: null,
      stop() {
        ended = true;
        if (current === rec) current = null;
        try { rec.abort(); } catch (_) { /* ignore */ }
      }
    };
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) { for (let a = 0; a < r.length; a++) onSegment(r[a].transcript, true); }
        else onSegment(r[0].transcript, false);
      }
    };
    rec.onerror = (e) => { ctl.error = e.error || 'error'; };
    rec.onend = () => {
      if (current === rec) current = null;
      if (!ended && ctl.onend) ctl.onend(ctl.error);
    };
    try { rec.start(); } catch (_) { current = null; return null; }
    return ctl;
  }

  function stop() {
    if (current) {
      const rec = current;
      current = null;
      try { rec.abort(); } catch (_) { /* ignore */ }
    }
  }

  root.YaadVoice = { speak, stopSpeaking, listenOnce, listenStream, stop, canListen, canSpeak, hasVoice, isListening, code };
})(typeof globalThis !== 'undefined' ? globalThis : this);
