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
   * Resolves { text } or { error } ('no-speech' | 'not-allowed' | 'unsupported' | 'aborted' | ...).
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
      rec.maxAlternatives = 1;
      current = rec;

      let finalText = '';
      let error = null;
      rec.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0].transcript;
          else interim += r[0].transcript;
        }
        if (onInterim) onInterim((finalText + ' ' + interim).trim());
      };
      rec.onerror = (e) => { error = e.error || 'error'; };
      rec.onend = () => {
        if (current === rec) current = null;
        const text = finalText.trim();
        if (text) resolve({ text });
        else resolve({ error: error || 'no-speech' });
      };
      try { rec.start(); }
      catch (e) { current = null; resolve({ error: 'start-failed' }); }
    });
  }

  function stop() {
    if (current) {
      const rec = current;
      current = null;
      try { rec.abort(); } catch (_) { /* ignore */ }
    }
  }

  root.YaadVoice = { speak, stopSpeaking, listenOnce, stop, canListen, canSpeak, hasVoice, isListening, code };
})(typeof globalThis !== 'undefined' ? globalThis : this);
