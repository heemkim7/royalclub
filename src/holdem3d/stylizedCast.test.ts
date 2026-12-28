import assert from 'node:assert/strict';
import test from 'node:test';
import { applySeatedPose, buildFirstPersonHands, buildSeatedCharacter, castActionMs, castSeatY, clipCastBelowRail, hideOccludedLegs, playCastAction, updateCast, updateHands } from './stylizedCast.ts';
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
  assert.ok(model.getObjectByName('UpperLegL')!.rotation.x < -0.4, 'female thighs swing forward from bind');
  assert.ok(model.getObjectByName('LowerLegL')!.rotation.x > 1, 'female shins drop under the seat');
  assert.ok(model.getObjectByName('UpperArmL')!.rotation.z < -1.2);
  assert.ok(model.getObjectByName('UpperArmR')!.rotation.z > 1.2);
  // Rail rest: the dealer forearm folds forward so the hands can sit on the felt.
  assert.ok(model.getObjectByName('UpperArmL')!.rotation.x > 1);
  const male = buildSeatedCharacter('marcus');
  const maleModel = male.root.children[0];
  assert.ok(maleModel.getObjectByName('UpperLegL')!.rotation.z > 0.6, 'male thighs swing forward');
  assert.ok(maleModel.getObjectByName('LowerLegL')!.rotation.x > 1, 'male shins drop under the seat');
  assert.ok(male.armL.rotation.x < -1.2);
  assert.ok(male.armR.rotation.x < -1.2);
  // Forearms stay folded toward the rail instead of hanging through it.
  assert.ok(male.forearmL.rotation.x < -0.3);
  assert.ok(castSeatY('sophia') < 0);
});

test('seated leg and foot meshes stay hidden under the table', () => {
  const root = new THREE.Group();
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
  legs.name = 'Suit_Legs';
  const feet = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
  feet.name = 'Casual_Legs_2';
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
  body.name = 'Suit_Body';
  root.add(legs, feet, body);
  hideOccludedLegs(root);
  assert.equal(legs.visible, false);
  assert.equal(feet.visible, false);
  assert.equal(body.visible, true);
});

test('seated outfits clip everything below the rail lip', () => {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
  body.name = 'Suit_Body_3';
  root.add(body);
  clipCastBelowRail(root);
  const plane = (body.material as THREE.MeshBasicMaterial).clippingPlanes?.[0];
  assert.ok(plane, 'body material receives the rail clip');
  assert.equal(plane!.normal.y, 1);
  assert.ok(plane!.constant > 0.1, 'clip keeps the half-space above the rail lip');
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
  const steps = Math.ceil((castActionMs('deal_left') + 50) / 50);
  for (let i = 0; i < steps; i++) updateCast(rig, 0.05, 1, 0, 0);
  assert.equal(rig.action, 'idle');
});

test('the dealer keeps breathing and turning while idle', () => {
  const rig = buildSeatedCharacter('sophia');
  updateCast(rig, 0.016, 0.2, 0, 0);
  const chestA = rig.chest.rotation.x;
  const headA = rig.head.rotation.y;
  for (let i = 0; i < 24; i++) updateCast(rig, 0.05, 1.4, -0.32, -0.08);
  assert.ok(Math.abs(rig.chest.rotation.x - chestA) > 0.01, 'dealer chest rises with breath');
  assert.ok(Math.abs(rig.head.rotation.y - headA) > 0.04, 'dealer head turns toward the acting seat');
});

test('a deal sweep moves the dealer arm away from the seated rest', () => {
  const rig = buildSeatedCharacter('sophia');
  const restY = rig.armR.rotation.y;
  const restZ = rig.armR.rotation.z;
  playCastAction(rig, 'deal_left');
  for (let i = 0; i < 20; i++) updateCast(rig, 0.03, 0.4, 0, 0);
  const moved = Math.abs(rig.armR.rotation.y - restY) + Math.abs(rig.armR.rotation.z - restZ);
  assert.ok(moved > 0.12, `dealer arm barely moved (${moved})`);
});

test('a stalled frame cannot finish a dealer action in one step', () => {
  const rig = buildSeatedCharacter('sophia');
  playCastAction(rig, 'deal_left');
  updateCast(rig, 0.26, 0.4, 0, 0);
  assert.ok(rig.actionT <= 100, `deal clock jumped to ${rig.actionT}`);
  assert.equal(rig.action, 'deal_left');
});

test('the dealer glances while idle even when nobody is acting', () => {
  const rig = buildSeatedCharacter('sophia');
  updateCast(rig, 0.05, 0.2, 0, 0);
  const yawA = rig.head.rotation.y;
  for (let i = 0; i < 16; i++) updateCast(rig, 0.05, 1.8, 0, 0);
  assert.ok(Math.abs(rig.head.rotation.y - yawA) > 0.05, `dealer head stayed at ${rig.head.rotation.y}`);
});

test('pushing the pot reaches both dealer arms toward the felt', () => {
  const rig = buildSeatedCharacter('sophia');
  const restL = rig.armL.rotation.x;
  const restR = rig.armR.rotation.x;
  playCastAction(rig, 'push_pot');
  for (let i = 0; i < 18; i++) updateCast(rig, 0.04, 0.5, 0, 0);
  assert.ok(rig.armL.rotation.x < restL - 0.18, `left arm stayed at ${rig.armL.rotation.x}`);
  assert.ok(rig.armR.rotation.x < restR - 0.18, `right arm stayed at ${rig.armR.rotation.x}`);
});

test('first-person hands include both cuffs and fingers', () => {
  const hands = buildFirstPersonHands();
  assert.equal(hands.root.children.length, 2);
  assert.ok(hands.left.children.length > 4);
  assert.ok(hands.right.children.length > 4);
  assert.ok(hands.left.children.some((child) => child instanceof THREE.Mesh));
  const forearm = hands.left.getObjectByName('fp_forearm');
  assert.ok(forearm, 'left hand keeps a forearm');
  const box = new THREE.Box3().setFromObject(forearm!);
  assert.ok(box.max.z - box.min.z > 0.45, `forearm is too short (${box.max.z - box.min.z})`);
  const finger = hands.left.getObjectByName('finger_1');
  assert.ok(finger, 'index finger is sculpted');
  const fingerBox = new THREE.Box3().setFromObject(finger!);
  assert.ok(fingerBox.max.z - fingerBox.min.z > 0.07, 'finger reaches forward instead of hiding under the palm');
  assert.ok(fingerBox.max.y - fingerBox.min.y > 0.012, 'finger keeps a gentle curve instead of a flat stick');
  assert.ok(fingerBox.max.y - fingerBox.min.y < 0.07, 'finger curl stays shallow enough to stay visible');
  const segments: THREE.Object3D[] = [];
  finger!.traverse((child) => {
    if (child.name.startsWith('phalanx_')) segments.push(child);
  });
  assert.equal(segments.length, 3, 'index finger has three curved phalanges');
  const proximalMesh = segments[0].children.find((child) => child instanceof THREE.Mesh);
  const distalMesh = segments[2].children.find((child) => child instanceof THREE.Mesh);
  assert.ok(proximalMesh && distalMesh, 'each phalanx keeps its tapered shaft');
  const proximal = new THREE.Box3().setFromObject(proximalMesh!);
  const distal = new THREE.Box3().setFromObject(distalMesh!);
  const proximalWidth = proximal.max.x - proximal.min.x;
  const distalWidth = distal.max.x - distal.min.x;
  assert.ok(distalWidth < proximalWidth * 0.82, `fingertip stayed as wide as the knuckle (${distalWidth} vs ${proximalWidth})`);
  const palm = hands.left.getObjectByName('palm');
  assert.ok(palm, 'palm mesh exists');
  const palmBox = new THREE.Box3().setFromObject(palm!);
  assert.ok(palmBox.max.y - palmBox.min.y < 0.04, 'palm stays flattened instead of a balloon');
  assert.ok(palmBox.max.x - palmBox.min.x > 0.07, 'palm is wide enough to read as a sculpted hand');
  const wrist = hands.left.getObjectByName('wrist');
  assert.ok(wrist, 'wrist stays attached to the palm');
  const wristBox = new THREE.Box3().setFromObject(wrist!);
  assert.ok(wristBox.max.x - wristBox.min.x < palmBox.max.x - palmBox.min.x - 0.02, 'wrist is narrower than the palm');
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
