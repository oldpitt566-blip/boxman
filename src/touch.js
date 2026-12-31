export class TouchController {
  constructor({ onPunch, onDodge, onJump, onLook, onPause }) {
    this.onPunch = onPunch;
    this.onDodge = onDodge;
    this.onJump = onJump;
    this.onLook = onLook;
    this.onPause = onPause;

    this.moveX = 0;
    this.moveY = 0;
    this.isSprinting = false;
    this.isGuarding = false;

    this.joystickTouchId = null;
    this.joystickOrigin = { x: 0, y: 0 };
    this.lookTouchId = null;
    this.lastLookPos = { x: 0, y: 0 };

    this.controlsEl = document.getElementById('touch-controls');
    this.joystickZone = document.getElementById('joystick-zone');
    this.joystickBase = document.getElementById('joystick-base');
    this.joystickKnob = document.getElementById('joystick-knob');
    this.lookZone = document.getElementById('touch-look-zone');
    this.heavyBtn = document.getElementById('btn-touch-heavy-punch');

    this._bindJoystick();
    this._bindLookZone();
    this._bindActionButtons();
  }

  setVisible(visible) {
    if (!this.controlsEl) return;
    this.controlsEl.classList.toggle('hidden', !visible);
  }

  setHeavyCooldown(onCooldown) {
    if (!this.heavyBtn) return;
    this.heavyBtn.classList.toggle('cooldown', onCooldown);
  }

  _bindJoystick() {
    if (!this.joystickZone) return;
    const maxRadius = 46;

    this.joystickZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.joystickTouchId !== null) return;
      const t = e.changedTouches[0];
      this.joystickTouchId = t.identifier;
      const rect = this.joystickBase.getBoundingClientRect();
      this.joystickOrigin = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      this._updateJoystick(t.clientX, t.clientY, maxRadius);
    }, { passive: false });

    this.joystickZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this.joystickTouchId) {
          this._updateJoystick(t.clientX, t.clientY, maxRadius);
        }
      }
    }, { passive: false });

    const endJoystick = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joystickTouchId) {
          this.joystickTouchId = null;
          this.moveX = 0;
          this.moveY = 0;
          this.isSprinting = false;
          this.joystickKnob.style.transform = 'translate(0px, 0px)';
        }
      }
    };
    this.joystickZone.addEventListener('touchend', endJoystick, { passive: false });
    this.joystickZone.addEventListener('touchcancel', endJoystick, { passive: false });
  }

  _updateJoystick(cx, cy, maxRadius) {
    let dx = cx - this.joystickOrigin.x;
    let dy = cy - this.joystickOrigin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    this.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    this.moveX = dx / maxRadius;
    this.moveY = -dy / maxRadius; // Up on screen = forward (+1)
    this.isSprinting = dist >= maxRadius * 0.82;
  }

  _bindLookZone() {
    if (!this.lookZone) return;

    this.lookZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.lookTouchId !== null) return;
      const t = e.changedTouches[0];
      this.lookTouchId = t.identifier;
      this.lastLookPos = { x: t.clientX, y: t.clientY };
    }, { passive: false });

    this.lookZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this.lookTouchId) {
          const dx = t.clientX - this.lastLookPos.x;
          const dy = t.clientY - this.lastLookPos.y;
          this.lastLookPos = { x: t.clientX, y: t.clientY };
          this.onLook(dx, dy);
        }
      }
    }, { passive: false });

    const endLook = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.lookTouchId) {
          this.lookTouchId = null;
        }
      }
    };
    this.lookZone.addEventListener('touchend', endLook, { passive: false });
    this.lookZone.addEventListener('touchcancel', endLook, { passive: false });
  }

  _bindActionButtons() {
    const bindTap = (id, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.add('pressed');
        fn();
      }, { passive: false });
      const release = (e) => {
        e.preventDefault();
        el.classList.remove('pressed');
      };
      el.addEventListener('touchend', release, { passive: false });
      el.addEventListener('touchcancel', release, { passive: false });
    };

    bindTap('btn-touch-left-punch', () => this.onPunch(false));
    bindTap('btn-touch-heavy-punch', () => this.onPunch(true));
    bindTap('btn-dodge-left', () => this.onDodge(-1));
    bindTap('btn-dodge-right', () => this.onDodge(1));
    bindTap('btn-touch-jump', () => this.onJump());
    bindTap('btn-touch-pause', () => this.onPause());

    const guardBtn = document.getElementById('btn-touch-guard');
    if (guardBtn) {
      guardBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.isGuarding = true;
        guardBtn.classList.add('pressed');
      }, { passive: false });
      const endGuard = (e) => {
        e.preventDefault();
        this.isGuarding = false;
        guardBtn.classList.remove('pressed');
      };
      guardBtn.addEventListener('touchend', endGuard, { passive: false });
      guardBtn.addEventListener('touchcancel', endGuard, { passive: false });
    }
  }
}
