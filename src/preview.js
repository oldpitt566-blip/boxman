import * as THREE from 'three';
import { CardboardEnemy } from './enemies.js';

export class CustomBoxPreview {
  constructor(canvas) {
    this.canvas = canvas;
    this.active = false;
    this.currentEnemy = null;
    this.yaw = 0.35;
    this.dragging = false;
    this.lastX = 0;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setSize(canvas.width, canvas.height, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, canvas.width / canvas.height, 0.1, 30);
    this.camera.position.set(0, 1.45, 4.2);
    this.camera.lookAt(0, 1.15, 0);

    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    const keyLight = new THREE.DirectionalLight(0xfff5e6, 1.4);
    keyLight.position.set(2.5, 4, 3.5);
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.6);
    rimLight.position.set(-3, 2, -2);
    this.scene.add(ambient, keyLight, rimLight);

    // Subtle floor disc
    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.25, 0.08, 28),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
    );
    baseDisc.position.y = -0.04;
    this.scene.add(baseDisc);

    this._bindDrag();
    this._loop = this._loop.bind(this);
  }

  _bindDrag() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.yaw += dx * 0.012;
    });
    const stop = () => {
      this.dragging = false;
    };
    this.canvas.addEventListener('pointerup', stop);
    this.canvas.addEventListener('pointercancel', stop);
  }

  updateSpec(spec) {
    if (this.currentEnemy) {
      this.scene.remove(this.currentEnemy.group);
      this.currentEnemy = null;
    }
    this.currentEnemy = new CardboardEnemy('courier', new THREE.Vector3(0, 0, 0), this.scene, spec);
    this.currentEnemy.group.rotation.y = this.yaw;

    // Frame camera nicely based on total height
    const totalH = spec.legLen + spec.torsoSize[1] + spec.headSize[1];
    const dist = Math.max(3.4, totalH * 1.65);
    this.camera.position.set(0, totalH * 0.56, dist);
    this.camera.lookAt(0, totalH * 0.48, 0);
  }

  start() {
    if (this.active) return;
    this.active = true;
    requestAnimationFrame(this._loop);
  }

  stop() {
    this.active = false;
  }

  _loop() {
    if (!this.active) return;
    requestAnimationFrame(this._loop);
    if (!this.dragging) {
      this.yaw += 0.012;
    }
    if (this.currentEnemy) {
      this.currentEnemy.group.rotation.y = this.yaw;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
