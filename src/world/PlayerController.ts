import * as THREE from 'three';
import type { Vec3Tuple } from '../types.ts';

interface FlightState {
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  startYaw: number;
  startPitch: number;
  targetYaw: number;
  targetPitch: number;
  duration: number;
  elapsed: number;
}

const WORLD_BOUNDS_XZ = 65;
const MIN_Y = 2.2;
const MAX_Y = 45;
const MIN_PITCH = -Math.PI * 0.44;
const MAX_PITCH = Math.PI * 0.42;
const BASE_SPEED = 18;
const SPRINT_MULTIPLIER = 2.2;
const DRAG_THRESHOLD_PX = 6;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngleDelta(from: number, to: number): number {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function computeYawPitchFromLook(
  pos: THREE.Vector3,
  lookAt: THREE.Vector3
): { yaw: number; pitch: number } {
  const dir = lookAt.clone().sub(pos);
  const horizLen = Math.hypot(dir.x, dir.z);
  const yaw = Math.atan2(-dir.x, -dir.z);
  const pitch = clamp(Math.atan2(dir.y, Math.max(horizLen, 1e-4)), MIN_PITCH, MAX_PITCH);
  return { yaw, pitch };
}

function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return el instanceof HTMLElement && el.isContentEditable;
}

export class PlayerController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;

  private yaw = 0;
  private pitch = 0;
  private readonly velocity = new THREE.Vector3();
  private wheelImpulse = 0;

  private readonly keys = new Set<string>();
  private pointerDown = false;
  private pointerLocked = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dragDistance = 0;
  private activeTouchCount = 0;
  private lastPinchDistance: number | null = null;
  private readonly onLockChange?: (locked: boolean) => void;
  private wheelInterceptor?: (e: WheelEvent) => boolean;
  private pointerDownInterceptor?: (e: PointerEvent) => boolean;

  private flight: FlightState | null = null;

  private readonly forwardVec = new THREE.Vector3();
  private readonly rightVec = new THREE.Vector3();
  private readonly wishDir = new THREE.Vector3();
  private readonly viewForward = new THREE.Vector3();

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onBlurBound: () => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: () => void;
  private readonly onPointerLockChangeBound: () => void;
  private readonly onWheelBound: (e: WheelEvent) => void;
  private readonly onContextMenuBound: (e: MouseEvent) => void;
  private readonly onTouchStartBound: (e: TouchEvent) => void;
  private readonly onTouchMoveBound: (e: TouchEvent) => void;
  private readonly onTouchEndBound: (e: TouchEvent) => void;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    onLockChange?: (locked: boolean) => void,
    onWheelIntercept?: (e: WheelEvent) => boolean
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.onLockChange = onLockChange;
    this.wheelInterceptor = onWheelIntercept;

    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(0.0, 9.4, 20.8);
    const initial = computeYawPitchFromLook(
      this.camera.position,
      new THREE.Vector3(0.0, 2.2, -1.8)
    );
    this.yaw = initial.yaw;
    this.pitch = initial.pitch;
    this.applyOrientation();

    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onBlurBound = () => this.handleBlur();
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = () => this.handlePointerUp();
    this.onPointerLockChangeBound = () => this.handlePointerLockChange();
    this.onWheelBound = (e) => this.handleWheel(e);
    this.onContextMenuBound = (e) => e.preventDefault();
    this.onTouchStartBound = (e) => this.handleTouchStart(e);
    this.onTouchMoveBound = (e) => this.handleTouchMove(e);
    this.onTouchEndBound = (e) => this.handleTouchEnd(e);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    this.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.domElement.addEventListener('wheel', this.onWheelBound, { passive: false });
    this.domElement.addEventListener('contextmenu', this.onContextMenuBound);
    this.domElement.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    this.domElement.addEventListener('touchmove', this.onTouchMoveBound, { passive: false });
    this.domElement.addEventListener('touchend', this.onTouchEndBound, { passive: true });
    this.domElement.addEventListener('touchcancel', this.onTouchEndBound, { passive: true });
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (isEditableElement(document.activeElement)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const code = e.code;
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'KeyQ' ||
      code === 'KeyE' ||
      code === 'KeyC' ||
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ShiftLeft' ||
      code === 'ShiftRight'
    ) {
      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      this.keys.add(code);
      if (code !== 'ShiftLeft' && code !== 'ShiftRight') {
        this.flight = null;
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleBlur(): void {
    this.keys.clear();
    this.pointerDown = false;
    this.activeTouchCount = 0;
    this.lastPinchDistance = null;
  }

  private handlePointerLockChange(): void {
    const nowLocked = document.pointerLockElement === this.domElement;
    if (nowLocked !== this.pointerLocked) {
      this.pointerLocked = nowLocked;
      this.pointerDown = false;
      this.dragDistance = 0;
      this.onLockChange?.(nowLocked);
    }
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  public requestPointerLock(): void {
    if (this.pointerLocked) return;
    try {
      const res = this.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch {
      // Ignore pointer lock rejection when not invoked from a user gesture
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock();
    }
  }

  public setPointerDownInterceptor(fn: ((e: PointerEvent) => boolean) | undefined): void {
    this.pointerDownInterceptor = fn;
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.pointerLocked) return;
    if (this.activeTouchCount >= 2) {
      this.pointerDown = false;
      return;
    }
    if (e.button !== 0 && e.button !== 2) return;
    if (e.button === 0 && this.pointerDownInterceptor && this.pointerDownInterceptor(e)) {
      this.pointerDown = false;
      this.dragDistance = 0;
      return;
    }
    this.pointerDown = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.dragDistance = 0;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.pointerLocked) {
      const dx = e.movementX || 0;
      const dy = e.movementY || 0;
      if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
        this.flight = null;
        const fpsSensitivity = 0.0022;
        this.yaw -= dx * fpsSensitivity;
        this.pitch = clamp(this.pitch - dy * fpsSensitivity, MIN_PITCH, MAX_PITCH);
      }
      return;
    }

    if (this.activeTouchCount >= 2) {
      this.pointerDown = false;
      return;
    }

    if (!this.pointerDown) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.dragDistance += Math.hypot(dx, dy);

    if (this.dragDistance >= 2) {
      this.flight = null;
    }

    const sensitivity = 0.0042;
    // On touch screens, dragging a finger right/down pulls the scene right/down (natural iOS pan)
    const sign = e.pointerType === 'touch' ? 1 : -1;
    this.yaw += sign * dx * sensitivity;
    this.pitch = clamp(this.pitch + sign * dy * sensitivity * 0.92, MIN_PITCH, MAX_PITCH);
  }

  private handlePointerUp(): void {
    this.pointerDown = false;
  }

  private getPinchDistance(touches: TouchList): number {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  }

  private handleTouchStart(e: TouchEvent): void {
    this.activeTouchCount = e.touches.length;
    if (e.touches.length >= 2) {
      this.pointerDown = false;
      this.dragDistance = DRAG_THRESHOLD_PX;
      this.lastPinchDistance = this.getPinchDistance(e.touches);
      this.flight = null;
    } else {
      this.lastPinchDistance = null;
    }
  }

  private handleTouchMove(e: TouchEvent): void {
    this.activeTouchCount = e.touches.length;
    if (e.cancelable) {
      e.preventDefault();
    }
    if (e.touches.length >= 2) {
      this.pointerDown = false;
      const dist = this.getPinchDistance(e.touches);
      if (this.lastPinchDistance !== null) {
        const clampedDelta = clamp(dist - this.lastPinchDistance, -120, 120);
        this.flight = null;
        this.wheelImpulse += clampedDelta * 0.055;
      }
      this.lastPinchDistance = dist;
    } else {
      this.lastPinchDistance = null;
    }
  }

  private handleTouchEnd(e: TouchEvent): void {
    this.activeTouchCount = e.touches.length;
    if (e.touches.length >= 2) {
      this.lastPinchDistance = this.getPinchDistance(e.touches);
    } else {
      this.lastPinchDistance = null;
      if (e.touches.length === 0) {
        this.pointerDown = false;
      }
    }
  }

  public setWheelInterceptor(fn?: (e: WheelEvent) => boolean): void {
    this.wheelInterceptor = fn;
  }

  private handleWheel(e: WheelEvent): void {
    if (this.wheelInterceptor && this.wheelInterceptor(e)) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    this.flight = null;
    const clampedDelta = clamp(e.deltaY, -160, 160);
    this.wheelImpulse -= clampedDelta * 0.045;
  }

  public isDragging(): boolean {
    return this.dragDistance >= DRAG_THRESHOLD_PX;
  }

  public isPointerActive(): boolean {
    return this.pointerDown;
  }

  public flyTo(pos: Vec3Tuple, lookAt: Vec3Tuple, durationSec = 1.25): void {
    const targetPos = new THREE.Vector3(
      clamp(pos.x, -WORLD_BOUNDS_XZ, WORLD_BOUNDS_XZ),
      clamp(pos.y, MIN_Y, MAX_Y),
      clamp(pos.z, -WORLD_BOUNDS_XZ, WORLD_BOUNDS_XZ)
    );
    const lookVec = new THREE.Vector3(lookAt.x, lookAt.y, lookAt.z);
    const angles = computeYawPitchFromLook(targetPos, lookVec);

    this.velocity.set(0, 0, 0);
    this.wheelImpulse = 0;

    this.flight = {
      startPos: this.camera.position.clone(),
      targetPos,
      startYaw: this.yaw,
      startPitch: this.pitch,
      targetYaw: this.yaw + normalizeAngleDelta(this.yaw, angles.yaw),
      targetPitch: angles.pitch,
      duration: Math.max(0.2, durationSec),
      elapsed: 0,
    };
  }

  public getPosition(): Vec3Tuple {
    return {
      x: this.camera.position.x,
      y: this.camera.position.y,
      z: this.camera.position.z,
    };
  }

  public update(dt: number): void {
    const safeDt = Math.min(dt, 0.05);

    if (this.flight) {
      this.flight.elapsed += safeDt;
      const rawT = clamp(this.flight.elapsed / this.flight.duration, 0, 1);
      const eased =
        rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

      this.camera.position.lerpVectors(
        this.flight.startPos,
        this.flight.targetPos,
        eased
      );
      this.yaw = THREE.MathUtils.lerp(this.flight.startYaw, this.flight.targetYaw, eased);
      this.pitch = THREE.MathUtils.lerp(
        this.flight.startPitch,
        this.flight.targetPitch,
        eased
      );
      this.applyOrientation();

      if (rawT >= 1) {
        this.flight = null;
      }
      return;
    }

    const forwardInput =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafeInput =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const verticalInput =
      (this.keys.has('KeyE') || this.keys.has('Space') ? 1 : 0) -
      (this.keys.has('KeyQ') || this.keys.has('KeyC') ? 1 : 0);

    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = BASE_SPEED * (sprinting ? SPRINT_MULTIPLIER : 1);

    // W/S moves straight along the 3D camera view direction (in and out of what you look at!)
    this.camera.getWorldDirection(this.forwardVec).normalize();
    this.rightVec.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

    this.wishDir.set(0, 0, 0);
    this.wishDir.addScaledVector(this.forwardVec, forwardInput);
    this.wishDir.addScaledVector(this.rightVec, strafeInput);
    this.wishDir.y += verticalInput * 0.85;
    if (this.wishDir.lengthSq() > 1) {
      this.wishDir.normalize();
    }
    this.wishDir.multiplyScalar(speed);

    // Smooth wheel dolly along view ray
    if (Math.abs(this.wheelImpulse) > 0.001) {
      this.camera.getWorldDirection(this.viewForward);
      this.wishDir.addScaledVector(this.viewForward, this.wheelImpulse * 8.5);
      this.wheelImpulse *= Math.exp(-10 * safeDt);
    } else {
      this.wheelImpulse = 0;
    }

    const damping = 1 - Math.exp(-9.5 * safeDt);
    this.velocity.lerp(this.wishDir, damping);

    this.camera.position.addScaledVector(this.velocity, safeDt);
    this.camera.position.x = clamp(
      this.camera.position.x,
      -WORLD_BOUNDS_XZ,
      WORLD_BOUNDS_XZ
    );
    this.camera.position.z = clamp(
      this.camera.position.z,
      -WORLD_BOUNDS_XZ,
      WORLD_BOUNDS_XZ
    );
    this.camera.position.y = clamp(this.camera.position.y, MIN_Y, MAX_Y);

    this.applyOrientation();
  }

  private applyOrientation(): void {
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = 0;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.domElement.removeEventListener('wheel', this.onWheelBound);
    this.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    this.domElement.removeEventListener('touchstart', this.onTouchStartBound);
    this.domElement.removeEventListener('touchmove', this.onTouchMoveBound);
    this.domElement.removeEventListener('touchend', this.onTouchEndBound);
    this.domElement.removeEventListener('touchcancel', this.onTouchEndBound);
  }
}
