import RAPIER from '@dimforge/rapier3d-compat';

export { RAPIER };

export const GRAVITY = -20;
export const STEP = 1 / 60;
export const MAX_FIGHTERS = 15; // one collision-group bit per fighter (bit 0 is the world)

export async function initPhysics() {
  await RAPIER.init();
}

// Collision groups: upper 16 bits = membership, lower 16 = filter.
export function worldGroups() { return (0x0001 << 16) | 0xffff; }
export function fighterGroups(slot: number) {
  const bit = 1 << (slot + 1);
  return (bit << 16) | (0xffff & ~bit);
}

export interface BodyTag {
  kind: 'fighter' | 'prop' | 'world';
  fighterId?: number;
  part?: string;
  heavy?: boolean; // too heavy to lift or throw (Flipper Frenzy's pinball): you can grab it and shove it, that's all
}

export function tag(body: RAPIER.RigidBody): BodyTag | undefined {
  return body.userData as BodyTag | undefined;
}

export class Physics {
  world: RAPIER.World;
  ground: RAPIER.RigidBody;

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
    this.world.timestep = STEP;
    this.world.integrationParameters.numSolverIterations = 8;
    this.ground = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.ground.userData = { kind: 'world' } satisfies BodyTag;
  }

  step() { this.world.step(); }

  free() { this.world.free(); }
}
