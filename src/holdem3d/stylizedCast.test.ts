import assert from 'node:assert/strict';
import test from 'node:test';
import { applySeatedPose, buildFirstPersonHands, buildSeatedCharacter, castActionMs, castSeatWorld, castSeatY, playCastAction, updateCast, updateHands } from './stylizedCast.ts';
import * as THREE from 'three';

test('each seated character keeps the head on the chest above the torso', () => {
  for (const id of ['sophia', 'marcus', 'elena', 'minsu', 'jack'] as const) {
    const rig = buildSeatedCharacter(id);
    assert.equal(rig.head.parent, rig.chest);
    assert.ok(rig.head.position.y > 0.42, `${id} head sits above the shoulders`);
    assert.equal(rig.armL.parent, rig.chest);
    assert.equal(rig.armR.parent, rig.chest);
    assert.equal(rig.root.name, `cast_${id}`);
  }
});

test('the seated pose bends both knees and drops both arms', () => {
  const rig = buildSeatedCharacter('sophia');
  const model = rig.root.children[0];
  applySeatedPose(model);
  assert.ok(model.getObjectByName('UpperLegL')!.rotation.x > 1);
  assert.ok(model.getObjectByName('LowerLegL')!.rotation.x > 1);
  assert.ok(model.getObjectByName('UpperArmL')!.rotation.z < -1.2);
  assert.ok(model.getObjectByName('UpperArmR')!.rotation.z > 1.2);
  // Rail rest: the dealer forearm folds forward so the hands can sit on the felt.
  assert.ok(model.getObjectByName('UpperArmL')!.rotation.x > 1);
  const male = buildSeatedCharacter('marcus');
  assert.ok(male.armL.rotation.x < -1.2);
  assert.ok(male.armR.rotation.x < -1.2);
  // Forearms stay folded toward the rail instead of hanging through it.
  assert.ok(male.forearmL.rotation.x < -0.3);
  assert.ok(castSeatY('sophia') < 0);
  const marcusSeat = castSeatWorld(1);
  const minsuSeat = castSeatWorld(3);
  assert.ok(Math.abs(marcusSeat.x) > 1.22, 'side seats sit outside the rail');
  assert.ok(minsuSeat.z < -0.9, 'back seats sit behind the far rail');
});

test('peek lifts the left first-person hand toward the hero cards', () => {
  const hands = buildFirstPersonHands();
  updateHands(hands, 0.016, 0, 0, -1);
  const restZ = hands.left.position.z;
  const restY = hands.left.position.y;
  updateHands(hands, 0.2, 1, 0.8, -1);
  assert.ok(hands.left.position.y > restY + 0.01, 'left hand rises with the peek');
  assert.ok(hands.left.position.z < restZ - 0.02, 'left hand reaches the hero cards');
});

test('breathing keeps the torso on its bind height instead of launching the head', () => {
  const rig = buildSeatedCharacter('jack');
  rig.torso.position.y = 0.00162;
  rig.torsoRestY = 0.00162;
  const rest = rig.torso.position.y;
  updateCast(rig, 0.016, 0.4, 0, 0);
  assert.ok(Math.abs(rig.torso.position.y - rest) < 0.0002, `torso drifted to ${rig.torso.position.y}`);
  updateCast(rig, 0.016, 2.2, 0, 0);
  assert.ok(Math.abs(rig.torso.position.y - rest) < 0.0002, `torso drifted to ${rig.torso.position.y}`);
});

test('a deal action returns the dealer to idle after its duration', () => {
  const rig = buildSeatedCharacter('sophia');
  playCastAction(rig, 'deal_left');
  updateCast(rig, castActionMs('deal_left') / 1000 + 0.05, 1, 0, 0);
  assert.equal(rig.action, 'idle');
});

test('first-person hands include both cuffs and fingers', () => {
  const hands = buildFirstPersonHands();
  assert.equal(hands.root.children.length, 2);
  assert.ok(hands.left.children.length > 4);
  assert.ok(hands.right.children.length > 4);
  assert.ok(hands.left.children.some((child) => child instanceof THREE.Mesh));
  const leftForearm = hands.left.getObjectByName('forearm');
  const rightForearm = hands.right.getObjectByName('forearm');
  assert.ok(leftForearm && rightForearm, 'each hand keeps a connected suit forearm');
  const sleeve = leftForearm!.children.find((child) => child instanceof THREE.Mesh && (child as THREE.Mesh).geometry.type === 'CylinderGeometry');
  assert.ok(sleeve, 'forearm includes a tailored sleeve');
  leftForearm!.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(leftForearm!);
  assert.ok(box.max.z - box.min.z > 0.55, `forearm length ${box.max.z - box.min.z}`);
  assert.ok(box.max.x - box.min.x < 0.28, `forearm stayed slim, width ${box.max.x - box.min.x}`);
  const knuckle = hands.left.getObjectByName('finger_1_j0');
  assert.ok(knuckle, 'index finger keeps a visible knuckle joint');
  hands.left.updateWorldMatrix(true, true);
  const tip = new THREE.Vector3();
  const base = new THREE.Vector3();
  knuckle!.getWorldPosition(base);
  const distal = hands.left.getObjectByName('finger_1_j2');
  assert.ok(distal, 'index finger keeps a distal joint');
  distal!.getWorldPosition(tip);
  assert.ok(Math.abs(tip.y - base.y) > 0.006, `fingertip should leave the knuckle plane, tip ${tip.y} base ${base.y}`);
  const palm = hands.left.children.find((child) => child instanceof THREE.Mesh) as THREE.Mesh;
  assert.ok(palm.scale.y < 0.55, `palm stayed flat, y scale ${palm.scale.y}`);
});

test('resting first-person hands lie on the rail with the backs facing the seated camera', () => {
  const hands = buildFirstPersonHands();
  updateHands(hands, 0.016, 0, 0, -1);
  assert.ok(Math.abs(hands.left.rotation.x) < 0.45, `left hand tipped to ${hands.left.rotation.x}`);
  assert.ok(Math.abs(hands.right.rotation.x) < 0.45, `right hand tipped to ${hands.right.rotation.x}`);
  assert.ok(hands.left.position.y > 0.04, 'left hand rests on the rail');
  assert.ok(hands.left.position.z > 0.42 && hands.left.position.z < 0.56, 'left hand sits by the hero cards');
  assert.ok(hands.root.scale.x >= 1.3, 'hands are large enough to read as hands');
});
