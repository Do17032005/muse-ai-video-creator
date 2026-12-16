// Standalone motion math for source builds. Personal editions can supply STK's own curves.
function unit(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
function enter(t) {
  let p = unit(t);
  return 1 - (1 - p) ** 4;
}
function settle(t) {
  let p = unit(t);
  return p * p * (3 - 2 * p);
}
function pop(t) {
  let p = unit(t);
  return enter(p) + Math.sin(p * Math.PI) * 0.13 * (1 - p);
}
module.exports = {
  clamp01: unit,
  easeExpoOut: enter,
  easeInOut: settle,
  easeBackOut: pop,
  presets: {
    sky: { accentLight: '#76daff' },
    night: { accentLight: '#f3b557' },
    warm: { accentLight: '#ff9858' },
    pop: { accentLight: '#ff8e65' },
  },
};
