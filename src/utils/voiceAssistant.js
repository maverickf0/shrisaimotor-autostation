/**
 * Browser Speech-to-Text (SpeechRecognition) & Text-to-Speech (speechSynthesis) helper.
 * Supports Hindi / Hinglish (hi-IN) and Indian English (en-IN) at ₹0/month.
 */

export function getSpeechCapabilities() {
  if (typeof window === 'undefined') {
    return { canListen: false, canSpeak: false, insecureLan: false, reason: 'No browser window' };
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const host = window.location.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  const insecureLan = window.location.protocol === 'http:' && !isLocal && !window.isSecureContext;
  return {
    canListen: Boolean(SR) && !insecureLan,
    hasSpeechApi: Boolean(SR),
    canSpeak: Boolean(window.speechSynthesis),
    insecureLan,
    origin: window.location.origin
  };
}

export function stopSpeaking() {
  try {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  } catch (_) {}
}

export function speakText(text, { lang = 'hi-IN', muted = false, onEnd } = {}) {
  if (muted || !text || typeof window === 'undefined' || !window.speechSynthesis) {
    if (onEnd) setTimeout(onEnd, 50);
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(String(text));
    utter.lang = lang;
    utter.rate = 1.03;
    utter.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices() || [];
    const exactVoice = voices.find(v => v.lang && v.lang.toLowerCase() === lang.toLowerCase());
    const fallbackIn = voices.find(v => v.lang && v.lang.toLowerCase().includes('in'));
    const chosen = exactVoice || fallbackIn || null;
    if (chosen) utter.voice = chosen;

    if (onEnd) {
      utter.onend = () => onEnd();
      utter.onerror = () => onEnd();
    }
    window.speechSynthesis.speak(utter);
  } catch (_) {
    if (onEnd) setTimeout(onEnd, 50);
  }
}

export function startListening({ lang = 'hi-IN', onInterim, onResult, onError, onEnd } = {}) {
  if (typeof window === 'undefined') return null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    if (onError) onError('Speech recognition is not supported in this browser. Use Chrome or type below.');
    return null;
  }
  const rec = new SR();
  rec.lang = lang;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  rec.continuous = false;

  let finalText = '';
  rec.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const chunk = event.results[i][0]?.transcript || '';
      if (event.results[i].isFinal) finalText += chunk + ' ';
      else interim += chunk;
    }
    if (onInterim && (interim || finalText)) {
      onInterim((finalText + interim).trim());
    }
  };
  rec.onerror = (event) => {
    const code = event?.error || 'unknown';
    if (code === 'no-speech') {
      if (onError) onError('Kuch sunai nahi diya — mic dabakar phir se boliye.');
    } else if (code === 'not-allowed' || code === 'service-not-allowed') {
      if (onError) onError('Microphone permission blocked. Allow mic in browser settings or type below.');
    } else if (code !== 'aborted') {
      if (onError) onError(`Mic error: ${code}`);
    }
  };
  rec.onend = () => {
    const cleaned = finalText.trim();
    if (cleaned && onResult) onResult(cleaned);
    if (onEnd) onEnd(cleaned);
  };

  try {
    rec.start();
    return rec;
  } catch (err) {
    if (onError) onError(err.message || 'Could not start microphone.');
    return null;
  }
}
