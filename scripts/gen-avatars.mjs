/**
 * Builds the "real" customer avatars (legacy/avatars/rm01..rm24.svg, rf01..rf24.svg).
 * Run from a folder that has the deps:  npm i @dicebear/core @dicebear/collection
 *   node /path/to/scripts/gen-avatars.mjs /path/to/legacy/avatars
 * Designs: Avataaars by Pablo Stanley (free for personal and commercial use) and
 * ToonHead by Johan Melin (CC BY 4.0), via DiceBear (MIT). Credits in legacy/avatars/CREDITS.txt.
 */
import { createAvatar } from '@dicebear/core';
import { avataaars, toonHead } from '@dicebear/collection';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const BG = ['dbeafe', 'fde68a', 'd1fae5', 'fbcfe8', 'e9d5ff', 'fed7aa', 'cffafe', 'e2e8f0'];
const SK_A = ['edb98a', 'd08b5b', 'ae5d29', 'ffdbb4', '614335'];      // avataaars skin tones
const SK_T = ['f1c3a5', 'c68e7a', 'b98e6a', 'a36b4f', '5c3829'];      // toonHead skin tones
const HAIR = ['2c1b18', '4a312c', '724133', '2c1b18', 'a55728', '2c1b18'];
const CLOTH_C = ['262e33', '25557c', '5199e4', '3c4f5c', '929598', 'ff5c5c', '65c9ff', 'a7ffc4', 'ffafb9', 'e6e6e6'];
const one = v => [v];

function aa(i, o) {
  return createAvatar(avataaars, {
    seed: 'orbix' + i, backgroundColor: one(BG[i % 8]), skinColor: one(SK_A[(i * 3) % 5]),
    top: one(o.top), hairColor: one(o.hair || HAIR[i % 6]), hatColor: one(o.hat || CLOTH_C[(i + 2) % 10]),
    facialHair: o.beard ? one(o.beard) : undefined, facialHairProbability: o.beard ? 100 : 0, facialHairColor: one(o.hair || HAIR[i % 6]),
    accessories: o.glasses ? one(o.glasses) : undefined, accessoriesProbability: o.glasses ? 100 : 0, accessoriesColor: one('262e33'),
    clothing: one(o.cloth), clothesColor: one(CLOTH_C[i % 10]),
    eyes: one(o.eyes || 'default'), eyebrows: one(o.brows || 'defaultNatural'), mouth: one(o.mouth || 'smile'),
  }).toString();
}
function th(i, o) {
  return createAvatar(toonHead, {
    seed: 'orbix-t' + i, backgroundColor: one(BG[(i + 3) % 8]), skinColor: one(SK_T[(i * 2) % 5]),
    hair: one(o.hair), hairColor: one(o.hc || ['2c1b18', '724133', 'a55728'][i % 3]), hairProbability: 100,
    rearHair: o.rear ? one(o.rear) : undefined, rearHairProbability: o.rear ? 100 : 0,
    beard: o.beard ? one(o.beard) : undefined, beardProbability: o.beard ? 100 : 0,
    clothes: one(o.cloth), clothesColor: one(['545454', '0b3286', '147f3c', 'b11f1f', '731ac3', 'ec4899', 'f97316', '151613'][i % 8]),
    eyes: one(o.eyes || 'happy'), eyebrows: one('neutral'), mouth: one(o.mouth || 'smile'),
  }).toString();
}

const male = [
  ['aa', { top: 'shortFlat', cloth: 'blazerAndShirt' }],
  ['aa', { top: 'theCaesarAndSidePart', cloth: 'shirtCrewNeck', beard: 'beardLight' }],
  ['aa', { top: 'shortWaved', cloth: 'collarAndSweater', glasses: 'prescription02' }],
  ['aa', { top: 'shortCurly', cloth: 'hoodie' }],
  ['aa', { top: 'sides', cloth: 'blazerAndSweater', beard: 'beardMedium' }],
  ['aa', { top: 'shortRound', cloth: 'shirtVNeck', eyes: 'happy' }],
  ['aa', { top: 'theCaesar', cloth: 'shirtCrewNeck', glasses: 'round' }],
  ['aa', { top: 'shaggy', cloth: 'hoodie', beard: 'beardLight' }],
  ['aa', { top: 'frizzle', cloth: 'collarAndSweater' }],
  ['aa', { top: 'shortFlat', cloth: 'shirtCrewNeck', beard: 'beardMajestic' }],
  ['aa', { top: 'turban', cloth: 'blazerAndShirt', beard: 'beardMedium' }],
  ['aa', { top: 'shortWaved', cloth: 'blazerAndSweater', glasses: 'prescription01', mouth: 'default' }],
  ['aa', { top: 'shortRound', cloth: 'hoodie', beard: 'moustacheFancy' }],
  ['aa', { top: 'theCaesarAndSidePart', cloth: 'shirtVNeck', glasses: 'round' }],
  ['aa', { top: 'sides', cloth: 'shirtScoopNeck', eyes: 'happy' }],
  ['aa', { top: 'shortCurly', cloth: 'blazerAndShirt', beard: 'beardLight', glasses: 'prescription01' }],
  ['th', { hair: 'sideComed', cloth: 'shirt' }],
  ['th', { hair: 'undercut', cloth: 'openJacket', beard: 'chinMoustache' }],
  ['th', { hair: 'spiky', cloth: 'tShirt' }],
  ['th', { hair: 'sideComed', cloth: 'turtleNeck', beard: 'fullBeard' }],
  ['th', { hair: 'undercut', cloth: 'shirt', eyes: 'humble' }],
  ['th', { hair: 'spiky', cloth: 'openJacket', beard: 'chin' }],
  ['th', { hair: 'sideComed', cloth: 'tShirt', mouth: 'laugh' }],
  ['th', { hair: 'undercut', cloth: 'turtleNeck', beard: 'fullBeard', eyes: 'humble' }],
];
const female = [
  ['aa', { top: 'hijab', cloth: 'blazerAndShirt', hat: '25557c' }],
  ['aa', { top: 'longButNotTooLong', cloth: 'shirtScoopNeck' }],
  ['aa', { top: 'straight01', cloth: 'collarAndSweater', glasses: 'prescription02' }],
  ['aa', { top: 'bob', cloth: 'blazerAndSweater' }],
  ['aa', { top: 'hijab', cloth: 'shirtCrewNeck', hat: 'ff488e', eyes: 'happy' }],
  ['aa', { top: 'bun', cloth: 'shirtVNeck' }],
  ['aa', { top: 'curvy', cloth: 'hoodie' }],
  ['aa', { top: 'straight02', cloth: 'blazerAndShirt', glasses: 'round' }],
  ['aa', { top: 'hijab', cloth: 'collarAndSweater', hat: '3c4f5c' }],
  ['aa', { top: 'miaWallace', cloth: 'shirtScoopNeck' }],
  ['aa', { top: 'straightAndStrand', cloth: 'blazerAndSweater', eyes: 'happy' }],
  ['aa', { top: 'bigHair', cloth: 'shirtCrewNeck' }],
  ['aa', { top: 'hijab', cloth: 'blazerAndSweater', hat: '929598', glasses: 'prescription01' }],
  ['aa', { top: 'curly', cloth: 'shirtVNeck' }],
  ['aa', { top: 'longButNotTooLong', cloth: 'blazerAndShirt', glasses: 'prescription02' }],
  ['aa', { top: 'hijab', cloth: 'shirtScoopNeck', hat: '5199e4', eyes: 'happy' }],
  ['th', { hair: 'bun', cloth: 'dress' }],
  ['th', { hair: 'bun', rear: 'longStraight', cloth: 'turtleNeck' }],
  ['th', { hair: 'bun', rear: 'longWavy', cloth: 'shirt', eyes: 'humble' }],
  ['th', { hair: 'bun', rear: 'longWavy', cloth: 'dress', mouth: 'laugh' }],
  ['th', { hair: 'bun', cloth: 'openJacket' }],
  ['th', { hair: 'bun', rear: 'longStraight', cloth: 'tShirt' }],
  ['th', { hair: 'bun', rear: 'shoulderHigh', cloth: 'dress', eyes: 'humble' }],
  ['th', { hair: 'bun', rear: 'longWavy', cloth: 'turtleNeck' }],
];
const write = (list, p) => list.forEach(([k, o], i) => {
  const id = p + String(i + 1).padStart(2, '0');
  fs.writeFileSync(path.join(out, id + '.svg'), k === 'aa' ? aa(i + (p === 'rf' ? 7 : 0), o) : th(i + (p === 'rf' ? 3 : 0), o));
});
write(male, 'rm'); write(female, 'rf');
console.log('wrote', male.length + female.length, 'avatars to', out);
