'use strict';

const { getGuideForRole } = require('../../config/guide-content');

Component({
  properties: {
    open: { type: Boolean, value: false },
    role: { type: String, value: '' }
  },

  data: {
    guide: null
  },

  observers: {
    'open, role': function (open, role) {
      if (!open) {
        return;
      }
      this.setData({ guide: getGuideForRole(role) });
    }
  },

  methods: {
    noop() {},

    onStart() {
      this.triggerEvent('complete', { reason: 'start' });
    },

    onSkip() {
      this.triggerEvent('complete', { reason: 'skip' });
    },

    onClose() {
      this.triggerEvent('complete', { reason: 'close' });
    },

    onOpenFullGuide() {
      const role = this.data.role;
      this.triggerEvent('complete', { reason: 'open_full' });
      if (role) {
        wx.navigateTo({ url: `/pages/guide/guide?role=${encodeURIComponent(role)}` });
      }
    }
  }
});
