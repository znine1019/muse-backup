'use strict';

Component({
  properties: {
    percent: { type: Number, value: 0 },
    valueText: { type: String, value: '' },
    label: { type: String, value: '出勤率' },
    empty: { type: Boolean, value: false },
    incomplete: { type: Boolean, value: false }
  },

  data: {
    fallbackStyle: '',
    displayText: '0%',
    canvasActive: false
  },

  observers: {
    'percent, valueText, empty, incomplete': function () {
      this.syncRing();
    }
  },

  lifetimes: {
    attached() {
      this._alive = true;
      this.syncRing();
    },
    detached() {
      this._alive = false;
      this.cancelAnim();
    }
  },

  methods: {
    cancelAnim() {
      if (this._rafId && this._canvas && typeof this._canvas.cancelAnimationFrame === 'function') {
        this._canvas.cancelAnimationFrame(this._rafId);
      }
      this._rafId = null;
    },

    syncRing() {
      const empty = Boolean(this.data.empty);
      const pct = empty ? 0 : Math.max(0, Math.min(100, Number(this.data.percent) || 0));
      const deg = Math.round((pct / 100) * 360);
      const displayText = empty ? '—' : (this.data.valueText || `${pct}%`);
      const fallbackStyle = `background: conic-gradient(#3B5BFF 0deg ${Math.round(deg * 0.55)}deg, #7C5CFF ${deg}deg, #EEF0FF ${deg}deg 360deg);`;
      this.setData({ fallbackStyle, displayText });
      this.scheduleCanvas(pct);
    },

    scheduleCanvas(targetPct) {
      if (this._drawPending) return;
      this._drawPending = true;
      wx.nextTick(() => {
        this._drawPending = false;
        if (this._alive !== false) {
          this.drawAnimatedRing(targetPct);
        }
      });
    },

    drawAnimatedRing(targetPct) {
      this.cancelAnim();
      if (typeof this.createSelectorQuery !== 'function') return;
      this.createSelectorQuery()
        .select('.sr-canvas')
        .fields({ node: true, size: true })
        .exec((res) => {
          if (this._alive === false) return;
          const nodeInfo = res && res[0];
          if (!nodeInfo || !nodeInfo.node) return;
          const canvas = nodeInfo.node;
          this._canvas = canvas;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          const winInfo = typeof wx.getWindowInfo === 'function'
            ? wx.getWindowInfo()
            : (typeof wx.getSystemInfoSync === 'function' ? wx.getSystemInfoSync() : {});
          const dpr = Math.min((winInfo && winInfo.pixelRatio) || 1, 2);
          const width = nodeInfo.width || 80;
          const height = nodeInfo.height || 80;
          canvas.width = Math.round(width * dpr);
          canvas.height = Math.round(height * dpr);
          ctx.scale(dpr, dpr);

          const cx = width / 2;
          const cy = height / 2;
          const lineWidth = Math.max(7, Math.round(Math.min(width, height) * 0.11));
          const radius = Math.max(8, Math.min(cx, cy) - lineWidth / 2 - 2);
          const startAngle = -Math.PI / 2;
          const targetAngle = (targetPct / 100) * Math.PI * 2;

          const paint = (ratio) => {
            ctx.clearRect(0, 0, width, height);
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.strokeStyle = '#EEF0FF';
            ctx.lineWidth = lineWidth;
            ctx.stroke();

            const sweep = targetAngle * ratio;
            if (sweep > 0.01) {
              let stroke = '#3B5BFF';
              if (typeof ctx.createLinearGradient === 'function') {
                const grad = ctx.createLinearGradient(0, 0, width, height);
                grad.addColorStop(0, '#3B5BFF');
                grad.addColorStop(1, '#7C5CFF');
                stroke = grad;
              }
              ctx.beginPath();
              ctx.arc(cx, cy, radius, startAngle, startAngle + sweep, false);
              ctx.strokeStyle = stroke;
              ctx.lineWidth = lineWidth;
              ctx.lineCap = 'round';
              ctx.stroke();
            }
          };

          if (!this.data.canvasActive) {
            this.setData({ canvasActive: true });
          }

          if (typeof canvas.requestAnimationFrame !== 'function') {
            paint(1);
            return;
          }

          const duration = 520;
          const startTs = Date.now();
          const tick = () => {
            if (this._alive === false) return;
            const t = Math.min(1, (Date.now() - startTs) / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            paint(eased);
            if (t < 1) {
              this._rafId = canvas.requestAnimationFrame(tick);
            } else {
              this._rafId = null;
            }
          };
          this._rafId = canvas.requestAnimationFrame(tick);
        });
    }
  }
});
