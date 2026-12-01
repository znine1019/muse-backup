'use strict';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

function buildChars(raw, settled) {
  const str = raw === null || raw === undefined ? '' : String(raw);
  return str.split('').map((ch, idx) => {
    const isDigit = ch >= '0' && ch <= '9';
    const num = isDigit ? parseInt(ch, 10) : 0;
    return {
      key: `${idx}_${ch}`,
      isDigit,
      ch,
      offset: settled ? num * 10 : 0,
      delay: idx * 36
    };
  });
}

Component({
  properties: {
    value: { type: null, value: '' },
    unit: { type: String, value: '' },
    size: { type: String, value: 'hero' },
    tone: { type: String, value: 'ink' }
  },

  data: {
    digits: DIGITS,
    chars: []
  },

  observers: {
    value(val) {
      this.animateValue(val);
    }
  },

  lifetimes: {
    attached() {
      this._alive = true;
      this.animateValue(this.data.value);
    },
    detached() {
      this._alive = false;
      if (this._rollTimer) {
        clearTimeout(this._rollTimer);
        this._rollTimer = null;
      }
    }
  },

  methods: {
    animateValue(val) {
      if (this._rollTimer) {
        clearTimeout(this._rollTimer);
        this._rollTimer = null;
      }
      this.setData({ chars: buildChars(val, false) }, () => {
        if (this._alive === false) return;
        this._rollTimer = setTimeout(() => {
          this._rollTimer = null;
          if (this._alive !== false) {
            this.setData({ chars: buildChars(val, true) });
          }
        }, 40);
      });
    }
  }
});
